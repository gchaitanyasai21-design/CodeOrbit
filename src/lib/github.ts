import { Octokit } from 'octokit'

export type RepoRef = { owner: string; repo: string }

export type GitHubErrorPayload = {
  status: number
  code: string
  message: string
  hint?: string
}

export class GitHubError extends Error {
  status: number
  code: string
  hint: string | null

  constructor(message: string, options: { status?: number; code?: string; hint?: string | null } = {}) {
    super(message)
    this.name = 'GitHubError'
    this.status = options.status ?? 502
    this.code = options.code ?? 'github_error'
    this.hint = options.hint ?? null
  }
}

/** True when a server-side GitHub token is present. */
export function isGitHubConfigured(): boolean {
  return (process.env.GITHUB_TOKEN ?? '').trim().length > 0
}

function getClient(): Octokit {
  const token = (process.env.GITHUB_TOKEN ?? '').trim()
  if (!token) {
    throw new GitHubError(
      'GitHub is not connected on the server. Add GITHUB_TOKEN to .env.local and restart the server.',
      {
        status: 503,
        code: 'github_not_configured',
        hint: 'Create a GitHub personal access token with "repo" scope and write access to the team repository.'
      }
    )
  }
  return new Octokit({ auth: token, userAgent: 'codeorbit' })
}

function statusOf(error: unknown): number {
  const status = (error as { status?: unknown } | null)?.status
  return typeof status === 'number' ? status : 0
}

function rawMessage(error: unknown): string {
  const candidate = error as
    | { response?: { data?: { message?: unknown } }; message?: unknown }
    | null
  const dataMessage = candidate?.response?.data?.message
  if (typeof dataMessage === 'string' && dataMessage.length > 0) return dataMessage
  if (typeof candidate?.message === 'string' && candidate.message.length > 0) {
    return candidate.message
  }
  return 'GitHub request failed.'
}

/** Turns any GitHub SDK error into a clear API payload. */
export function toGitHubErrorPayload(cause: unknown): GitHubErrorPayload {
  if (cause instanceof GitHubError) {
    return {
      status: cause.status,
      code: cause.code,
      message: cause.message,
      ...(cause.hint ? { hint: cause.hint } : {})
    }
  }

  const status = statusOf(cause)
  const raw = rawMessage(cause)

  if (status === 401) {
    return {
      status: 502,
      code: 'github_auth',
      message: 'GitHub rejected the server token. Check GITHUB_TOKEN.',
      hint: 'The token is invalid, expired or revoked.'
    }
  }

  if (status === 403) {
    if (/rate limit/i.test(raw)) {
      return {
        status: 429,
        code: 'github_rate_limit',
        message: 'GitHub rate limit reached. Try again in a few minutes.'
      }
    }
    return {
      status: 403,
      code: 'github_forbidden',
      message: 'GitHub denied access. The token needs write access to this repository.',
      hint: raw
    }
  }

  if (status === 404) {
    return {
      status: 404,
      code: 'github_not_found',
      message: 'Repository, branch or pull request not found on GitHub. Check the repo owner and name.',
      hint: raw
    }
  }

  if (status === 405) {
    return {
      status: 409,
      code: 'github_not_mergeable',
      message: 'GitHub can not merge this pull request yet. It may have conflicts or required checks.',
      hint: raw
    }
  }

  if (status === 409) {
    return {
      status: 409,
      code: 'github_conflict',
      message: 'The branch changed on GitHub. Reload and try again.',
      hint: raw
    }
  }

  if (status === 422) {
    return {
      status: 422,
      code: 'github_unprocessable',
      message: raw,
      hint: 'Check that the repository has at least one commit on its default branch.'
    }
  }

  return { status: 502, code: 'github_error', message: `GitHub request failed: ${raw}` }
}

/** Normalises "owner/repo" strings, returning null when either part is missing. */
export function repoRefFromTeam(team: {
  repo_owner: string | null
  repo_name: string | null
}): RepoRef | null {
  const owner = (team.repo_owner ?? '').trim()
  const repo = (team.repo_name ?? '').trim()
  if (!owner || !repo) return null
  return { owner, repo }
}

