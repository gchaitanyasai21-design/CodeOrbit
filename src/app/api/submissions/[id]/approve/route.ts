import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import {
  closePullRequest,
  deleteBranch,
  isGitHubConfigured,
  mergePullRequest,
  repoRefFromTeam,
  toGitHubErrorPayload
} from '@/lib/github'

export async function POST(request: Request, context: { params: { id: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response
  const note =
    typeof parsed.body.note === 'string' ? parsed.body.note.trim().slice(0, 1000) : ''

  const { data: submission } = await supabase
    .from('submissions')
    .select('*')
    .eq('id', context.params.id)
    .maybeSingle()

  if (!submission) {
    return apiError('Submission not found.', 404, { code: 'submission_not_found' })
  }

  const { data: membership } = await supabase
    .from('team_members')
    .select('team_id, role')
    .eq('user_id', user.id)
    .eq('team_id', submission.team_id)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }
  if (membership.role !== 'lead') {
    return apiError('Only the team lead can approve and merge submissions.', 403, {
      code: 'not_lead'
    })
  }

  if (submission.status === 'merged') {
    return apiError('This submission is already merged.', 409, { code: 'already_merged' })
  }
  if (submission.status === 'rejected') {
    return apiError('This submission was rejected. Ask the author to submit again.', 409, {
      code: 'already_rejected'
    })
  }
  const { data: integrationRun } = await supabase
    .from('integration_runs')
    .select('*')
    .eq('submission_id', submission.id)
    .not('pr_number', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const mergePrNumber = integrationRun?.pr_number ?? submission.pr_number
  if (!mergePrNumber) {
    return apiError('This submission has no pull request to merge.', 409, {
      code: 'missing_pr'
    })
  }

  const { data: team } = await supabase
    .from('teams')
    .select('repo_owner, repo_name')
    .eq('id', submission.team_id)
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
      { code: 'github_not_configured' }
    )
  }

  try {
    // Merge the AI-adapted integration PR when it exists; otherwise the original PR.
    await mergePullRequest(repo, mergePrNumber)
  } catch (cause) {
    const gh = toGitHubErrorPayload(cause)
    return apiError(gh.message, gh.status, {
      code: gh.code,
      ...(gh.hint ? { hint: gh.hint } : {})
    })
  }

  const { data: updatedSubmission, error: submissionError } = await supabase
    .from('submissions')
    .update({ status: 'merged' })
    .eq('id', submission.id)
    .select('*')
    .single()

  if (submissionError || !updatedSubmission) {
    return apiError(
      `The pull request merged, but saving the status failed: ${
        submissionError?.message ?? 'unknown error'
      }`,
      500,
      { code: 'submission_update_failed' }
    )
  }

  const { data: task } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', submission.task_id)
    .maybeSingle()

  let updatedTask = null
  if (task) {
    const { data: taskRow } = await supabase
      .from('tasks')
      .update({ status: 'approved' })
      .eq('id', task.id)
      .select('*')
      .maybeSingle()
    updatedTask = taskRow ?? task
  }

  if (integrationRun) {
    await supabase
      .from('integration_runs')
      .update({ status: 'approved' })
      .eq('id', integrationRun.id)
  }

  await supabase.from('activity_events').insert({
    team_id: submission.team_id,
    user_id: user.id,
    type: 'merged',
    metadata: {
      task_title: task?.title ?? null,
      module: task?.module ?? null,
      submission_id: submission.id,
      pr_number: mergePrNumber,
      ...(note ? { note } : {})
    }
  })

  if (integrationRun) {
    // Clean up the original PR and both branches. Best effort.
    if (submission.pr_number && submission.pr_number !== mergePrNumber) {
      await closePullRequest(repo, submission.pr_number)
    }
    if (integrationRun.branch_name) {
      await deleteBranch(repo, integrationRun.branch_name)
    }
  }
  if (submission.branch_name) {
    await deleteBranch(repo, submission.branch_name)
  }

  return NextResponse.json({ submission: updatedSubmission, task: updatedTask })
}
