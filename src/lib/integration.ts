import type { IntegrationRun } from '@/lib/types'

export type IntegrationFileRecord = {
  path: string
  original: string
  adapted: string
  changed: boolean
  note: string | null
}

export type CheckRecord = {
  name: string
  status: string
  conclusion: string | null
  url: string | null
}

export type CheckStatus = 'pending' | 'running' | 'passed' | 'failed' | 'not_configured'

export const CHECK_STATUS_META: Record<
  CheckStatus,
  { label: string; color: string }
> = {
  pending: { label: 'Checks pending', color: '#fbbf24' },
  running: { label: 'Checks running', color: '#fbbf24' },
  passed: { label: 'Checks passed', color: '#34d399' },
  failed: { label: 'Checks failed', color: '#f87171' },
  not_configured: { label: 'No checks found', color: '#94a3b8' }
}

export const RUN_STATUS_META: Record<
  IntegrationRun['status'],
  { label: string; color: string }
> = {
  running: { label: 'Integrating…', color: '#fbbf24' },
  completed: { label: 'Ready for lead review', color: '#34d399' },
  needs_human_decision: { label: 'Needs human decision', color: '#f87171' },
  failed: { label: 'Integration failed', color: '#f87171' },
  approved: { label: 'Approved & merged', color: '#34d399' },
  rejected: { label: 'Rejected', color: '#f87171' }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** Reads the jsonb `files` column of an integration run. */
export function parseIntegrationFiles(value: unknown): IntegrationFileRecord[] {
  if (!Array.isArray(value)) return []
  const files: IntegrationFileRecord[] = []
  for (const item of value) {
    const record = asRecord(item)
    if (!record) continue
    if (typeof record.path !== 'string') continue
    const original = typeof record.original === 'string' ? record.original : ''
    const adapted = typeof record.adapted === 'string' ? record.adapted : original
    files.push({
      path: record.path,
      original,
      adapted,
      changed: record.changed === true || original !== adapted,
      note: typeof record.note === 'string' && record.note.trim().length > 0 ? record.note.trim() : null
    })
  }
  return files
}

/** Reads the jsonb `checks` column of an integration run. */
export function parseChecks(value: unknown): CheckRecord[] {
  if (!Array.isArray(value)) return []
  const checks: CheckRecord[] = []
  for (const item of value) {
    const record = asRecord(item)
    if (!record) continue
    const name = typeof record.name === 'string' ? record.name.trim() : ''
    if (!name) continue
    checks.push({
      name,
      status: typeof record.status === 'string' ? record.status : 'queued',
      conclusion: typeof record.conclusion === 'string' ? record.conclusion : null,
      url: typeof record.url === 'string' && record.url.length > 0 ? record.url : null
    })
  }
  return checks
}

/** Turns raw GitHub check runs into one overall validation status. */
export function evaluateChecks(checks: CheckRecord[]): CheckStatus {
  if (checks.length === 0) return 'not_configured'

  let anyIncomplete = false
  let anyFailed = false

  for (const check of checks) {
    if (check.status !== 'completed') {
      anyIncomplete = true
      continue
    }
    const conclusion = (check.conclusion ?? '').toLowerCase()
    if (
      conclusion === 'failure' ||
      conclusion === 'timed_out' ||
      conclusion === 'cancelled' ||
      conclusion === 'action_required' ||
      conclusion === 'startup_failure'
    ) {
      anyFailed = true
    }
  }

  if (anyFailed) return 'failed'
  if (anyIncomplete) return 'running'
  return 'passed'
}
