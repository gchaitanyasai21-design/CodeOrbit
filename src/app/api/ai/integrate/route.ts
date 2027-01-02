import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import { adaptCode, AiError, isAiConfigured } from '@/lib/ai'
import {
  getFileContent,
  getPullRequestChecks,
  getRepoDefaultBranch,
  getRepoPaths,
  GitHubError,
  openOrGetPullRequest,
  pushFilesToBranch,
  repoRefFromTeam,
  requireGitHubToken,
  toGitHubErrorPayload,
  type CheckRunInfo
} from '@/lib/github'
import { evaluateChecks, type CheckRecord, type CheckStatus, type IntegrationFileRecord } from '@/lib/integration'
import { isModuleKey } from '@/lib/types'

// The AI call, git push and check polling can take longer than the default timeout.
export const maxDuration = 60

const MAX_POLL_ATTEMPTS = 4
const POLL_DELAY_MS = 2500

type FileInput = { path: string; content: string }

function storedFiles(value: unknown): FileInput[] {
  if (!Array.isArray(value)) return []
  const files: FileInput[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    if (typeof record.path === 'string' && typeof record.content === 'string') {
      files.push({ path: record.path, content: record.content })
    }
  }
  return files
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseScripts(raw: string | null): string | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { scripts?: unknown }
    if (parsed && parsed.scripts && typeof parsed.scripts === 'object') {
      return JSON.stringify(parsed.scripts, null, 2)
    }
  } catch {
    // Ignore an unreadable package.json.
  }
  return null
}

async function pollChecks(
  repo: { owner: string; repo: string },
  prNumber: number,
  token: string
): Promise<{ checks: CheckRecord[]; status: CheckStatus }> {
  let checks: CheckRecord[] = []
  let status: CheckStatus = 'not_configured'

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    try {
      const result = await getPullRequestChecks(repo, prNumber, token)
      checks = result.checks.map((run: CheckRunInfo) => ({
        name: run.name,
        status: run.status,
        conclusion: run.conclusion,
        url: run.url
      }))
      status = evaluateChecks(checks)
      if (status === 'passed' || status === 'failed') {
        return { checks, status }
      }
    } catch {
      // Transient GitHub error: try again until the attempts run out.
    }
    if (attempt < MAX_POLL_ATTEMPTS - 1) await sleep(POLL_DELAY_MS)
  }

  return { checks, status }
}

