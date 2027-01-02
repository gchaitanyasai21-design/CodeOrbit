import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import {
  closePullRequest,
  deleteBranch,
  repoRefFromTeam,
  requireGitHubToken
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
    return apiError('Only the team lead can request changes.', 403, { code: 'not_lead' })
  }

  if (submission.status === 'merged') {
    return apiError('This submission is already merged and can not be rejected.', 409, {
      code: 'already_merged'
    })
  }
  if (submission.status === 'rejected') {
    return apiError('Changes were already requested on this submission.', 409, {
      code: 'already_rejected'
    })
  }
  const { data: updatedSubmission, error: submissionError } = await supabase
    .from('submissions')
    .update({ status: 'rejected' })
    .eq('id', submission.id)
    .select('*')
    .single()

  if (submissionError || !updatedSubmission) {
    return apiError(
      `Could not update the submission: ${submissionError?.message ?? 'unknown error'}`,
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
      .update({ status: 'changes_requested' })
      .eq('id', task.id)
      .select('*')
      .maybeSingle()
    updatedTask = taskRow ?? task
  }

  await supabase.from('activity_events').insert({
    team_id: submission.team_id,
    user_id: user.id,
    type: 'rejected',
    metadata: {
      task_title: task?.title ?? null,
      module: task?.module ?? null,
      submission_id: submission.id,
      ...(note ? { note } : {})
    }
  })

  const { data: integrationRun } = await supabase
    .from('integration_runs')
    .select('*')
    .eq('submission_id', submission.id)
    .not('pr_number', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (integrationRun) {
    await supabase
      .from('integration_runs')
      .update({ status: 'rejected' })
      .eq('id', integrationRun.id)
  }

  // Close the pull requests so the next submission opens a fresh one.
  if (submission.pr_number || integrationRun?.pr_number) {
    const github = await requireGitHubToken(supabase)
    if (!github.ok) return NextResponse.json({ submission: updatedSubmission, task: updatedTask })
    const gitHubToken = github.token
    const { data: team } = await supabase
      .from('teams')
      .select('repo_owner, repo_name')
      .eq('id', submission.team_id)
      .maybeSingle()
    const repo = team ? repoRefFromTeam(team) : null
    if (repo) {
      if (submission.pr_number) {
        await closePullRequest(repo, submission.pr_number, gitHubToken)
      }
      if (integrationRun?.pr_number && integrationRun.pr_number !== submission.pr_number) {
        await closePullRequest(repo, integrationRun.pr_number, gitHubToken)
      }
      if (integrationRun?.branch_name) {
        await deleteBranch(repo, integrationRun.branch_name, gitHubToken)
      }
    }
  }

  return NextResponse.json({ submission: updatedSubmission, task: updatedTask })
}
