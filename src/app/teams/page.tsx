import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/env'
import { TeamsPanel, type TeamCard } from '@/components/TeamsPanel'

export const dynamic = 'force-dynamic'

export default async function TeamsPage() {
  if (!isSupabaseConfigured()) {
    redirect('/login')
  }

  const supabase = createClient()

  const {
    data: { user }
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('users')
    .select('id, github_username, avatar_url')
    .eq('id', user.id)
    .maybeSingle()

  const { data: memberships } = await supabase
    .from('team_members')
    .select('team_id, role')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })

  const rows = memberships ?? []
  const teamIds = rows.map((row) => row.team_id)

  let teams: TeamCard[] = []
  if (teamIds.length > 0) {
    const [{ data: teamRows }, { data: allMembers }] = await Promise.all([
      supabase
        .from('teams')
        .select('id, name, repo_owner, repo_name, invite_code, created_at')
        .in('id', teamIds),
      supabase.from('team_members').select('team_id').in('team_id', teamIds)
    ])

    const teamMap = new Map((teamRows ?? []).map((team) => [team.id, team]))
    const counts = new Map<string, number>()
    for (const member of allMembers ?? []) {
      counts.set(member.team_id, (counts.get(member.team_id) ?? 0) + 1)
    }

    teams = rows.flatMap((row) => {
      const team = teamMap.get(row.team_id)
      if (!team) return []
      return [
        {
          id: team.id,
          name: team.name,
          repoOwner: team.repo_owner,
          repoName: team.repo_name,
          inviteCode: team.invite_code,
          createdAt: team.created_at,
          role: row.role,
          memberCount: counts.get(team.id) ?? 0
        }
      ]
    })
  }

  return (
    <TeamsPanel
      teams={teams}
      user={{
        username: profile?.github_username ?? 'developer',
        avatarUrl: profile?.avatar_url ?? null
      }}
    />
  )
}
