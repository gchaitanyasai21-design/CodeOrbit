import type { Database } from './database.types'

export type { Database, Json } from './database.types'

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']

export type UserProfile = Tables<'users'>
export type Team = Tables<'teams'>
export type TeamMember = Tables<'team_members'>
export type Task = Tables<'tasks'>
export type Submission = Tables<'submissions'>
export type AiReport = Tables<'ai_reports'>
export type IntegrationRun = Tables<'integration_runs'>
export type IntegrationRunStatus = IntegrationRun['status']
export type ActivityEvent = Tables<'activity_events'>

export type ModuleKey = 'database' | 'uiux' | 'api' | 'prototype'
export type MemberRole = 'lead' | 'member'
export type TaskStatus = Task['status']
export type SubmissionStatus = Submission['status']
export type ActivityType = ActivityEvent['type']

export const MODULE_KEYS: ModuleKey[] = ['database', 'uiux', 'api', 'prototype']

export const MODULES: Record<
  ModuleKey,
  { label: string; branch: string; color: string; description: string }
> = {
  database: {
    label: 'Database',
    branch: 'feature/database',
    color: '#22d3ee',
    description: 'Schema, models and queries'
  },
  uiux: {
    label: 'UI/UX',
    branch: 'feature/uiux',
    color: '#a78bfa',
    description: 'Screens, components and styling'
  },
  api: {
    label: 'API',
    branch: 'feature/api',
    color: '#fbbf24',
    description: 'Routes, services and integration'
  },
  prototype: {
    label: 'Prototype',
    branch: 'feature/prototype',
    color: '#34d399',
    description: 'Flow, wireframes and validation'
  }
}

export function isModuleKey(value: unknown): value is ModuleKey {
  return typeof value === 'string' && (MODULE_KEYS as string[]).includes(value)
}

export type AiIssue = {
  severity: 'error' | 'warning' | 'info'
  file?: string
  line?: number | null
  message: string
  suggestion?: string
}
