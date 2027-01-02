'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Logo } from '@/components/Logo'
import { CopyButton } from '@/components/CopyButton'
import { RelativeTime } from '@/components/RelativeTime'
import { findModule, MAX_TEAM_MEMBERS } from '@/lib/types'
import type { Capabilities, DashboardData, DashboardMember, DashboardSubmission } from '@/lib/dashboard'
import type { Task } from '@/lib/types'
import { PRESENCE_STYLES, type PresenceMeta } from '@/lib/realtime'
import { MemberAvatar } from './MemberAvatar'

export type PendingReviewItem = {
  submission: DashboardSubmission
  task: Task | null
  author: DashboardMember | null
}

type TopBarProps = {
  data: DashboardData
  presence: Record<string, PresenceMeta>
  pending: PendingReviewItem[]
  capabilities: Capabilities
  connected: boolean
  onOpenTeam: () => void
  onOpenActivity: () => void
  onReview: (submissionId: string) => void
}

export function TopBar({
  data,
  presence,
  pending,
  capabilities,
  connected,
  onOpenTeam,
  onOpenActivity,
  onReview
}: TopBarProps) {
  const router = useRouter()
  const { team, members, currentUser, currentMembership } = data
  const isLead = currentMembership.role === 'lead'
  const [bellOpen, setBellOpen] = useState(false)
  const bellRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const [confirmAction, setConfirmAction] = useState<'leave' | 'delete' | null>(null)
  const [teamBusy, setTeamBusy] = useState(false)
  const [teamError, setTeamError] = useState<string | null>(null)

  const repoLabel =
    team.repo_owner && team.repo_name ? `${team.repo_owner}/${team.repo_name}` : null
  const repoUrl = repoLabel ? `https://github.com/${repoLabel}` : null
  const setupMissing: string[] = []
  if (!capabilities.repoConnected) setupMissing.push('GitHub repo')
  if (!capabilities.github) setupMissing.push('GitHub sign in')
  if (!capabilities.ai) setupMissing.push('GROQ_API_KEY or GEMINI_API_KEY')

  useEffect(() => {
    if (!bellOpen) return
    function handlePointer(event: MouseEvent) {
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) {
        setBellOpen(false)
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setBellOpen(false)
    }
    window.addEventListener('mousedown', handlePointer)
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('mousedown', handlePointer)
      window.removeEventListener('keydown', handleKey)
    }
  }, [bellOpen])

  useEffect(() => {
    if (!menuOpen) return
    function handlePointer(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
        setConfirmAction(null)
        setTeamError(null)
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        setConfirmAction(null)
        setTeamError(null)
      }
    }
    window.addEventListener('mousedown', handlePointer)
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('mousedown', handlePointer)
      window.removeEventListener('keydown', handleKey)
    }
  }, [menuOpen])

  async function runTeamAction(action: 'leave' | 'delete') {
    if (teamBusy) return
    setTeamBusy(true)
    setTeamError(null)
    try {
      const response = await fetch(
        action === 'delete' ? `/api/teams/${team.id}` : `/api/teams/${team.id}/leave`,
        { method: action === 'delete' ? 'DELETE' : 'POST' }
      )
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setTeamError(
          typeof payload.error === 'string' ? payload.error : 'Could not update the team.'
        )
        return
      }
      setMenuOpen(false)
      router.push('/teams')
      router.refresh()
    } catch {
      setTeamError('Network error. Try again.')
    } finally {
      setTeamBusy(false)
    }
  }

  return (
    <header className="glass relative z-30 shrink-0 border-b border-white/[0.06]">
      <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="hidden sm:block">
            <Logo href="/dashboard" />
          </div>
          <div className="sm:hidden">
            <Logo href="/dashboard" compact />
          </div>
          <span aria-hidden="true" className="hidden h-5 w-px bg-white/10 md:block" />
          <div className="hidden min-w-0 md:block">
            <p className="truncate text-sm font-medium text-white">{team.name}</p>
            {repoLabel ? (
              <a
                href={repoUrl ?? '#'}
                target="_blank"
                rel="noreferrer"
                className="block truncate font-mono text-[11px] text-slate-500 transition hover:text-accent-soft"
              >
                {repoLabel}
              </a>
            ) : (
              <span className="block font-mono text-[11px] text-slate-600">no repo connected</span>
            )}
          </div>
          <span
            title={connected ? 'Realtime connected' : 'Realtime offline'}
            className={`ml-1 hidden items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium sm:inline-flex ${
              connected
                ? 'border-status-green/25 bg-status-green/10 text-status-green'
                : 'border-white/10 bg-white/[0.03] text-slate-500'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connected ? 'animate-pulse-soft bg-status-green' : 'bg-slate-500'
              }`}
            />
            {connected ? 'Live' : 'Offline'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {setupMissing.length > 0 && (
            <button
              type="button"
              onClick={onOpenTeam}
              title={`Setup needed: ${setupMissing.join(', ')}`}
              className="hidden items-center gap-2 rounded-xl border border-status-yellow/30 bg-status-yellow/10 px-2.5 py-1.5 text-xs font-medium text-status-yellow transition hover:bg-status-yellow/20 sm:inline-flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-status-yellow" />
              Setup
            </button>
          )}

          {/* Member presence stack */}
          <div className="hidden items-center pl-1 xl:flex">
            {members.map((member, index) => {
              const status = presence[member.user_id]?.status
              const style = PRESENCE_STYLES[status ?? 'offline']
              return (
                <span
                  key={member.id}
                  title={`@${member.username ?? 'member'} · ${style.label}`}
                  className="-ml-2 rounded-xl ring-2 ring-ink-900 first:ml-0"
                  style={{ zIndex: members.length - index }}
                >
                  <span className="relative block">
                    <MemberAvatar
                      username={member.username}
                      avatarUrl={member.avatar_url}
                      size="sm"
                    />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-ink-900 ${
                        style.pulse ? 'animate-pulse-soft' : ''
                      }`}
                      style={{ backgroundColor: style.color }}
                    />
                  </span>
                </span>
              )
            })}
          </div>

          <button
            type="button"
            onClick={onOpenActivity}
            title="Open activity"
            aria-label="Open activity"
            className="rounded-xl border border-white/10 bg-white/[0.03] p-2 text-slate-400 transition hover:border-white/20 hover:text-white lg:hidden"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
              <path
                d="M4 7h16M4 12h10M4 17h7"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
          </button>

          {isLead && (
            <div className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] py-1 pl-2.5 pr-1 lg:flex">
              <span className="text-[10px] uppercase tracking-wider text-slate-500">Invite</span>
              <span className="font-mono text-xs tracking-widest text-white">{team.invite_code}</span>
              <CopyButton value={team.invite_code} label="Copy" />
            </div>
          )}

          {/* Notifications */}
          <div ref={bellRef} className="relative">
            <button
              type="button"
              onClick={() => setBellOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={bellOpen}
              aria-label={`Notifications: ${pending.length} waiting for review`}
              className="relative rounded-xl border border-white/10 bg-white/[0.03] p-2 text-slate-300 transition hover:border-white/20 hover:text-white"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
                <path
                  d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8ZM13.7 20a2 2 0 0 1-3.4 0"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {pending.length > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-yellow px-1 text-[10px] font-bold text-ink-950">
                  {pending.length > 9 ? '9+' : pending.length}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="animate-fade-up absolute right-0 top-full z-50 mt-2 w-[min(340px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-white/10 bg-ink-900/95 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Waiting for review
                  </p>
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300">
                    {pending.length}
                  </span>
                </div>
                {pending.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    No submissions are waiting for review.
                  </p>
                ) : (
                  <ul className="max-h-80 divide-y divide-white/[0.05] overflow-y-auto">
                    {pending.map(({ submission, task, author }) => (
                      <li key={submission.id} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-white">
                              {task?.title ?? 'Submitted work'}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              @{author?.username ?? 'member'} ·{' '}
                              {findModule(data.modules, task?.module)?.name ?? 'module'}{' '}
                              · <RelativeTime iso={submission.created_at} />
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setBellOpen(false)
                              onReview(submission.id)
                            }}
                            className="shrink-0 rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent-soft transition hover:bg-accent/25 hover:text-white"
                          >
                            {isLead ? 'Review' : 'View'}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenTeam}
            className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06]"
          >
            Team
          </button>

          <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] py-1 pl-1 pr-3 sm:flex">
            <MemberAvatar
              username={currentUser.username}
              avatarUrl={currentUser.avatar_url}
              size="sm"
            />
            <span className="hidden max-w-[110px] truncate text-xs text-slate-200 md:block">
              @{currentUser.username}
            </span>
          </div>

          <form action="/auth/signout" method="post">
            <button type="submit" className="btn-ghost !px-3 !py-2 text-xs">
              Sign out
            </button>
          </form>

          {/* Team menu */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((open) => !open)
                setConfirmAction(null)
                setTeamError(null)
              }}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Team options"
              title="Team options"
              className="rounded-xl border border-white/10 bg-white/[0.03] p-2 text-slate-300 transition hover:border-white/20 hover:text-white"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <circle cx="5" cy="12" r="1.7" />
                <circle cx="12" cy="12" r="1.7" />
                <circle cx="19" cy="12" r="1.7" />
              </svg>
            </button>

            {menuOpen && (
              <div className="animate-fade-up absolute right-0 top-full z-50 mt-2 w-[min(300px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-white/10 bg-ink-900/95 shadow-2xl backdrop-blur-xl">
                <div className="border-b border-white/[0.06] px-4 py-2.5">
                  <p className="truncate text-xs font-semibold text-white">{team.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {members.length} of {MAX_TEAM_MEMBERS} seats used
                  </p>
                </div>

                {confirmAction ? (
                  <div className="px-4 py-3">
                    <p className="text-xs leading-relaxed text-slate-300">
                      {confirmAction === 'delete'
                        ? `Delete “${team.name}”? All tasks, submissions and modules are removed.`
                        : `Leave “${team.name}”? You lose access until you join again.`}
                    </p>
                    {teamError && (
                      <p className="mt-2 rounded-lg border border-status-red/25 bg-status-red/10 px-2.5 py-1.5 text-[11px] text-status-red">
                        {teamError}
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runTeamAction(confirmAction === 'delete' ? 'delete' : 'leave')
                        }
                        disabled={teamBusy}
                        className="rounded-lg border border-status-red/40 bg-status-red/10 px-3 py-1.5 text-[11px] font-semibold text-status-red transition hover:bg-status-red/20 disabled:opacity-60"
                      >
                        {teamBusy
                          ? 'Working…'
                          : confirmAction === 'delete'
                            ? 'Delete team'
                            : 'Leave team'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmAction(null)
                          setTeamError(null)
                        }}
                        disabled={teamBusy}
                        className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-slate-300 transition hover:border-white/20 hover:text-white disabled:opacity-60"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-1.5">
                    <Link
                      href="/teams"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs text-slate-200 transition hover:bg-white/[0.05] hover:text-white"
                    >
                      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-slate-400" aria-hidden="true">
                        <path
                          d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6M17 11h6"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      My teams
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmAction(isLead ? 'delete' : 'leave')
                        setTeamError(null)
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs text-status-red transition hover:bg-status-red/10"
                    >
                      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
                        <path
                          d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      {isLead ? 'Delete team' : 'Leave team'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
