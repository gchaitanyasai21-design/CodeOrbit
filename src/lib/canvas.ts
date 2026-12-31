import type { ModuleKey, SubmissionStatus, Task } from '@/lib/types'
import type { DashboardSubmission } from '@/lib/dashboard'

export type ModuleStatus = 'idle' | 'submitted' | 'approved' | 'rejected'

export const MODULE_STATUS_META: Record<ModuleStatus, { color: string; label: string }> = {
  idle: { color: '#64748b', label: 'Idle' },
  submitted: { color: '#fbbf24', label: 'In review' },
  approved: { color: '#34d399', label: 'Merged' },
  rejected: { color: '#f87171', label: 'Changes requested' }
}

export const REVIEWABLE_STATUSES: SubmissionStatus[] = [
  'pending',
  'ai_checking',
  'ai_passed',
  'ai_flagged'
]

export function isReviewableStatus(status: SubmissionStatus): boolean {
  return REVIEWABLE_STATUSES.includes(status)
}

export const HUB_NODE_ID = 'hub'
export function moduleNodeId(module: ModuleKey): string {
  return `module-${module}`
}

/** Default canvas coordinates (pixels at zoom 1). Saved drag positions override these. */
export const DEFAULT_NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  'module-database': { x: 0, y: 0 },
  'module-uiux': { x: 780, y: 0 },
  'module-api': { x: 0, y: 500 },
  'module-prototype': { x: 780, y: 500 },
  hub: { x: 350, y: 223 }
}

/** Which hub handle each module edge connects to. */
export const MODULE_HUB_HANDLE: Record<ModuleKey, string> = {
  database: 'nw',
  uiux: 'ne',
  api: 'sw',
  prototype: 'se'
}

/** Which side of the module card its source handle sits on. */
export const MODULE_HANDLE_SIDE: Record<ModuleKey, 'left' | 'right'> = {
  database: 'right',
  uiux: 'left',
  api: 'right',
  prototype: 'left'
}

function newestFirst(a: DashboardSubmission, b: DashboardSubmission): number {
  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
}

export function submissionsForModule(
  module: ModuleKey,
  tasks: Task[],
  submissions: DashboardSubmission[]
): DashboardSubmission[] {
  const taskIds = new Set(tasks.filter((task) => task.module === module).map((task) => task.id))
  return submissions.filter((submission) => taskIds.has(submission.task_id)).sort(newestFirst)
}

export function latestSubmissionForModule(
  module: ModuleKey,
  tasks: Task[],
  submissions: DashboardSubmission[]
): DashboardSubmission | null {
  return submissionsForModule(module, tasks, submissions)[0] ?? null
}

/** Status shown on the module node and its edge to the hub. */
export function deriveModuleStatus(
  module: ModuleKey,
  tasks: Task[],
  submissions: DashboardSubmission[]
): ModuleStatus {
  const moduleTasks = tasks.filter((task) => task.module === module)
  const latest = latestSubmissionForModule(module, tasks, submissions)

  if (latest) {
    if (latest.status === 'rejected') return 'rejected'
    if (latest.status === 'merged' || latest.status === 'approved') return 'approved'
    return 'submitted'
  }

  if (moduleTasks.some((task) => task.status === 'approved')) return 'approved'
  if (moduleTasks.some((task) => task.status === 'changes_requested')) return 'rejected'
  if (moduleTasks.some((task) => task.status === 'submitted')) return 'submitted'
  return 'idle'
}

/** Latest submission across all modules that still needs a lead decision. */
export function latestPendingReview(
  tasks: Task[],
  submissions: DashboardSubmission[]
): DashboardSubmission | null {
  const taskById = new Map(tasks.map((task) => [task.id, task]))
  return (
    [...submissions]
      .sort(newestFirst)
      .find(
        (submission) =>
          isReviewableStatus(submission.status) && taskById.has(submission.task_id)
      ) ?? null
  )
}

export const TASK_STATUS_META: Record<
  Task['status'],
  { label: string; color: string; bg: string; border: string }
> = {
  todo: { label: 'To do', color: '#94a3b8', bg: 'rgba(148,163,184,0.10)', border: 'rgba(148,163,184,0.25)' },
  in_progress: { label: 'In progress', color: '#fbbf24', bg: 'rgba(251,191,36,0.10)', border: 'rgba(251,191,36,0.28)' },
  submitted: { label: 'In review', color: '#fbbf24', bg: 'rgba(251,191,36,0.10)', border: 'rgba(251,191,36,0.28)' },
  approved: { label: 'Merged', color: '#34d399', bg: 'rgba(52,211,153,0.10)', border: 'rgba(52,211,153,0.28)' },
  changes_requested: { label: 'Changes requested', color: '#f87171', bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.28)' }
}

export const SUBMISSION_STATUS_META: Record<
  SubmissionStatus,
  { label: string; color: string }
> = {
  pending: { label: 'Awaiting AI integration', color: '#fbbf24' },
  ai_checking: { label: 'AI integrating', color: '#fbbf24' },
  ai_passed: { label: 'AI integrated · awaiting lead', color: '#fbbf24' },
  ai_flagged: { label: 'Needs human decision', color: '#fbbf24' },
  approved: { label: 'Approved', color: '#34d399' },
  merged: { label: 'Merged', color: '#34d399' },
  rejected: { label: 'Changes requested', color: '#f87171' }
}

export const TASK_STATUSES: Task['status'][] = [
  'todo',
  'in_progress',
  'submitted',
  'approved',
  'changes_requested'
]

export function isTaskStatus(value: unknown): value is Task['status'] {
  return typeof value === 'string' && (TASK_STATUSES as string[]).includes(value)
}
