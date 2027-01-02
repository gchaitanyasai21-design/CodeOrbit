import { NextResponse } from 'next/server'
import { apiError, requireUser } from '@/lib/api'

export async function POST(_request: Request, context: { params: { id: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const teamId = context.params.id

  const { data: membership } = await supabase
    .from('team_members')
    .select('id, role')
    .eq('user_id', user.id)
    .eq('team_id', teamId)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }

  if (membership.role === 'lead') {
    const { data: others } = await supabase
      .from('team_members')
      .select('id')
      .eq('team_id', teamId)
      .neq('user_id', user.id)
      .order('created_at', { ascending: true })

    const nextLead = others?.[0]
    if (!nextLead) {
      // Last member leaves: the team has no one left, so remove it.
      const { error } = await supabase.from('teams').delete().eq('id', teamId)
      if (error) {
        return apiError(`Could not remove the team: ${error.message}`, 500, {
          code: 'team_delete_failed'
        })
      }
      return NextResponse.json({ left: true, teamDeleted: true })
    }

    const { error: promoteError } = await supabase
      .from('team_members')
      .update({ role: 'lead' })
      .eq('id', nextLead.id)
    if (promoteError) {
      return apiError(`Could not hand over the lead role: ${promoteError.message}`, 500, {
        code: 'lead_transfer_failed'
      })
    }
  }

  const { error } = await supabase
    .from('team_members')
    .delete()
    .eq('id', membership.id)
    .eq('user_id', user.id)

  if (error) {
    return apiError(`Could not leave the team: ${error.message}`, 500, {
      code: 'leave_failed'
    })
  }

  return NextResponse.json({ left: true, teamDeleted: false })
}
