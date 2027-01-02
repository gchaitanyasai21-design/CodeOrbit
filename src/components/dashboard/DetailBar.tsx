'use client'

import { findModule, type ModuleKey } from '@/lib/types'
import {
  SUBMISSION_STATUS_META,
  isReviewableStatus,
  latestSubmissionForModule
} from '@/lib/canvas'
import type { DashboardData } from '@/lib/dashboard'
import { ModuleGlyph } from './ModuleGlyph'

type DetailBarProps = {
  data: DashboardData
  selectedModule: ModuleKey | null
  isLead: boolean
  onOpenWorkspace: (module: ModuleKey) => void
  onReview: (submissionId: string) => void
}

const LEGEND: { label: string; color: string }[] = [
  { label: 'Idle', color: '#64748b' },
  { label: 'In review', color: '#fbbf24' },
  { label: 'Merged', color: '#34d399' },
  { label: 'Changes requested', color: '#f87171' }
]

export function DetailBar({
  data,
  selectedModule,
  isLead,
  onOpenWorkspace,
  onReview
}: DetailBarProps) {
  const { tasks, submissions, members, currentUser } = data
  const meta = selectedModule ? findModule(data.modules, selectedModule) : null

  if (!selectedModule || !meta) {
    return (
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-white/[0.06] bg-ink-900/70 px-4 py-3 backdrop-blur-xl">
        <p className="text-xs text-slate-400">
          Click a module node to see details. Drag nodes to arrange your canvas.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {LEGEND.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
              <span
                className="h-1.5 w-6 rounded-full"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>
    )
  }

  const member = members.find((item) => item.module === selectedModule) ?? null
  const moduleTasks = tasks.filter((task) => task.module === selectedModule)
  const latest = latestSubmissionForModule(selectedModule, tasks, submissions)
  const latestStatus = latest ? SUBMISSION_STATUS_META[latest.status] : null
  const isOwner = member?.user_id === currentUser.id
  const canReview = isLead && latest !== null && isReviewableStatus(latest.status)
  const canView = latest !== null && (canReview || latest.author_id === currentUser.id)
  const canOpen = isOwner || isLead
  const merged = moduleTasks.filter((task) => task.status === 'approved').length

  return (
    <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-t border-white/[0.06] bg-ink-900/80 px-4 py-3 backdrop-blur-xl">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="flex items-center gap-2">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{
              borderColor: `${meta.color}40`,
              backgroundColor: `${meta.color}14`,
              color: meta.color
            }}
          >
            <ModuleGlyph module={selectedModule} className="h-3.5 w-3.5" />
          </span>
          <span className="text-sm font-semibold text-white">{meta.name}</span>
        </span>

        <span className="text-xs text-slate-400">
          {member ? `@${member.username ?? 'member'}` : 'No owner'}
        </span>

        <span className="text-xs text-slate-400">
          {moduleTasks.length} {moduleTasks.length === 1 ? 'task' : 'tasks'} · {merged} merged
        </span>

        {latest && latestStatus && (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium"
            style={{
              borderColor: `${latestStatus.color}40`,
              backgroundColor: `${latestStatus.color}14`,
              color: latestStatus.color
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: latestStatus.color }}
            />
            {latestStatus.label}
          </span>
        )}

        {latest?.pr_url && (
          <a
            href={latest.pr_url}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[11px] text-slate-400 underline decoration-white/20 underline-offset-2 transition hover:text-white"
          >
            PR #{latest.pr_number}
          </a>
        )}
      </div>

      <div className="flex items-center gap-2">
        {canView && latest && (
          <button
            type="button"
            onClick={() => onReview(latest.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              canReview
                ? 'border-status-yellow/40 bg-status-yellow/10 text-status-yellow hover:bg-status-yellow/20'
                : 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/25 hover:text-white'
            }`}
          >
            {canReview ? 'Review submission' : 'View submission'}
          </button>
        )}
        {canOpen && (
          <button
            type="button"
            onClick={() => onOpenWorkspace(selectedModule)}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-ink-950 transition hover:brightness-110"
            style={{ backgroundColor: meta.color }}
          >
            {isOwner ? 'Open workspace' : 'Manage tasks'}
          </button>
        )}
        {!canOpen && !canView && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-400">
            {!member
              ? isLead
                ? 'Assign this module in Team'
                : 'Awaiting module assignment'
              : 'Owned by a teammate'}
          </span>
        )}
      </div>
    </div>
  )
}
