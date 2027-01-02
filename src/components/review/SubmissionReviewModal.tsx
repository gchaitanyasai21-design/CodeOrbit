'use client'

import { useEffect, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { RelativeTime } from '@/components/RelativeTime'
import { MemberAvatar } from '@/components/dashboard/MemberAvatar'
import { ModuleGlyph } from '@/components/dashboard/ModuleGlyph'
import { SUBMISSION_STATUS_META } from '@/lib/canvas'
import type { DashboardData, SubmissionDetail } from '@/lib/dashboard'
import { findModule, isModuleKey, type ModuleKey } from '@/lib/types'
import { parseSubmissionFiles } from '@/lib/review'
import { IntegrationCard } from './IntegrationCard'
import { DiffViewer } from './DiffViewer'

export type DecisionOutcome = {
  submissionId: string
  module: ModuleKey | null
  taskTitle: string | null
  decision: 'approved' | 'rejected'
  note: string | null
  prNumber: number | null
}

type SubmissionReviewModalProps = {
  submissionId: string
  syncTick: number
  data: DashboardData
  onClose: () => void
  onRefresh: () => void
  onDecision: (outcome: DecisionOutcome) => void
}

type BusyState = 'approved' | 'rejected' | 'ai' | null

export function SubmissionReviewModal({
  submissionId,
  syncTick,
  data,
  onClose,
  onRefresh,
  onDecision
}: SubmissionReviewModalProps) {
  const [detail, setDetail] = useState<SubmissionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionHint, setActionHint] = useState<string | null>(null)
  const [busy, setBusy] = useState<BusyState>(null)
  const [note, setNote] = useState('')
  const [refreshingChecks, setRefreshingChecks] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const response = await fetch(
          `/api/submissions/${encodeURIComponent(submissionId)}`,
          { cache: 'no-store' }
        )
        const payload = (await response.json().catch(() => ({}))) as Partial<SubmissionDetail> & {
          error?: string
        }
        if (cancelled) return
        if (!response.ok || !payload.submission) {
          setLoadError(
            typeof payload.error === 'string'
              ? payload.error
              : 'Could not load the submission.'
          )
          return
        }
        setDetail(payload as SubmissionDetail)
        setLoadError(null)
      } catch {
        if (!cancelled) setLoadError('Network error. Could not load the submission.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [submissionId, syncTick])

  const submission = detail?.submission ?? null
  const moduleKey: ModuleKey | null =
    detail?.task && isModuleKey(detail.task.module) ? detail.task.module : null
  const moduleMeta = moduleKey ? findModule(data.modules, moduleKey) : null
  const statusMeta = submission ? SUBMISSION_STATUS_META[submission.status] : null
  const aiRunning = busy === 'ai' || submission?.status === 'ai_checking'
  const files = submission ? parseSubmissionFiles(submission.files) : []

  async function handleRunAi() {
    if (!submission || busy !== null) return
    setBusy('ai')
    setActionError(null)
    setActionHint(null)
    try {
      const response = await fetch('/api/ai/integrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submission_id: submission.id })
      })
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string
        hint?: string
      }
      if (!response.ok) {
        setActionError(
          typeof payload.error === 'string' ? payload.error : 'AI integration failed.'
        )
        if (typeof payload.hint === 'string') setActionHint(payload.hint)
      }
    } catch {
      setActionError('Network error. The AI integration did not run.')
    } finally {
      setBusy(null)
      onRefresh()
    }
  }

  async function handleRefreshChecks() {
    if (!detail?.integration || refreshingChecks) return
    setRefreshingChecks(true)
    setActionError(null)
    setActionHint(null)
    try {
      const response = await fetch(
        `/api/integrations/${encodeURIComponent(detail.integration.id)}/checks`,
        { method: 'POST' }
      )
      const payload = (await response.json().catch(() => ({}))) as {
        run?: SubmissionDetail['integration']
        submission?: { status?: SubmissionDetail['submission']['status'] }
        error?: string
        hint?: string
      }
      if (!response.ok || !payload.run) {
        setActionError(
          typeof payload.error === 'string' ? payload.error : 'Could not refresh the checks.'
        )
        if (typeof payload.hint === 'string') setActionHint(payload.hint)
        return
      }
      const nextRun = payload.run
      const nextStatus = payload.submission?.status
      setDetail((previous) =>
        previous
          ? {
              ...previous,
              integration: nextRun,
              submission: nextStatus
                ? { ...previous.submission, status: nextStatus }
                : previous.submission
            }
          : previous
      )
      onRefresh()
    } catch {
      setActionError('Network error. Could not refresh the checks.')
    } finally {
      setRefreshingChecks(false)
    }
  }

  async function decide(decision: 'approved' | 'rejected') {
    if (!detail || !submission || busy !== null) return
    setBusy(decision)
    setActionError(null)
    setActionHint(null)

    const endpoint = decision === 'approved' ? 'approve' : 'reject'
    try {
      const response = await fetch(
        `/api/submissions/${encodeURIComponent(submission.id)}/${endpoint}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ note })
        }
      )
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string
        hint?: string
      }
      if (!response.ok) {
        setActionError(
          typeof payload.error === 'string'
            ? payload.error
            : decision === 'approved'
              ? 'Could not merge the pull request.'
              : 'Could not request changes.'
        )
        if (typeof payload.hint === 'string') setActionHint(payload.hint)
        onRefresh()
        return
      }

      onDecision({
        submissionId: submission.id,
        module: moduleKey,
        taskTitle: detail.task?.title ?? null,
        decision,
        note: note.trim() || null,
        prNumber: submission.pr_number
      })
      onRefresh()
      onClose()
    } catch {
      setActionError('Network error. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  const hasError = Boolean(actionError || actionHint)

  return (
    <Modal
      open
      onClose={onClose}
      locked={busy === 'approved' || busy === 'rejected'}
      title={detail?.task?.title ?? 'Submission review'}
      subtitle={
        moduleMeta
          ? `${moduleMeta.name} module · PR #${submission?.pr_number ?? '—'}`
          : 'Submission review'
      }
      icon={
        <span
          className="flex h-8 w-8 items-center justify-center rounded-xl border"
          style={
            moduleMeta
              ? {
                  borderColor: `${moduleMeta.color}40`,
                  backgroundColor: `${moduleMeta.color}14`,
                  color: moduleMeta.color
                }
              : { borderColor: 'rgba(139,92,246,0.3)', backgroundColor: 'rgba(139,92,246,0.1)', color: '#c4b5fd' }
          }
        >
          {moduleKey ? (
            <ModuleGlyph module={moduleKey} className="h-4 w-4" />
          ) : (
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
              <path
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2Z"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>
      }
      widthClass="max-w-5xl"
    >
      {loading && !detail ? (
        <div className="flex items-center justify-center gap-3 px-6 py-20 text-sm text-slate-400">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-accent-bright" />
          Loading submission…
        </div>
      ) : loadError && !detail ? (
        <div className="px-6 py-12 text-center">
          <p role="alert" className="mx-auto inline-block rounded-xl border border-status-red/25 bg-status-red/10 px-4 py-3 text-sm text-status-red">
            {loadError}
          </p>
        </div>
      ) : detail && submission && statusMeta ? (
        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              {moduleMeta && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    borderColor: `${moduleMeta.color}40`,
                    backgroundColor: `${moduleMeta.color}14`,
                    color: moduleMeta.color
                  }}
                >
                  {moduleKey && <ModuleGlyph module={moduleKey} className="h-3 w-3" />}
                  {moduleMeta.name}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <MemberAvatar
                  username={detail.author?.username ?? null}
                  avatarUrl={detail.author?.avatar_url ?? null}
                  size="xs"
                />
                @{detail.author?.username ?? 'member'}
              </span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium"
                style={{
                  borderColor: `${statusMeta.color}40`,
                  backgroundColor: `${statusMeta.color}14`,
                  color: statusMeta.color
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: statusMeta.color }}
                />
                {statusMeta.label}
              </span>
              <span className="text-[11px] text-slate-500">
                <RelativeTime iso={submission.created_at} />
              </span>
            </div>

            {submission.status === 'rejected' && (
              <div className="mb-3 rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-xs text-status-red">
                Changes were requested on this submission. The author can update the code in the
                workspace and submit again.
              </div>
            )}
            {submission.status === 'merged' && (
              <div className="mb-3 rounded-xl border border-status-green/25 bg-status-green/10 px-3.5 py-2.5 text-xs text-status-green">
                Merged into main. The pull request is closed.
              </div>
            )}

            <DiffViewer diff={submission.diff} files={files} />
          </div>

          <div className="min-w-0 space-y-4">
            <IntegrationCard
              run={detail.integration}
              submissionFiles={files}
              aiConfigured={detail.aiConfigured}
              canRun={detail.canRunAi}
              running={aiRunning}
              onRun={handleRunAi}
              onRefreshChecks={handleRefreshChecks}
              refreshingChecks={refreshingChecks}
            />

            {detail.canReview ? (
              <section className="card p-4">
                <h3 className="text-sm font-semibold text-white">Lead decision</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Approve merges the AI-adapted integration pull request into main. Request changes
                  sends it back to the author.
                </p>
                <label className="mt-3 block">
                  <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Review note (optional)
                  </span>
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={3}
                    maxLength={1000}
                    disabled={busy !== null}
                    placeholder="What should the author know?"
                    className="w-full resize-none rounded-xl border border-white/10 bg-ink-950 px-3 py-2.5 text-xs text-slate-200 outline-none placeholder:text-slate-600 focus:border-accent/60 disabled:opacity-60"
                  />
                </label>

                {hasError && (
                  <div
                    role="alert"
                    className="mt-3 rounded-xl border border-status-red/25 bg-status-red/10 px-3 py-2 text-xs text-status-red"
                  >
                    <p>{actionError}</p>
                    {actionHint && <p className="mt-0.5 text-[11px] opacity-80">{actionHint}</p>}
                  </div>
                )}

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => decide('rejected')}
                    disabled={busy !== null}
                    className="btn-danger !px-3 !py-2.5 text-xs"
                  >
                    {busy === 'rejected' ? 'Requesting…' : 'Request changes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => decide('approved')}
                    disabled={busy !== null}
                    className="btn-merge !px-3 !py-2.5 text-xs"
                  >
                    {busy === 'approved' ? (
                      <>
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink-950/30 border-t-ink-950" />
                        Merging…
                      </>
                    ) : (
                      'Approve & merge'
                    )}
                  </button>
                </div>
              </section>
            ) : (
              <section className="card p-4">
                <p className="text-xs leading-relaxed text-slate-400">
                  {submission.status === 'merged'
                    ? 'This pull request is merged and closed.'
                    : submission.status === 'rejected'
                      ? 'Changes were requested. Resubmit from the workspace after you fix the issues.'
                      : submission.status === 'ai_checking'
                        ? 'The AI integration is running. The lead can approve or request changes now.'
                        : 'Only the team lead can approve or request changes.'}
                </p>
                {hasError && (
                  <div
                    role="alert"
                    className="mt-3 rounded-xl border border-status-red/25 bg-status-red/10 px-3 py-2 text-xs text-status-red"
                  >
                    <p>{actionError}</p>
                    {actionHint && <p className="mt-0.5 text-[11px] opacity-80">{actionHint}</p>}
                  </div>
                )}
              </section>
            )}

            <section className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Submission details
              </p>
              <dl className="mt-2.5 space-y-2 text-xs text-slate-400">
                <div className="flex justify-between gap-3">
                  <dt>Author</dt>
                  <dd className="text-slate-200">@{detail.author?.username ?? 'member'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Branch</dt>
                  <dd className="font-mono text-slate-200">{submission.branch_name ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Commit</dt>
                  <dd
                    className="max-w-[65%] truncate font-mono text-slate-300"
                    title={submission.commit_message ?? undefined}
                  >
                    {submission.commit_message ?? '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Files</dt>
                  <dd className="max-w-[65%] truncate font-mono text-slate-300">
                    {files.map((file) => file.path).join(', ') || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Submitted</dt>
                  <dd className="text-slate-300">
                    <RelativeTime iso={submission.created_at} />
                  </dd>
                </div>
                {submission.pr_url && (
                  <div className="flex justify-between gap-3">
                    <dt>Pull request</dt>
                    <dd>
                      <a
                        href={submission.pr_url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-accent-soft underline decoration-accent/40 underline-offset-2 transition hover:text-white"
                      >
                        PR #{submission.pr_number} ↗
                      </a>
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
