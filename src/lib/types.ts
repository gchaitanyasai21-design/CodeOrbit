import type { Database } from './database.types'

export type { Database, Json } from './database.types'

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']

export type UserProfile = Tables<'users'>
export type Team = Tables<'teams'>
export type TeamMember = Tables<'team_members'>
export type TeamModule = Tables<'team_modules'>
export type Task = Tables<'tasks'>
export type Submission = Tables<'submissions'>
export type AiReport = Tables<'ai_reports'>
export type IntegrationRun = Tables<'integration_runs'>
export type IntegrationRunStatus = IntegrationRun['status']
export type ActivityEvent = Tables<'activity_events'>

/** Module key: a lowercase slug such as "database" or "frontend". */
export type ModuleKey = string
export type MemberRole = 'lead' | 'member'
export type TaskStatus = Task['status']
export type SubmissionStatus = Submission['status']
export type ActivityType = ActivityEvent['type']

/** Maximum number of members in one team. */
export const MAX_TEAM_MEMBERS = 7

/** Colours offered for new modules (picked by name, skipping used ones). */
export const MODULE_COLORS = [
  '#22d3ee',
  '#a78bfa',
  '#fbbf24',
  '#34d399',
  '#fb7185',
  '#60a5fa',
  '#f472b6',
  '#f97316'
]

/** Modules seeded into every new team. The lead can remove or add more. */
export const DEFAULT_MODULES: { key: string; name: string; color: string }[] = [
  { key: 'database', name: 'Database', color: '#22d3ee' },
  { key: 'uiux', name: 'UI/UX', color: '#a78bfa' },
  { key: 'api', name: 'API', color: '#fbbf24' },
  { key: 'prototype', name: 'Prototype', color: '#34d399' }
]

export const MODULE_SLUG = /^[a-z0-9][a-z0-9-]{0,29}$/

export function isModuleKey(value: unknown): value is ModuleKey {
  return typeof value === 'string' && MODULE_SLUG.test(value)
}

/** Turns a typed module name into a safe branch/branch key, e.g. "Front End!" -> "front-end". */
export function slugifyModuleName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
  return slug || 'module'
}

export function moduleBranch(key: string): string {
  return `feature/${key}`
}

export function moduleColorForName(name: string, used: string[] = []): string {
  let hash = 0
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const available = MODULE_COLORS.filter((color) => !used.includes(color))
  const pool = available.length > 0 ? available : MODULE_COLORS
  return pool[hash % pool.length]
}

export type ModuleMeta = { key: string; name: string; color: string }

/** Finds a module in the team list; returns a safe fallback for removed modules. */
export function findModule(
  modules: ModuleMeta[],
  key: string | null | undefined
): ModuleMeta | null {
  if (!key) return null
  const found = modules.find((module) => module.key === key)
  return found ?? { key, name: key, color: '#94a3b8' }
}

export type AiIssue = {
  severity: 'error' | 'warning' | 'info'
  file?: string
  line?: number | null
  message: string
  suggestion?: string
}
