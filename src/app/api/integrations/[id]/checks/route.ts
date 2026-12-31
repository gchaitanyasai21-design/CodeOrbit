import { NextResponse } from 'next/server'
import { apiError, requireUser } from '@/lib/api'
import {
  getPullRequestChecks,
  isGitHubConfigured,
  repoRefFromTeam,
  toGitHubErrorPayload
} from '@/lib/github'
import { evaluateChecks, type CheckRecord } from '@/lib/integration'

const GITHUB_FAILURE_PREFIX = 'GitHub Actions checks failed'

export async function POST(_request: Request, context: { params: { id: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const { data: run } = await supabase
    .from('integration_runs')
    .select('*')
    .eq('id', context.params.id)
    .maybeSingle()

  if (!run) {
    return apiError('Integration run not found.', 404, { code: 'integration_not_found' })
  }

  const { data: submission } = await supabase
    .from('submissions')
    .select('*')
    .eq('id', run.submission_id)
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

  if (run.status === 'approved' || run.status === 'rejected') {
    return apiError('This integration run is already closed.', 409, { code: 'run_closed' })
  }
  if (!run.pr_number) {
    return apiError('This integration run has no pull request to check.', 409, {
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
    return apiError('This team has no GitHub repository connected.', 400, { code: 'repo_missing' })
  }
  if (!isGitHubConfigured()) {
    return apiError(
      'GitHub is not connected on the server. Add GITHUB_TOKEN to .env.local, then restart the server.',
      503,
      { code: 'github_not_configured' }
    )
  }

  let checks: CheckRecord[]
  try {
    const result = await getPullRequestChecks(repo, run.pr_number)
    checks = result.checks.map((item) => ({
      name: item.name,
      status: item.status,
      conclusion: item.conclusion,
      url: item.url
    }))
  } catch (cause) {
    const gh = toGitHubErrorPayload(cause)
    return apiError(gh.message, gh.status, {
      code: gh.code,
      ...(gh.hint ? { hint: gh.hint } : {})
    })
  }

  const checkStatus = evaluateChecks(checks)
  let nextRunStatus = run.status
  let nextDecisionReason = run.decision_reason

  if (checkStatus === 'failed' && run.status === 'completed') {
    nextRunStatus = 'needs_human_decision'
    nextDecisionReason =
      nextDecisionReason ??
      `${GITHUB_FAILURE_PREFIX} on the integration pull request. Fix the code before merging.`
  } else if (
    checkStatus === 'passed' &&
    run.status === 'needs_human_decision' &&
    typeof run.decision_reason === 'string' &&
    run.decision_reason.startsWith(GITHUB_FAILURE_PREFIX)
  ) {
    nextRunStatus = 'completed'
    nextDecisionReason = null
  }

  const { data: updatedRun, error: runError } = await supabase
    .from('integration_runs')
    .update({
      check_status: checkStatus,
      checks,
      status: nextRunStatus,
      decision_reason: nextDecisionReason
    })
    .eq('id', run.id)
    .select('*')
    .single()

  if (runError || !updatedRun) {
    return apiError(`Could not save the check status: ${runError?.message ?? 'unknown error'}`, 500, {
      code: 'checks_save_failed'
    })
  }

  let nextSubmissionStatus = submission.status
  if (
    nextRunStatus === 'needs_human_decision' &&
    run.status === 'completed' &&
    submission.status === 'ai_passed'
  ) {
    nextSubmissionStatus = 'ai_flagged'
  } else if (
    nextRunStatus === 'completed' &&
    run.status === 'needs_human_decision' &&
    submission.status === 'ai_flagged'
  ) {
    nextSubmissionStatus = 'ai_passed'
  }

  if (nextSubmissionStatus !== submission.status) {
    await supabase
      .from('submissions')
      .update({ status: nextSubmissionStatus })
      .eq('id', submission.id)
  }

  return NextResponse.json({
    run: updatedRun,
    submission: { id: submission.id, status: nextSubmissionStatus }
  })
}
