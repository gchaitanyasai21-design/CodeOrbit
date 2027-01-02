import { NextResponse } from 'next/server'
import { apiError, requireUser } from '@/lib/api'

export async function DELETE(_request: Request, context: { params: { id: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const teamId = context.params.id

  const { data: membership } = await supabase
    .from('team_members')
    .select('role')
    .eq('user_id', user.id)
    .eq('team_id', teamId)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }
  if (membership.role !== 'lead') {
    return apiError('Only the team lead can delete the team.', 403, { code: 'not_lead' })
  }

  const { error } = await supabase.from('teams').delete().eq('id', teamId)
  if (error) {
    return apiError(`Could not delete the team: ${error.message}`, 500, {
      code: 'team_delete_failed'
    })
  }

  return NextResponse.json({ deleted: teamId })
}
