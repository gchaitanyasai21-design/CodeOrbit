'use client'

import { memo } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { MODULES } from '@/lib/types'
import {
  MODULE_HANDLE_SIDE,
  MODULE_STATUS_META
} from '@/lib/canvas'
import { PRESENCE_STYLES } from '@/lib/realtime'
import { MemberAvatar } from '../MemberAvatar'
import { ModuleGlyph } from '../ModuleGlyph'
import type { ModuleFlowNode } from '../types'

function ModuleNodeComponent({ data }: NodeProps<ModuleFlowNode>) {
  const meta = MODULES[data.module]
  const statusMeta = MODULE_STATUS_META[data.status]
  const presenceStyle = PRESENCE_STYLES[data.presence?.status ?? 'offline']
  const isWorking = data.presence?.status === 'working'
  const aiChecking = data.busy || data.latestSubmission?.status === 'ai_checking'

  const currentTask =
    data.tasks.find((task) => task.status === 'in_progress') ??
    data.tasks.find((task) => task.status === 'changes_requested') ??
    data.tasks.find((task) => task.status === 'todo') ??
    data.tasks.find((task) => task.status === 'submitted') ??
    null
  const total = data.tasks.length
  const done = data.tasks.filter((task) => task.status === 'approved').length
  const progress = total > 0 ? Math.round((done / total) * 100) : 0

  return (
    <div
      className={`relative w-[300px] rounded-2xl ${data.flash ? 'animate-flash-green' : ''}`}
      aria-label={`${meta.label} module`}
    >
      <Handle
        id="out"
        type="source"
        position={MODULE_HANDLE_SIDE[data.module] === 'right' ? Position.Right : Position.Left}
      />

      {isWorking && (
        <div
          aria-hidden="true"
          className="animate-pulse-soft pointer-events-none absolute -inset-[3px] rounded-[20px] border-2"
          style={{ borderColor: '#34d399', boxShadow: '0 0 30px rgba(52,211,153,0.35)' }}
        />
      )}
      {data.flash && (
        <div
          aria-hidden="true"
          className="animate-merge-ring pointer-events-none absolute -inset-2 rounded-[24px] border-2 border-status-green"
        />
      )}

      <div
        className={`group relative overflow-hidden rounded-2xl border bg-ink-900/90 shadow-[0_26px_64px_-30px_rgba(0,0,0,0.95)] backdrop-blur-xl transition ${
          data.selected ? 'border-white/25' : 'border-white/[0.08]'
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ background: `linear-gradient(90deg, ${meta.color}, transparent 85%)` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full opacity-20 blur-2xl"
          style={{ backgroundColor: meta.color }}
        />

        <div className="relative p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                style={{
                  borderColor: `${meta.color}40`,
                  backgroundColor: `${meta.color}14`,
                  color: meta.color
                }}
              >
                <ModuleGlyph module={data.module} className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{meta.label}</p>
                <p className="truncate font-mono text-[10px] text-slate-500">{meta.branch}</p>
              </div>
            </div>

            {data.onManage && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  data.onManage?.()
                }}
                title={data.isLead ? 'Manage team and modules' : 'View team'}
                aria-label="Manage team and modules"
                className="nodrag nopan rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-slate-400 transition hover:border-white/20 hover:text-white"
              >
                <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                  <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
                  <path
                    d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.12-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01A1.7 1.7 0 0 0 10.05 3V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03Z"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}
          </div>

          <div className="mt-3.5 flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
            {data.member ? (
              <>
                <MemberAvatar
                  username={data.member.username}
                  avatarUrl={data.member.avatar_url}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-white">
                    @{data.member.username ?? 'member'}
                    {data.isSelf && <span className="ml-1 text-slate-500">(you)</span>}
                  </p>
                  <p
                    className="mt-0.5 flex items-center gap-1.5 truncate text-[11px]"
                    style={{ color: presenceStyle.color }}
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        presenceStyle.pulse ? 'animate-pulse-soft' : ''
                      }`}
                      style={{ backgroundColor: presenceStyle.color }}
                    />
                    <span className="truncate">
                      {presenceStyle.label}
                      {data.presence?.current_task ? ` · ${data.presence.current_task}` : ''}
                    </span>
                  </p>
                </div>
              </>
            ) : (
              <>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/15 text-slate-500">
                  <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                    <path
                      d="M12 5v14M5 12h14"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-300">No owner yet</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    The team lead assigns this module
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="mt-3">
            {total > 0 ? (
              <>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-slate-300">
                    {currentTask ? currentTask.title : 'All tasks merged'}
                  </span>
                  <span className="shrink-0 font-mono text-slate-500">
                    {done}/{total}
                  </span>
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${progress}%`, backgroundColor: meta.color }}
                  />
                </div>
              </>
            ) : (
              <p className="text-[11px] text-slate-500">No tasks yet.</p>
            )}
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider"
              style={{
                borderColor: `${statusMeta.color}40`,
                backgroundColor: `${statusMeta.color}14`,
                color: statusMeta.color
              }}
            >
              {aiChecking ? (
                <span className="h-2.5 w-2.5 animate-spin rounded-full border border-current border-t-transparent" />
              ) : (
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: statusMeta.color }}
                />
              )}
              {aiChecking ? 'AI integrating' : statusMeta.label}
            </span>

            <div className="flex items-center gap-1.5">
              {data.canReview && data.latestSubmission && data.onReview && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    data.onReview?.()
                  }}
                  className="nodrag nopan rounded-lg border border-status-yellow/40 bg-status-yellow/10 px-2.5 py-1.5 text-[11px] font-semibold text-status-yellow transition hover:bg-status-yellow/20"
                >
                  Review
                </button>
              )}
              {data.canOpenWorkspace && data.onOpenWorkspace && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    data.onOpenWorkspace?.()
                  }}
                  className="nodrag nopan rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-ink-950 transition hover:brightness-110"
                  style={{ backgroundColor: meta.color }}
                >
                  {data.isLead && !data.isSelf ? 'Tasks' : 'Workspace'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export const ModuleNode = memo(ModuleNodeComponent)
