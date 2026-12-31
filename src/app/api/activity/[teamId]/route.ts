import { NextResponse } from 'next/server'
import { apiError, requireUser } from '@/lib/api'
import type { DashboardActivity } from '@/lib/dashboard'

export async function GET(_request: Request, context: { params: { teamId: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const teamId = context.params.teamId

  const { data: membership } = await supabase
    .from('team_members')
    .select('team_id')
    .eq('user_id', user.id)
    .eq('team_id', teamId)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }

  const { data: events, error } = await supabase
    .from('activity_events')
    .select('*')
    .eq('team_id', teamId)
    .order('created_at', { ascending: false })
    .limit(60)

  if (error) {
    return apiError(`Could not load activity: ${error.message}`, 500, {
      code: 'activity_load_failed'
    })
  }

  const actorIds = Array.from(
    new Set(
      (events ?? [])
        .map((event) => event.user_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    )
  )

  const { data: profiles } = actorIds.length
    ? await supabase
        .from('users')
        .select('id, github_username, avatar_url')
        .in('id', actorIds)
    : {
        data: [] as {
          id: string
          github_username: string | null
          avatar_url: string | null
        }[]
      }

  const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]))

  const activity: DashboardActivity[] = (events ?? []).map((event) => {
    const actor = event.user_id ? profileMap.get(event.user_id) : undefined
    return {
      ...event,
      actor_username: actor?.github_username ?? null,
      actor_avatar_url: actor?.avatar_url ?? null
    }
  })

  return NextResponse.json({ events: activity })
}
