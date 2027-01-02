import type {
  ActivityEvent,
  AiReport,
  IntegrationRun,
  MemberRole,
  ModuleKey,
  Submission,
  Task,
  Team,
  TeamModule
} from '@/lib/types'

export type DashboardTeam = Pick<
  Team,
  'id' | 'name' | 'repo_owner' | 'repo_name' | 'invite_code'
>

export type DashboardMember = {
  id: string
  user_id: string
  role: MemberRole
  module: ModuleKey | null
  branch_name: string | null
  username: string | null
  avatar_url: string | null
}

/** Light submission row used by the canvas (no file payloads or diffs). */
export type DashboardSubmission = Pick<
  Submission,
  | 'id'
  | 'task_id'
  | 'team_id'
  | 'author_id'
  | 'branch_name'
  | 'pr_number'
  | 'pr_url'
  | 'status'
  | 'created_at'
  | 'updated_at'
>

export type DashboardActivity = ActivityEvent & {
  actor_username: string | null
  actor_avatar_url: string | null
}

export type DashboardData = {
  team: DashboardTeam
  modules: TeamModule[]
  members: DashboardMember[]
  tasks: Task[]
  submissions: DashboardSubmission[]
  activity: DashboardActivity[]
  currentUser: { id: string; username: string; avatar_url: string | null }
  currentMembership: { role: MemberRole; module: ModuleKey | null }
}

/** Server capabilities shown in the UI (never includes secret values). */
export type Capabilities = {
  github: boolean
  ai: boolean
  repoConnected: boolean
}

export type SubmissionFile = { path: string; content: string }

export type SubmissionDetail = {
  submission: Submission
  report: AiReport | null
  integration: IntegrationRun | null
  task: Task | null
  author: { id: string; username: string | null; avatar_url: string | null } | null
  canReview: boolean
  canResubmit: boolean
  aiConfigured: boolean
  canRunAi: boolean
}

export type TaskDraft = { path: string; content: string }
