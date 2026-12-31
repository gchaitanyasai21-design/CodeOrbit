import type { AiIssue } from '@/lib/types'
import type { SubmissionFile } from '@/lib/dashboard'

export type Verdict = 'pass' | 'warning' | 'fail'

export const SEVERITY_META: Record<AiIssue['severity'], { label: string; color: string }> = {
  error: { label: 'Error', color: '#f87171' },
  warning: { label: 'Warning', color: '#fbbf24' },
  info: { label: 'Info', color: '#a78bfa' }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** Reads AI issues stored in the jsonb `issues` column. */
export function parseIssues(value: unknown): AiIssue[] {
  if (!Array.isArray(value)) return []
  const issues: AiIssue[] = []

  for (const item of value) {
    const record = asRecord(item)
    if (!record) continue
    const message = typeof record.message === 'string' ? record.message.trim() : ''
    if (!message) continue

    const severityRaw = typeof record.severity === 'string' ? record.severity.toLowerCase() : ''
    const severity: AiIssue['severity'] =
      severityRaw === 'error' || severityRaw === 'warning' || severityRaw === 'info'
        ? severityRaw
        : 'warning'

    issues.push({
      severity,
      ...(typeof record.file === 'string' && record.file.trim().length > 0
        ? { file: record.file.trim() }
        : {}),
      line:
        typeof record.line === 'number' && Number.isFinite(record.line)
          ? Math.max(1, Math.trunc(record.line))
          : null,
      message,
      ...(typeof record.suggestion === 'string' && record.suggestion.trim().length > 0
        ? { suggestion: record.suggestion.trim() }
        : {})
    })
  }

  return issues
}

/** Reads stored submission files from the jsonb `files` column. */
export function parseSubmissionFiles(value: unknown): SubmissionFile[] {
  if (!Array.isArray(value)) return []
  const files: SubmissionFile[] = []
  for (const item of value) {
    const record = asRecord(item)
    if (!record) continue
    if (typeof record.path === 'string' && typeof record.content === 'string') {
      files.push({ path: record.path, content: record.content })
    }
  }
  return files
}

/** Builds a unified-style diff showing every file as newly added. */
export function buildFallbackDiff(files: SubmissionFile[]): string | null {
  if (files.length === 0) return null
  return files
    .map((file) => {
      const lines = file.content.split('\n')
      return [
        `diff --git a/${file.path} b/${file.path}`,
        '--- /dev/null',
        `+++ b/${file.path}`,
        `@@ -0,0 +1,${lines.length} @@`,
        ...lines.map((line) => `+${line}`)
      ].join('\n')
    })
    .join('\n')
}

export type DiffLineKind = 'add' | 'remove' | 'context' | 'hunk' | 'meta'

export type DiffLine = { kind: DiffLineKind; text: string }

/** Splits unified diff text into renderable lines. */
export function parseDiff(diff: string): DiffLine[] {
  return diff.split('\n').map((line) => {
    if (
      line.startsWith('diff --git') ||
      line.startsWith('index ') ||
      line.startsWith('new file') ||
      line.startsWith('deleted file') ||
      line.startsWith('--- ') ||
      line.startsWith('+++ ')
    ) {
      return { kind: 'meta', text: line }
    }
    if (line.startsWith('@@')) return { kind: 'hunk', text: line }
    if (line.startsWith('+')) return { kind: 'add', text: line }
    if (line.startsWith('-')) return { kind: 'remove', text: line }
    return { kind: 'context', text: line }
  })
}
