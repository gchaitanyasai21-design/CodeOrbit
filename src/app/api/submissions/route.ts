import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import { isAiConfigured } from '@/lib/ai'
import {
  isGitHubConfigured,
  pushFilesAndOpenPr,
  repoRefFromTeam,
  toGitHubErrorPayload
} from '@/lib/github'
import { isModuleKey, moduleBranch } from '@/lib/types'
import { validateFilePath } from '@/lib/workspace'

// Git operations (branch, commits, PR) can take several seconds.
export const maxDuration = 60

const MAX_FILES = 10
const MAX_FILE_CHARS = 200_000

type FileInput = { path: string; content: string }

function parseFiles(value: unknown): { files: FileInput[] } | { error: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { error: 'Add at least one file to submit.' }
  }
  if (value.length > MAX_FILES) {
    return { error: `Send at most ${MAX_FILES} files per submission.` }
  }

  const files: FileInput[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { error: 'Each file must have a path and text content.' }
    }
    const record = item as Record<string, unknown>
    const rawPath = typeof record.path === 'string' ? record.path.trim() : ''
    const content = typeof record.content === 'string' ? record.content : null

    const pathError = validateFilePath(rawPath)
    if (pathError) return { error: pathError }
    if (content === null) return { error: `File ${rawPath} must contain text.` }
    if (content.trim().length === 0) return { error: `File ${rawPath} is empty.` }
    if (content.length > MAX_FILE_CHARS) {
      return {
        error: `File ${rawPath} is too large. Keep each file under 200,000 characters.`
      }
    }
    if (files.some((file) => file.path === rawPath)) {
      return { error: `File ${rawPath} is included twice.` }
    }
    files.push({ path: rawPath, content })
  }

  return { files }
}

export async function POST(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response

  const { task_id, files: rawFiles } = parsed.body
  const taskId = typeof task_id === 'string' ? task_id.trim() : ''
  if (!taskId) {
    return apiError('Missing task_id.', 400, { code: 'invalid_task', field: 'task_id' })
  }

  const parsedFiles = parseFiles(rawFiles)
  if ('error' in parsedFiles) {
    return apiError(parsedFiles.error, 400, { code: 'invalid_files', field: 'files' })
  }
  const files = parsedFiles.files

  const { data: task } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (!task) {
    return apiError('Task not found.', 404, { code: 'task_not_found' })
  }

  const { data: membership } = await supabase
    .from('team_members')
    .select('team_id, role, module')
    .eq('user_id', user.id)
    .eq('team_id', task.team_id)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }

  if (!isModuleKey(task.module) || membership.module !== task.module) {
    return apiError('You can only submit work for your assigned module.', 403, {
      code: 'module_mismatch'
    })
  }

  const { data: moduleRow } = await supabase
    .from('team_modules')
    .select('name')
    .eq('team_id', membership.team_id)
    .eq('key', task.module)
    .maybeSingle()

  if (task.assigned_to !== null && task.assigned_to !== user.id) {
    return apiError('This task is assigned to another member.', 403, {
      code: 'task_assigned_to_other'
    })
  }

  if (task.status === 'approved') {
    return apiError('This task is already merged.', 409, { code: 'task_approved' })
  }

  const { data: activeSubmissions } = await supabase
    .from('submissions')
    .select('id, status')
    .eq('task_id', task.id)
    .in('status', ['pending', 'ai_checking', 'ai_passed', 'ai_flagged', 'approved'])

  if (activeSubmissions && activeSubmissions.length > 0) {
    return apiError('This task already has a submission waiting for review.', 409, {
      code: 'submission_pending'
    })
  }

  const { data: team } = await supabase
    .from('teams')
    .select('repo_owner, repo_name')
    .eq('id', membership.team_id)
    .maybeSingle()

  const repo = team ? repoRefFromTeam(team) : null
  if (!repo) {
    return apiError('This team has no GitHub repository connected.', 400, {
      code: 'repo_missing'
    })
  }

  if (!isGitHubConfigured()) {
    return apiError(
      'GitHub is not connected on the server. Add GITHUB_TOKEN to .env.local, then restart the server.',
      503,
      {
        code: 'github_not_configured',
        hint: 'Create a GitHub personal access token with "repo" scope and write access to the team repository.'
      }
    )
  }

  const moduleKey = task.module
  const moduleLabel = moduleRow?.name ?? task.module
  const branch = moduleBranch(moduleKey)
  const commitMessage = `feat(${moduleKey}): ${task.title}`
  const { data: profile } = await supabase
    .from('users')
    .select('github_username')
    .eq('id', user.id)
    .maybeSingle()
  const author = profile?.github_username ? `@${profile.github_username}` : 'a team member'

  let gitResult
  try {
    gitResult = await pushFilesAndOpenPr({
      repo,
      module: moduleKey,
      branch,
      title: `[${moduleLabel}] ${task.title}`,
      body: [
        `## ${task.title}`,
        '',
        `Module: **${moduleLabel}** (\`${branch}\`)`,
        `Author: ${author}`,
        '',
        task.description ?? 'No description provided.',
        '',
        'Submitted through CodeOrbit. Files:',
        ...files.map((file) => `- \`${file.path}\``)
      ].join('\n'),
      commitMessage,
      files
    })
  } catch (cause) {
    const gh = toGitHubErrorPayload(cause)
    return apiError(gh.message, gh.status, {
      code: gh.code,
      ...(gh.hint ? { hint: gh.hint } : {})
    })
  }

  const { data: submission, error: insertError } = await supabase
    .from('submissions')
    .insert({
      task_id: task.id,
      team_id: membership.team_id,
      author_id: user.id,
      branch_name: gitResult.branch,
      pr_number: gitResult.prNumber,
      pr_url: gitResult.prUrl,
      commit_message: commitMessage,
      files,
      diff: gitResult.diff,
      status: 'pending'
    })
    .select('*')
    .single()

  if (insertError || !submission) {
    return apiError(
      `The pull request was opened, but saving the submission failed: ${
        insertError?.message ?? 'unknown error'
      }`,
      500,
      { code: 'submission_save_failed', pr_url: gitResult.prUrl }
    )
  }

  const { data: updatedTask } = await supabase
    .from('tasks')
    .update({ status: 'submitted' })
    .eq('id', task.id)
    .select('*')
    .maybeSingle()

  await supabase.from('activity_events').insert({
    team_id: membership.team_id,
    user_id: user.id,
    type: 'submitted',
    metadata: {
      task_title: task.title,
      module: moduleKey,
      submission_id: submission.id,
      pr_number: gitResult.prNumber
    }
  })

  return NextResponse.json(
    {
      submission: {
        id: submission.id,
        status: submission.status,
        pr_url: submission.pr_url,
        pr_number: submission.pr_number,
        branch_name: submission.branch_name
      },
      task: updatedTask ?? task,
      ai: { status: isAiConfigured() ? 'pending' : 'skipped' }
    },
    { status: 201 }
  )
}