async function ensureBranch(
  octokit: Octokit,
  repo: RepoRef,
  branch: string,
  baseBranch: string
): Promise<void> {
  const { owner, repo: repoName } = repo

  try {
    await octokit.rest.git.getRef({ owner, repo: repoName, ref: `heads/${branch}` })
    return
  } catch (error) {
    if (statusOf(error) !== 404) throw error
  }

  let baseSha: string
  try {
    const { data } = await octokit.rest.git.getRef({
      owner,
      repo: repoName,
      ref: `heads/${baseBranch}`
    })
    baseSha = data.object.sha
  } catch (error) {
    if (statusOf(error) === 404) {
      throw new GitHubError(
        `The base branch "${baseBranch}" was not found in ${owner}/${repoName}.`,
        {
          status: 422,
          code: 'github_base_branch_missing',
          hint: 'Push an initial commit to the default branch, then submit again.'
        }
      )
    }
    throw error
  }

  try {
    await octokit.rest.git.createRef({
      owner,
      repo: repoName,
      ref: `refs/heads/${branch}`,
      sha: baseSha
    })
  } catch (error) {
    // Another submission created the branch at the same time: reuse it.
    if (statusOf(error) === 422 && /already exists/i.test(rawMessage(error))) return
    throw error
  }
}

async function upsertFile(
  octokit: Octokit,
  repo: RepoRef,
  branch: string,
  path: string,
  content: string,
  message: string
): Promise<void> {
  const { owner, repo: repoName } = repo
  let sha: string | undefined

  try {
    const { data } = await octokit.rest.repos.getContent({
      owner,
      repo: repoName,
      path,
      ref: branch
    })
    if (!Array.isArray(data) && data.type === 'file') {
      sha = data.sha
    }
  } catch (error) {
    if (statusOf(error) !== 404) throw error
  }

  await octokit.rest.repos.createOrUpdateFileContents({
    owner,
    repo: repoName,
    path,
    message,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch,
    ...(sha ? { sha } : {})
  })
}

async function openPullRequest(
  octokit: Octokit,
  repo: RepoRef,
  input: { branch: string; base: string; title: string; body: string }
): Promise<{ number: number; html_url: string }> {
  const { owner, repo: repoName } = repo

  try {
    const { data } = await octokit.rest.pulls.create({
      owner,
      repo: repoName,
      head: input.branch,
      base: input.base,
      title: input.title,
      body: input.body
    })
    return { number: data.number, html_url: data.html_url }
  } catch (error) {
    const status = statusOf(error)
    const message = rawMessage(error)

    if (status === 422 && /already exists/i.test(message)) {
      const { data } = await octokit.rest.pulls.list({
        owner,
        repo: repoName,
        head: `${owner}:${input.branch}`,
        state: 'open'
      })
      if (data.length > 0) {
        return { number: data[0].number, html_url: data[0].html_url }
      }
    }

    if (status === 422 && /no commits between/i.test(message)) {
      throw new GitHubError('There are no new changes to open a pull request.', {
        status: 422,
        code: 'github_no_changes',
        hint: 'Edit the file so it differs from the base branch, then submit again.'
      })
    }

    throw error
  }
}

async function buildPrDiff(
  octokit: Octokit,
  repo: RepoRef,
  prNumber: number
): Promise<string | null> {
  try {
    const { data } = await octokit.rest.pulls.listFiles({
      owner: repo.owner,
      repo: repo.repo,
      pull_number: prNumber,
      per_page: 100
    })
    if (data.length === 0) return null

    return data
      .map((file) => {
        const header = `diff --git a/${file.filename} b/${file.filename}`
        const oldName = `--- ${file.status === 'added' ? '/dev/null' : `a/${file.filename}`}`
        const newName = `+++ ${file.status === 'removed' ? '/dev/null' : `b/${file.filename}`}`
        const patch = file.patch
          ? `\n${file.patch}`
          : '\n(Binary or large file: GitHub did not include a text diff.)'
        return `${header}\n${oldName}\n${newName}${patch}`
      })
      .join('\n\n')
  } catch {
    return null
  }
}

