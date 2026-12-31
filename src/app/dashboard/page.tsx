import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/env'
import { isGitHubConfigured } from '@/lib/github'
import { isAiConfigured } from '@/lib/ai'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import type {
  Capabilities,
  DashboardActivity,
  DashboardData,
  DashboardMember,
  DashboardSubmission
} from '@/lib/dashboard'
import type { ModuleKey } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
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

  const { data: membership } = await supabase
    .from('team_members')
    .select('id, team_id, role, module, branch_name')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!membership) {
    redirect('/onboarding')
  }

  const { data: team } = await supabase
    .from('teams')
    .select('id, name, repo_owner, repo_name, invite_code')
    .eq('id', membership.team_id)
    .maybeSingle()

  if (!team) {
    redirect('/onboarding')
  }

  const { data: memberRows } = await supabase
    .from('team_members')
    .select('id, user_id, role, module, branch_name')
    .eq('team_id', team.id)
    .order('created_at', { ascending: true })

  const rows = memberRows ?? []
  const memberIds = rows.map((member) => member.user_id)

  const { data: profiles } = memberIds.length
    ? await supabase
        .from('users')
        .select('id, github_username, avatar_url')
        .in('id', memberIds)
    : {
        data: [] as {
          id: string
          github_username: string | null
          avatar_url: string | null
        }[]
      }

  const profileMap = new Map((profiles ?? []).map((row) => [row.id, row]))

  const members: DashboardMember[] = rows.map((member) => {
    const rowProfile = profileMap.get(member.user_id)
    return {
      id: member.id,
      user_id: member.user_id,
      role: member.role,
      module: (member.module as ModuleKey | null) ?? null,
      branch_name: member.branch_name,
      username: rowProfile?.github_username ?? null,
      avatar_url: rowProfile?.avatar_url ?? null
    }
  })

  const [tasksResult, submissionsResult, activityResult] = await Promise.all([
    supabase
      .from('tasks')
      .select('*')
      .eq('team_id', team.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('submissions')
      .select(
        'id, task_id, team_id, author_id, branch_name, pr_number, pr_url, status, created_at, updated_at'
      )
      .eq('team_id', team.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('activity_events')
      .select('*')
      .eq('team_id', team.id)
      .order('created_at', { ascending: false })
      .limit(60)
  ])

  const submissions: DashboardSubmission[] = submissionsResult.data ?? []

  const activity: DashboardActivity[] = (activityResult.data ?? []).map((event) => {
    const actor = event.user_id ? profileMap.get(event.user_id) : undefined
    return {
      ...event,
      actor_username: actor?.github_username ?? null,
      actor_avatar_url: actor?.avatar_url ?? null
    }
  })

  const currentUsername = profile?.github_username ?? 'developer'
  const currentMembership = members.find((member) => member.user_id === user.id)

  const data: DashboardData = {
    team: {
      id: team.id,
      name: team.name,
      repo_owner: team.repo_owner,
      repo_name: team.repo_name,
      invite_code: team.invite_code
    },
    members,
    tasks: tasksResult.data ?? [],
    submissions,
    activity,
    currentUser: {
      id: user.id,
      username: currentUsername,
      avatar_url: profile?.avatar_url ?? null
    },
    currentMembership: {
      role: currentMembership?.role ?? membership.role,
      module: (currentMembership?.module ?? (membership.module as ModuleKey | null)) ?? null
    }
  }

  const capabilities: Capabilities = {
    github: isGitHubConfigured(),
    ai: isAiConfigured(),
    repoConnected: Boolean(team.repo_owner && team.repo_name)
  }

  return <DashboardShell data={data} capabilities={capabilities} />
}
