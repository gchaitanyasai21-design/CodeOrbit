import { NextResponse } from 'next/server'
import { apiError, requireUser } from '@/lib/api'
import { isAiConfigured } from '@/lib/ai'
import type { SubmissionDetail } from '@/lib/dashboard'

export async function GET(_request: Request, context: { params: { id: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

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

  const [{ data: report }, { data: integration }, { data: task }, { data: author }] = await Promise.all([
    supabase
      .from('ai_reports')
      .select('*')
      .eq('submission_id', submission.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('integration_runs')
      .select('*')
      .eq('submission_id', submission.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from('tasks').select('*').eq('id', submission.task_id).maybeSingle(),
    supabase
      .from('users')
      .select('id, github_username, avatar_url')
      .eq('id', submission.author_id)
      .maybeSingle()
  ])

  const isLead = membership.role === 'lead'
  const isAuthor = submission.author_id === user.id
  const closed = submission.status === 'merged' || submission.status === 'rejected'
  const reviewable =
    submission.status === 'pending' ||
    submission.status === 'ai_checking' ||
    submission.status === 'ai_passed' ||
    submission.status === 'ai_flagged' ||
    submission.status === 'approved'
  const aiConfigured = isAiConfigured()

  const detail: SubmissionDetail = {
    submission,
    report: report ?? null,
    integration: integration ?? null,
    task: task ?? null,
    author: {
      id: submission.author_id,
      username: author?.github_username ?? null,
      avatar_url: author?.avatar_url ?? null
    },
    canReview: isLead && reviewable,
    canResubmit: isAuthor && submission.status === 'rejected',
    aiConfigured,
    canRunAi:
      aiConfigured &&
      (isLead || isAuthor) &&
      !closed &&
      submission.status !== 'ai_checking'
  }

  return NextResponse.json(detail)
}