/** Fetches the current pull request diff from GitHub. Returns null when unavailable. */
export async function getPullRequestDiff(
  repo: RepoRef,
  prNumber: number
): Promise<string | null> {
  const octokit = getClient()
  return buildPrDiff(octokit, repo, prNumber)
}

export type PushAndOpenPrInput = {
  repo: RepoRef
  module: string
  branch: string
  title: string
  body: string
  commitMessage: string
  files: { path: string; content: string }[]
}

export type PushAndOpenPrResult = {
  branch: string
  baseBranch: string
  prNumber: number
  prUrl: string
  diff: string | null
}

/**
 * Commits files to the module branch (created from the default branch when
 * missing) and opens a pull request against the default branch.
 */
export async function pushFilesAndOpenPr(
  input: PushAndOpenPrInput
): Promise<PushAndOpenPrResult> {
  const octokit = getClient()
  const { owner, repo } = input.repo

  const repoInfo = await octokit.rest.repos.get({ owner, repo })
  const baseBranch = repoInfo.data.default_branch

  await ensureBranch(octokit, input.repo, input.branch, baseBranch)

  for (const file of input.files) {
    await upsertFile(
      octokit,
      input.repo,
      input.branch,
      file.path,
      file.content,
      `${input.commitMessage} [${file.path}]`
    )
  }

  const pr = await openPullRequest(octokit, input.repo, {
    branch: input.branch,
    base: baseBranch,
    title: input.title,
    body: input.body
  })

  const diff = await buildPrDiff(octokit, input.repo, pr.number)

  return {
    branch: input.branch,
    baseBranch,
    prNumber: pr.number,
    prUrl: pr.html_url,
    diff
  }
}

/** Squash-merges a pull request. */
export async function mergePullRequest(repo: RepoRef, prNumber: number): Promise<void> {
  const octokit = getClient()
  await octokit.rest.pulls.merge({
    owner: repo.owner,
    repo: repo.repo,
    pull_number: prNumber,
    merge_method: 'squash'
  })
}

/** Closes a pull request. Best effort: failures are ignored. */
export async function closePullRequest(repo: RepoRef, prNumber: number): Promise<void> {
  try {
    const octokit = getClient()
    await octokit.rest.pulls.update({
      owner: repo.owner,
      repo: repo.repo,
      pull_number: prNumber,
      state: 'closed'
    })
  } catch {
    // Closing the PR is cleanup only; the rejection is already recorded.
  }
}

/** Deletes a branch. Best effort: failures are ignored. */
export async function deleteBranch(repo: RepoRef, branch: string): Promise<void> {
  try {
    const octokit = getClient()
    await octokit.rest.git.deleteRef({
      owner: repo.owner,
      repo: repo.repo,
      ref: `heads/${branch}`
    })
  } catch {
    // Branch cleanup is optional.
  }
}

/** Returns the repository default branch (usually "main"). */
export async function getRepoDefaultBranch(repo: RepoRef): Promise<string> {
  const octokit = getClient()
  const { data } = await octokit.rest.repos.get({ owner: repo.owner, repo: repo.repo })
  return data.default_branch
}

/** Reads a text file from a branch. Returns null when the file does not exist. */
export async function getFileContent(
  repo: RepoRef,
  path: string,
  ref: string
): Promise<string | null> {
  const octokit = getClient()
  try {
    const { data } = await octokit.rest.repos.getContent({
      owner: repo.owner,
      repo: repo.repo,
      path,
      ref
    })
    if (Array.isArray(data) || data.type !== 'file') return null
    return Buffer.from(data.content, 'base64').toString('utf8')
  } catch (error) {
    if (statusOf(error) === 404) return null
    throw error
  }
}

/** Lists file paths on a branch (up to 300 entries). Best effort. */
export async function getRepoPaths(repo: RepoRef, ref: string): Promise<string[]> {
  const octokit = getClient()
  try {
    const { data } = await octokit.rest.git.getTree({
      owner: repo.owner,
      repo: repo.repo,
      tree_sha: ref,
      recursive: '1'
    })
    return data.tree
      .filter((item) => item.type === 'blob' && typeof item.path === 'string')
      .map((item) => item.path as string)
      .slice(0, 300)
  } catch {
    return []
  }
}

