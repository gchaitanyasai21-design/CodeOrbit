'use client'

import { useEffect, useMemo, useState } from 'react'
import type { IntegrationRun } from '@/lib/types'
import type { SubmissionFile } from '@/lib/dashboard'
import { parseIssues, SEVERITY_META } from '@/lib/review'
import {
  CHECK_STATUS_META,
  parseChecks,
  parseIntegrationFiles,
  RUN_STATUS_META
} from '@/lib/integration'

type IntegrationCardProps = {
  run: IntegrationRun | null
  submissionFiles: SubmissionFile[]
  aiConfigured: boolean
  canRun: boolean
  running: boolean
  onRun: () => void
  onRefreshChecks: () => void
  refreshingChecks: boolean
}

type Tab = 'adapted' | 'original'

function CodePanel({ content }: { content: string }) {
  const lines = content.split('\n')
  return (
    <div className="max-h-[42vh] overflow-auto font-mono text-[11px] leading-[1.65]">
      <div className="min-w-max py-2">
        {lines.map((line, index) => (
          <div key={index} className="flex">
            <span className="w-10 shrink-0 select-none pr-3 text-right text-slate-600">
              {index + 1}
            </span>
            <span className="whitespace-pre pr-4 text-slate-200">{line || '\u00A0'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function IntegrationCard({
  run,
  submissionFiles,
  aiConfigured,
  canRun,
  running,
  onRun,
  onRefreshChecks,
  refreshingChecks
}: IntegrationCardProps) {
  const files = useMemo(() => {
    const fromRun = run ? parseIntegrationFiles(run.files) : []
    if (fromRun.length > 0) return fromRun
    return submissionFiles.map((file) => ({
      path: file.path,
      original: file.content,
      adapted: file.content,
      changed: false,
      note: null
    }))
  }, [run, submissionFiles])

  const checks = run ? parseChecks(run.checks) : []
  const issues = run ? parseIssues(run.issues) : []
  const runMeta = run ? RUN_STATUS_META[run.status] : null
  const checkMeta = run ? CHECK_STATUS_META[run.check_status] : null

  const [tab, setTab] = useState<Tab>('adapted')
  const [selectedPath, setSelectedPath] = useState<string | null>(null)

  useEffect(() => {
    setSelectedPath((current) =>
      current && files.some((file) => file.path === current) ? current : files[0]?.path ?? null
    )
  }, [files])

  useEffect(() => {
    if (run?.status === 'needs_human_decision') setTab('original')
  }, [run?.id, run?.status])

  const activeFile =
    files.find((file) => file.path === selectedPath) ?? files[0] ?? null
  const changedCount = files.filter((file) => file.changed).length
  const canRefreshChecks =
    Boolean(run?.pr_number) && run?.status !== 'approved' && run?.status !== 'rejected'

  return (
    <section className="card overflow-hidden">
      <header className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 text-accent-soft">
            <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
              <path
                d="M8 6h8M8 12h8M8 18h5M5 6h.01M5 12h.01M5 18h.01"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <div>
            <h3 className="text-sm font-semibold text-white">AI integration agent</h3>
            <p className="text-[11px] text-slate-500">
              Adapts the code to main, opens a branch and waits for checks
            </p>
          </div>
        </div>
        {run && canRun && aiConfigured && !running && run.status !== 'approved' && run.status !== 'rejected' && (
          <button
            type="button"
            onClick={onRun}
            className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
          >
            Re-run
          </button>
        )}
      </header>

      <div className="space-y-3 p-4">
        {running ? (
          <div className="flex items-start gap-3 rounded-xl border border-status-yellow/25 bg-status-yellow/10 px-3.5 py-3 text-status-yellow">
            <span className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-status-yellow/30 border-t-status-yellow" />
            <div>
              <p className="text-xs font-semibold">AI integration is running…</p>
              <p className="mt-0.5 text-[11px] leading-relaxed opacity-80">
                The agent reads main, adapts the code, pushes the integration branch and waits for
                GitHub Actions. This can take up to a minute.
              </p>
            </div>
          </div>
        ) : !run ? (
          <div>
            <p className="text-xs leading-relaxed text-slate-400">
              {aiConfigured
                ? 'No AI integration has run for this submission yet.'
                : 'AI integration is off on the server. Add GROQ_API_KEY or GEMINI_API_KEY to turn it on.'}
            </p>
            {canRun && aiConfigured && (
              <button type="button" onClick={onRun} className="btn-ghost mt-3 !px-3 !py-2 text-xs">
                Run AI integration
              </button>
            )}
          </div>
        ) : (
          <>
            {runMeta && (
              <div
                className="rounded-xl border px-3.5 py-3"
                style={{
                  borderColor: `${runMeta.color}44`,
                  backgroundColor: `${runMeta.color}14`
                }}
              >
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-semibold"
                  style={{ color: runMeta.color }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: runMeta.color }}
                  />
                  {runMeta.label}
                </span>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                  {run.summary || 'No summary was returned.'}
                </p>
              </div>
            )}

            {run.decision_reason && (
              <div className="rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-xs leading-relaxed text-status-red">
                {run.decision_reason}
              </div>
            )}

            {run.pr_url && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px]">
                <span className="font-mono text-slate-400">{run.branch_name ?? 'integration branch'}</span>
                <a
                  href={run.pr_url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-accent-soft underline decoration-accent/40 underline-offset-2 transition hover:text-white"
                >
                  Integration PR #{run.pr_number} ↗
                </a>
              </div>
            )}

            {checkMeta && (
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
                    style={{ color: checkMeta.color }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: checkMeta.color }}
                    />
                    GitHub Actions: {checkMeta.label}
                  </span>
                  {canRefreshChecks && (
                    <button
                      type="button"
                      onClick={onRefreshChecks}
                      disabled={refreshingChecks}
                      className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white disabled:opacity-60"
                    >
                      {refreshingChecks ? 'Checking…' : 'Refresh checks'}
                    </button>
                  )}
                </div>

                {checks.length > 0 ? (
                  <ul className="mt-2 space-y-1.5">
                    {checks.map((check, index) => {
                      const done = check.status === 'completed'
                      const failed =
                        done &&
                        ['failure', 'timed_out', 'cancelled', 'action_required', 'startup_failure'].includes(
                          (check.conclusion ?? '').toLowerCase()
                        )
                      const color = !done ? '#fbbf24' : failed ? '#f87171' : '#34d399'
                      const label = done ? (check.conclusion ?? 'completed') : check.status
                      return (
                        <li key={index} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="flex min-w-0 items-center gap-1.5 text-slate-300">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            <span className="truncate">{check.name}</span>
                          </span>
                          {check.url ? (
                            <a
                              href={check.url}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 font-mono text-slate-400 underline decoration-white/20 underline-offset-2 transition hover:text-white"
                            >
                              {label} ↗
                            </a>
                          ) : (
                            <span className="shrink-0 font-mono" style={{ color }}>
                              {label}
                            </span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                    No GitHub Actions check run was found. Add the CodeOrbit workflow file to
                    <span className="font-mono text-slate-400"> .github/workflows/ </span>
                    in your repo, then refresh.
                  </p>
                )}
              </div>
            )}

            {issues.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Analysis
                </p>
                <ul className="mt-2 space-y-2">
                  {issues.map((issue, index) => {
                    const severity = SEVERITY_META[issue.severity]
                    return (
                      <li
                        key={index}
                        className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                            style={{
                              color: severity.color,
                              borderColor: `${severity.color}55`,
                              backgroundColor: `${severity.color}14`
                            }}
                          >
                            {severity.label}
                          </span>
                          {(issue.file || issue.line) && (
                            <span className="font-mono text-[11px] text-slate-400">
                              {issue.file ?? 'submission'}
                              {issue.line ? `:${issue.line}` : ''}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                          {issue.message}
                        </p>
                        {issue.suggestion && (
                          <p className="mt-1.5 rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-400">
                            <span className="font-medium text-slate-300">Suggestion: </span>
                            {issue.suggestion}
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {activeFile && (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Code · {changedCount} of {files.length}{' '}
                    {files.length === 1 ? 'file' : 'files'} changed
                  </p>
                  <div className="flex items-center rounded-lg border border-white/10 bg-white/[0.03] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTab('adapted')}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        tab === 'adapted'
                          ? 'bg-accent/25 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      AI-Adapted
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('original')}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        tab === 'original'
                          ? 'bg-accent/25 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Original
                    </button>
                  </div>
                </div>

                {files.length > 1 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {files.map((file) => (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => setSelectedPath(file.path)}
                        className={`rounded-lg border px-2 py-1 font-mono text-[10px] transition ${
                          file.path === activeFile.path
                            ? 'border-accent/50 bg-accent/15 text-white'
                            : 'border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {file.path}
                        {file.changed ? ' •' : ''}
                      </button>
                    ))}
                  </div>
                )}

                <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-ink-950/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-ink-900/60 px-3 py-2">
                    <span className="truncate font-mono text-[11px] text-slate-400">
                      {activeFile.path}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                        activeFile.changed
                          ? 'border-accent/40 bg-accent/10 text-accent-soft'
                          : 'border-white/10 bg-white/[0.02] text-slate-500'
                      }`}
                    >
                      {tab === 'adapted' ? 'AI-Adapted' : 'Original'}
                      {activeFile.changed ? ' · changed' : ' · unchanged'}
                    </span>
                  </div>
                  <CodePanel content={tab === 'adapted' ? activeFile.adapted : activeFile.original} />
                </div>

                {activeFile.note && (
                  <p className="mt-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-400">
                    <span className="font-medium text-slate-300">Agent note: </span>
                    {activeFile.note}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
