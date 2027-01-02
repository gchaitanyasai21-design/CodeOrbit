'use client'

import { memo, type CSSProperties } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { RelativeTime } from '@/components/RelativeTime'
import type { HubFlowNode } from '../types'

const HUB_HANDLES: { id: string; position: Position; style?: CSSProperties }[] = [
  { id: 'nw', position: Position.Top, style: { left: '20%' } },
  { id: 'n', position: Position.Top, style: { left: '50%' } },
  { id: 'ne', position: Position.Top, style: { left: '80%' } },
  { id: 'e', position: Position.Right },
  { id: 'se', position: Position.Bottom, style: { left: '80%' } },
  { id: 's', position: Position.Bottom, style: { left: '50%' } },
  { id: 'sw', position: Position.Bottom, style: { left: '20%' } },
  { id: 'w', position: Position.Left }
]

function HubNodeComponent({ data }: NodeProps<HubFlowNode>) {
  const percent =
    data.totalModules > 0 ? Math.round((data.approvedModules / data.totalModules) * 100) : 0

  return (
    <div
      className={`relative w-[380px] rounded-3xl ${data.flash ? 'animate-flash-green' : ''}`}
      aria-label="Main branch hub"
    >
      {HUB_HANDLES.map((handle) => (
        <Handle
          key={handle.id}
          id={handle.id}
          type="target"
          position={handle.position}
          style={handle.style}
        />
      ))}

      {data.flash && (
        <div
          aria-hidden="true"
          className="animate-merge-ring pointer-events-none absolute -inset-4 rounded-[34px] border-2 border-status-green"
        />
      )}

      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-ink-900/90 p-5 shadow-[0_36px_90px_-32px_rgba(0,0,0,0.95)] backdrop-blur-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-12 h-48 w-48 rounded-full bg-cyan-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 shadow-glow">
              <svg viewBox="0 0 48 48" fill="none" className="h-6 w-6" aria-hidden="true">
                <circle cx="24" cy="24" r="6.5" fill="#8b5cf6" />
                <circle cx="24" cy="24" r="11" stroke="#8b5cf6" strokeOpacity="0.45" strokeWidth="1.6" />
                <circle cx="9" cy="9" r="3.2" fill="#34d399" />
                <circle cx="39" cy="9" r="3.2" fill="#fbbf24" />
                <circle cx="9" cy="39" r="3.2" fill="#64748b" />
                <circle cx="39" cy="39" r="3.2" fill="#f87171" />
              </svg>
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-accent-soft">
                Main branch
              </p>
              <p className="font-mono text-sm font-semibold text-white">main</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-green/30 bg-status-green/10 px-2.5 py-1 text-[11px] font-medium text-status-green">
            <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-status-green shadow-[0_0_8px_#34d399]" />
            Live
          </span>
        </div>

        <div className="relative mt-4">
          <p className="truncate text-lg font-semibold tracking-tight text-white">
            {data.repoLabel ?? data.teamName}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-400">
            {data.repoLabel ? data.teamName : 'No GitHub repo connected yet'}
            {' · '}
            {data.approvedModules}/{data.totalModules} modules merged
          </p>
        </div>

        <div className="relative mt-4">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Release progress</span>
            <span className="font-mono text-slate-200">{percent}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent via-status-green to-cyan-400 transition-all duration-700"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        <div className="relative mt-4 grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Waiting review</p>
            <p
              className={`mt-0.5 text-sm font-semibold ${
                data.pendingReviews > 0 ? 'text-status-yellow' : 'text-slate-300'
              }`}
            >
              {data.pendingReviews}
            </p>
          </div>
          <div className="min-w-0 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Last merge</p>
            <p
              className="mt-0.5 truncate text-sm font-medium text-slate-200"
              title={data.lastMergeLabel ?? undefined}
            >
              {data.lastMergeLabel ?? 'None yet'}
            </p>
            {data.lastMergeAt && (
              <p className="text-[10px] text-slate-500">
                <RelativeTime iso={data.lastMergeAt} />
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export const HubNode = memo(HubNodeComponent)