export type PushFilesToBranchInput = {
  repo: RepoRef
  branch: string
  baseBranch: string
  commitMessage: string
  files: { path: string; content: string }[]
}

/** Creates the branch from the base branch when missing, then commits files to it. */
export async function pushFilesToBranch(input: PushFilesToBranchInput): Promise<void> {
  const octokit = getClient()
  await ensureBranch(octokit, input.repo, input.branch, input.baseBranch)
  for (const file of input.files) {
    await upsertFile(
      octokit,
      input.repo,
      input.branch,
      file.path,
      file.content,
      `${input.commitMessage} [${file.path}]`
    )
  }
}

/** Opens a pull request, or returns the open one for the same branch. */
export async function openOrGetPullRequest(
  repo: RepoRef,
  input: { branch: string; base: string; title: string; body: string }
): Promise<{ number: number; html_url: string }> {
  const octokit = getClient()
  return openPullRequest(octokit, repo, input)
}

export type CheckRunInfo = {
  name: string
  status: string
  conclusion: string | null
  url: string | null
}

/** Reads the GitHub Actions check runs for a pull request head commit. */
export async function getPullRequestChecks(
  repo: RepoRef,
  prNumber: number
): Promise<{ headSha: string; checks: CheckRunInfo[] }> {
  const octokit = getClient()
  const { data: pr } = await octokit.rest.pulls.get({
    owner: repo.owner,
    repo: repo.repo,
    pull_number: prNumber
  })
  const headSha = pr.head.sha

  const { data } = await octokit.rest.checks.listForRef({
    owner: repo.owner,
    repo: repo.repo,
    ref: headSha,
    filter: 'latest',
    per_page: 50
  })

  const checks: CheckRunInfo[] = data.check_runs.map((run) => ({
    name: run.name ?? 'Check',
    status: run.status ?? 'queued',
    conclusion: run.conclusion ?? null,
    url: run.details_url ?? run.html_url ?? null
  }))

  return { headSha, checks }
}

export type GitHubRepoSummary = {
  fullName: string
  owner: string
  name: string
  isPrivate: boolean
  defaultBranch: string
  url: string
}

/** Lists repositories the server GitHub token can reach (for the repo picker). */
export async function listUserRepos(): Promise<GitHubRepoSummary[]> {
  const octokit = getClient()
  const { data } = await octokit.rest.repos.listForAuthenticatedUser({
    affiliation: 'owner,collaborator,organization_member',
    sort: 'updated',
    per_page: 100
  })
  return data
    .filter((repo) => !repo.archived)
    .map((repo) => ({
      fullName: repo.full_name,
      owner: repo.owner?.login ?? repo.full_name.split('/')[0],
      name: repo.name,
      isPrivate: repo.private,
      defaultBranch: repo.default_branch ?? 'main',
      url: repo.html_url
    }))
}

export type RepoVerification = {
  defaultBranch: string
  canPush: boolean
  isPrivate: boolean
}

/** Checks that a repository exists and the token can reach it. Throws GitHubError otherwise. */
export async function verifyRepo(repo: RepoRef): Promise<RepoVerification> {
  const octokit = getClient()
  try {
    const { data } = await octokit.rest.repos.get({ owner: repo.owner, repo: repo.repo })
    return {
      defaultBranch: data.default_branch,
      canPush: data.permissions?.push ?? false,
      isPrivate: data.private
    }
  } catch (error) {
    if (statusOf(error) === 404) {
      throw new GitHubError(
        `Repository ${repo.owner}/${repo.repo} was not found on GitHub. Pick a repository from the list.`,
        { status: 404, code: 'repo_not_found' }
      )
    }
    if (statusOf(error) === 403) {
      throw new GitHubError(
        `The GitHub token can not access ${repo.owner}/${repo.repo}. Pick a repository it can reach.`,
        { status: 403, code: 'github_forbidden' }
      )
    }
    throw error
  }
}