export async function POST(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response

  const submissionId =
    typeof parsed.body.submission_id === 'string' ? parsed.body.submission_id.trim() : ''
  if (!submissionId) {
    return apiError('Missing submission_id.', 400, {
      code: 'invalid_submission',
      field: 'submission_id'
    })
  }

  const { data: submission } = await supabase
    .from('submissions')
    .select('*')
    .eq('id', submissionId)
    .maybeSingle()

  if (!submission) {
    return apiError('Submission not found.', 404, { code: 'submission_not_found' })
  }

  const { data: membership } = await supabase
    .from('team_members')
    .select('team_id, role, module')
    .eq('user_id', user.id)
    .eq('team_id', submission.team_id)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }

  const isLead = membership.role === 'lead'
  if (!isLead && submission.author_id !== user.id) {
    return apiError('Only the submission author or the team lead can run the AI integration.', 403, {
      code: 'forbidden'
    })
  }

  if (submission.status === 'merged' || submission.status === 'rejected') {
    return apiError('This submission is already closed.', 409, { code: 'submission_closed' })
  }

  if (submission.status === 'ai_checking') {
    return apiError('An AI integration is already running for this submission.', 409, {
      code: 'ai_checking_in_progress'
    })
  }

  if (!isAiConfigured()) {
    return apiError(
      'AI is not configured on the server. Add GROQ_API_KEY or GEMINI_API_KEY to .env.local, then restart the server.',
      503,
      {
        code: 'ai_not_configured',
        hint: 'Create free keys at https://console.groq.com and https://aistudio.google.com/apikey.'
      }
    )
  }

  const github = await requireGitHubToken(supabase)
  if (!github.ok) return github.response
  const gitHubToken = github.token

  const { data: task } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', submission.task_id)
    .maybeSingle()

  if (!task) {
    return apiError('The task for this submission no longer exists.', 404, {
      code: 'task_not_found'
    })
  }

  if (!isModuleKey(task.module) || membership.module !== task.module) {
    if (!isLead) {
      return apiError('You can only integrate work for your assigned module.', 403, {
        code: 'module_mismatch'
      })
    }
  }

  const [{ data: team }, { data: moduleRow }] = await Promise.all([
    supabase
      .from('teams')
      .select('repo_owner, repo_name')
      .eq('id', submission.team_id)
      .maybeSingle(),
    supabase
      .from('team_modules')
      .select('name')
      .eq('team_id', submission.team_id)
      .eq('key', task.module)
      .maybeSingle()
  ])

  const repo = team ? repoRefFromTeam(team) : null
  if (!repo) {
    return apiError('This team has no GitHub repository connected.', 400, { code: 'repo_missing' })
  }

  const submitted = storedFiles(submission.files)
  if (submitted.length === 0) {
    return apiError('This submission has no files to integrate.', 400, { code: 'no_files' })
  }

  const { error: lockError } = await supabase
    .from('submissions')
    .update({ status: 'ai_checking' })
    .eq('id', submission.id)
    .select('id')
    .single()

  if (lockError) {
    return apiError(`Could not start the AI integration: ${lockError.message}`, 500, {
      code: 'integration_start_failed'
    })
  }

  const moduleKey = task.module
  const moduleLabel = moduleRow?.name ?? task.module
  const branchName = `integration/${moduleKey}-${submission.id.slice(0, 8)}`

  try {
    const baseBranch = await getRepoDefaultBranch(repo, gitHubToken)

    const [baseContents, repoPaths, packageRaw] = await Promise.all([
      Promise.all(
        submitted.map((file) => getFileContent(repo, file.path, baseBranch, gitHubToken))
      ),
      getRepoPaths(repo, baseBranch, gitHubToken),
      getFileContent(repo, 'package.json', baseBranch, gitHubToken)
    ])

    const plan = await adaptCode({
      taskTitle: task.title,
      taskDescription: task.description,
      moduleLabel,
      repoLabel: `${repo.owner}/${repo.repo}`,
      baseBranch,
      repoPaths,
      packageScripts: parseScripts(packageRaw),
      files: submitted.map((file, index) => ({
        path: file.path,
        submitted: file.content,
        base: baseContents[index] ?? null
      })),
      originalDiff: submission.diff
    })

    // The lead may have approved or rejected while the model was running.
    const { data: current } = await supabase
      .from('submissions')
      .select('status')
      .eq('id', submission.id)
      .maybeSingle()

    if (!current || current.status !== 'ai_checking') {
      return apiError(
        'The submission was already decided while the AI integration was running.',
        409,
        { code: 'submission_changed' }
      )
    }

    const fileRecords: IntegrationFileRecord[] = plan.files.map((file) => {
      const original = submitted.find((item) => item.path === file.path)?.content ?? ''
      return {
        path: file.path,
        original,
        adapted: file.content,
        changed: original !== file.content,
        note: file.note
      }
    })

    if (plan.needsHumanDecision) {
      const { data: run, error: runError } = await supabase
        .from('integration_runs')
        .insert({
          submission_id: submission.id,
          status: 'needs_human_decision',
          base_branch: baseBranch,
          branch_name: null,
          pr_number: null,
          pr_url: null,
          summary: plan.summary,
          decision_reason: plan.decisionReason,
          issues: plan.issues,
          files: fileRecords,
          check_status: 'not_configured',
          checks: []
        })
        .select('*')
        .single()

      if (runError || !run) {
        throw new Error(`Could not save the integration run: ${runError?.message ?? 'unknown error'}`)
      }

      const { data: finalized } = await supabase
        .from('submissions')
        .update({ status: 'ai_flagged' })
        .eq('id', submission.id)
        .eq('status', 'ai_checking')
        .select('id')
        .maybeSingle()

      if (!finalized) {
        return apiError(
          'The submission was already decided while the AI integration was running.',
          409,
          { code: 'submission_changed' }
        )
      }

      return NextResponse.json({
        run,
        submission: { id: submission.id, status: 'ai_flagged' }
      })
    }

    let pr: { number: number; html_url: string }
    try {
      await pushFilesToBranch(
        {
          repo,
          branch: branchName,
          baseBranch,
          commitMessage: `chore(integration): adapt "${task.title}" to ${baseBranch}`,
          files: plan.files.map((file) => ({ path: file.path, content: file.content }))
        },
        gitHubToken
      )

      pr = await openOrGetPullRequest(
        repo,
        {
        branch: branchName,
        base: baseBranch,
        title: `[Integration] ${task.title}`,
        body: [
          `## AI integration: ${task.title}`,
          '',
          `Module: **${moduleLabel}**`,
          `Adapted for \`${baseBranch}\` by the CodeOrbit AI integration agent.`,
          submission.pr_url ? `Original pull request: ${submission.pr_url}` : '',
          '',
          plan.summary,
          '',
          'Changed files:',
          ...fileRecords.map(
            (file) =>
              `- \`${file.path}\`${file.changed ? ' (adapted)' : ' (unchanged)'}${
                file.note ? ` — ${file.note}` : ''
              }`
          ),
          '',
          'GitHub Actions validates this branch. The team lead approves before merge.'
        ]
          .filter((line) => line !== '')
          .join('\n')
        },
        gitHubToken
      )
    } catch (cause) {
      const gh = toGitHubErrorPayload(cause)
      if (gh.code === 'github_no_changes') {
        const { data: run, error: runError } = await supabase
          .from('integration_runs')
          .insert({
            submission_id: submission.id,
            status: 'needs_human_decision',
            base_branch: baseBranch,
            summary: 'The adapted code is identical to main, so there is nothing to merge.',
            decision_reason:
              'The submitted code already matches main. Check the task, or ask the author to add the missing work.',
            issues: plan.issues,
            files: fileRecords,
            check_status: 'not_configured',
            checks: []
          })
          .select('*')
          .single()

        if (runError || !run) {
          throw new Error(`Could not save the integration run: ${runError?.message ?? 'unknown error'}`)
        }

        await supabase
          .from('submissions')
          .update({ status: 'ai_flagged' })
          .eq('id', submission.id)
          .eq('status', 'ai_checking')

        return NextResponse.json({
          run,
          submission: { id: submission.id, status: 'ai_flagged' }
        })
      }
      throw cause
    }

    const { data: run, error: runError } = await supabase
      .from('integration_runs')
      .insert({
        submission_id: submission.id,
        status: 'running',
        base_branch: baseBranch,
        branch_name: branchName,
        pr_number: pr.number,
        pr_url: pr.html_url,
        summary: plan.summary,
        decision_reason: plan.decisionReason,
        issues: plan.issues,
        files: fileRecords,
        check_status: 'pending',
        checks: []
      })
      .select('*')
      .single()

    if (runError || !run) {
      throw new Error(`The pull request was opened, but saving the run failed: ${
        runError?.message ?? 'unknown error'
      }`)
    }

    const { checks, status: checkStatus } = await pollChecks(repo, pr.number, gitHubToken)

    let finalRunStatus: 'completed' | 'needs_human_decision' = 'completed'
    let decisionReason = plan.decisionReason
    if (checkStatus === 'failed') {
      finalRunStatus = 'needs_human_decision'
      decisionReason =
        decisionReason ??
        'GitHub Actions checks failed on the integration pull request. Fix the code before merging.'
    }

    const { data: updatedRun } = await supabase
      .from('integration_runs')
      .update({
        status: finalRunStatus,
        decision_reason: decisionReason,
        check_status: checkStatus,
        checks
      })
      .eq('id', run.id)
      .select('*')
      .single()

    const nextSubmissionStatus = finalRunStatus === 'completed' ? 'ai_passed' : 'ai_flagged'
    const { data: finalized } = await supabase
      .from('submissions')
      .update({ status: nextSubmissionStatus })
      .eq('id', submission.id)
      .eq('status', 'ai_checking')
      .select('id')
      .maybeSingle()

    if (!finalized) {
      return apiError(
        'The submission was already decided while the AI integration was running.',
        409,
        { code: 'submission_changed', run: updatedRun ?? run }
      )
    }

    return NextResponse.json({
      run: updatedRun ?? run,
      submission: { id: submission.id, status: nextSubmissionStatus }
    })
  } catch (cause) {
    // Release the lock only if no lead decision replaced it.
    await supabase
      .from('submissions')
      .update({ status: 'pending' })
      .eq('id', submission.id)
      .eq('status', 'ai_checking')

    const message =
      cause instanceof AiError
        ? cause.message
        : cause instanceof GitHubError
          ? cause.message
          : cause instanceof Error && cause.message
            ? cause.message
            : 'AI integration failed. Try again.'

    const { data: failedRun } = await supabase
      .from('integration_runs')
      .insert({
        submission_id: submission.id,
        status: 'failed',
        summary: message,
        files: [],
        issues: [],
        check_status: 'not_configured',
        checks: []
      })
      .select('*')
      .single()

    if (cause instanceof AiError) {
      return apiError(cause.message, cause.status, {
        code: cause.code,
        ...(cause.hint ? { hint: cause.hint } : {}),
        run: failedRun
      })
    }
    if (cause instanceof GitHubError) {
      const gh = toGitHubErrorPayload(cause)
      return apiError(gh.message, gh.status, {
        code: gh.code,
        ...(gh.hint ? { hint: gh.hint } : {}),
        run: failedRun
      })
    }
    return apiError(message, 502, { code: 'integration_error', run: failedRun })
  }
}
