'use client'

import { RelativeTime } from '@/components/RelativeTime'
import { ACTIVITY_COLORS, activityNote, activitySentence } from '@/lib/activity'
import type { DashboardActivity } from '@/lib/dashboard'
import { MemberAvatar } from './MemberAvatar'

const ACTIVITY_ICONS: Record<DashboardActivity['type'], JSX.Element> = {
  online: (
    <path d="M10 17l5-5-5-5M15 12H3M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  ),
  offline: (
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M14 17l5-5-5-5M19 12H9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  ),
  working: (
    <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  ),
  submitted: (
    <path d="M12 19V5m0 0-6 6m6-6 6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  ),
  approved: (
    <path d="m5 13 4 4L19 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  ),
  merged: (
    <path d="M6 3v6a6 6 0 0 0 6 6h6m0 0-4-4m4 4-4 4M6 21v-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  ),
  rejected: (
    <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  ),
  comment: (
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  )
}

export function ActivityFeed({
  activity,
  className = ''
}: {
  activity: DashboardActivity[]
  className?: string
}) {
  return (
    <aside className={className}>
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-white">Activity</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">Live team events</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-status-green/25 bg-status-green/10 px-2 py-0.5 text-[10px] font-medium text-status-green">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-status-green" />
          Live
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {activity.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center px-4 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.02] text-slate-500">
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                <path d="M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <p className="mt-3 text-xs text-slate-400">No activity yet.</p>
            <p className="mt-1 text-[11px] text-slate-600">Events appear here as your team works.</p>
          </div>
        ) : (
          <ul className="space-y-1">
            {activity.map((event) => {
              const color = ACTIVITY_COLORS[event.type]
              const note = activityNote(event)
              return (
                <li
                  key={event.id}
                  className="group relative flex items-start gap-2.5 rounded-xl px-2.5 py-2.5 transition hover:bg-white/[0.03]"
                >
                  <span className="relative mt-0.5 shrink-0">
                    <MemberAvatar
                      username={event.actor_username}
                      avatarUrl={event.actor_avatar_url}
                      size="xs"
                    />
                    <span
                      className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-2 ring-ink-900"
                      style={{ backgroundColor: color, color: '#07080b' }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" className="h-2.5 w-2.5" aria-hidden="true">
                        {ACTIVITY_ICONS[event.type] ?? ACTIVITY_ICONS.comment}
                      </svg>
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-relaxed text-slate-300">
                      <span className="font-medium text-white">
                        @{event.actor_username ?? 'member'}
                      </span>{' '}
                      {activitySentence(event)}
                    </p>
                    {note && (
                      <p className="mt-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1 text-[11px] italic text-slate-400">
                        “{note}”
                      </p>
                    )}
                    <p className="mt-0.5 text-[10px] text-slate-600">
                      <RelativeTime iso={event.created_at} />
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
