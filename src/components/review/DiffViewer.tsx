'use client'

import { useMemo } from 'react'
import type { SubmissionFile } from '@/lib/dashboard'
import { buildFallbackDiff, parseDiff, type DiffLineKind } from '@/lib/review'

const LINE_STYLES: Record<DiffLineKind, string> = {
  add: 'bg-status-green/[0.09] text-emerald-200',
  remove: 'bg-status-red/[0.09] text-rose-200',
  hunk: 'bg-accent/[0.10] text-accent-soft',
  meta: 'text-slate-500',
  context: 'text-slate-300'
}

export function DiffViewer({
  diff,
  files
}: {
  diff: string | null
  files: SubmissionFile[]
}) {
  const source = diff && diff.trim().length > 0 ? diff : buildFallbackDiff(files)
  const lines = useMemo(() => (source ? parseDiff(source) : []), [source])

  const additions = lines.filter((line) => line.kind === 'add').length
  const deletions = lines.filter((line) => line.kind === 'remove').length

  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-950/70">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-ink-900/60 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-400" aria-hidden="true">
            <path
              d="m8 6-6 6 6 6M16 6l6 6-6 6"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Changes
          </h3>
          <span className="text-[11px] text-slate-500">
            {files.length} {files.length === 1 ? 'file' : 'files'}
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="text-status-green">+{additions}</span>
          <span className="text-status-red">-{deletions}</span>
        </div>
      </header>

      {lines.length === 0 ? (
        <div className="px-4 py-10 text-center text-xs text-slate-500">
          No diff is available for this submission.
        </div>
      ) : (
        <div className="max-h-[52vh] overflow-auto font-mono text-[11px] leading-[1.65]">
          <div className="min-w-max py-2">
            {lines.map((line, index) => (
              <div
                key={index}
                className={`whitespace-pre px-4 ${LINE_STYLES[line.kind]}`}
              >
                {line.text.length > 0 ? line.text : '\u00A0'}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
