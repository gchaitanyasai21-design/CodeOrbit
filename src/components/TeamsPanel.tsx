'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Logo } from '@/components/Logo'
import { CopyButton } from '@/components/CopyButton'
import { MemberAvatar } from '@/components/dashboard/MemberAvatar'
import { MAX_TEAM_MEMBERS } from '@/lib/types'

export type TeamCard = {
  id: string
  name: string
  repoOwner: string | null
  repoName: string | null
  inviteCode: string
  createdAt: string
  role: 'lead' | 'member'
  memberCount: number
}

type TeamsPanelProps = {
  teams: TeamCard[]
  user: { username: string; avatarUrl: string | null }
}

export function TeamsPanel({ teams, user }: TeamsPanelProps) {
  const router = useRouter()
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function removeTeam(team: TeamCard) {
    if (busyId) return
    setError(null)
    setBusyId(team.id)
    try {
      const isLeader = team.role === 'lead'
      const response = await fetch(
        isLeader ? `/api/teams/${team.id}` : `/api/teams/${team.id}/leave`,
        { method: isLeader ? 'DELETE' : 'POST' }
      )
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setError(typeof payload.error === 'string' ? payload.error : 'Could not update the team.')
        return
      }
      setConfirmId(null)
      router.refresh()
    } catch {
      setError('Network error. Try again.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid opacity-50 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[460px] w-[760px] -translate-x-1/2 rounded-full bg-accent/15 blur-[140px]"
      />

      <header className="relative z-10 flex items-center justify-between px-6 py-6">
        <Logo href="/teams" />
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] py-1 pl-1 pr-3 sm:flex">
            <MemberAvatar username={user.username} avatarUrl={user.avatarUrl} size="sm" />
            <span className="max-w-[140px] truncate text-xs text-slate-200">@{user.username}</span>
          </div>
          <form action="/auth/signout" method="post">
            <button type="submit" className="btn-ghost !px-3 !py-2 text-xs">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div className="relative z-10 mx-auto w-full max-w-3xl px-6 pb-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">Your teams</h1>
            <p className="mt-1.5 text-sm text-slate-400">
              Open a team, create a new team, or remove one.
            </p>
          </div>
          <Link href="/onboarding" className="btn-primary !px-4 !py-2.5 text-sm">
            Create or join a team
          </Link>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-sm text-status-red"
          >
            {error}
          </p>
        )}

        {teams.length === 0 ? (
          <section className="card animate-fade-up mt-6 p-10 text-center shadow-card">
            <h2 className="text-base font-semibold text-white">You are not in a team yet</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-400">
              Create a new team and connect a GitHub repository, or join a team with an invite
              code.
            </p>
            <Link href="/onboarding" className="btn-primary mt-5 inline-flex">
              Create or join a team
            </Link>
          </section>
        ) : (
          <ul className="mt-6 space-y-3">
            {teams.map((team) => {
              const repoLabel =
                team.repoOwner && team.repoName ? `${team.repoOwner}/${team.repoName}` : null
              const isLead = team.role === 'lead'
              const full = team.memberCount >= MAX_TEAM_MEMBERS

              return (
                <li key={team.id} className="card animate-fade-up p-5 shadow-card">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-semibold text-white">{team.name}</h2>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                            isLead
                              ? 'border border-accent/30 bg-accent/10 text-accent-soft'
                              : 'border border-white/10 bg-white/[0.03] text-slate-400'
                          }`}
                        >
                          {team.role}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-xs text-slate-500">
                        {repoLabel ?? 'No GitHub repository connected'}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
                        <span
                          className={full ? 'text-status-yellow' : undefined}
                        >
                          {team.memberCount} of {MAX_TEAM_MEMBERS} members
                        </span>
                        <span suppressHydrationWarning>
                          Created{' '}
                          {new Date(team.createdAt).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            timeZone: 'UTC'
                          })}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          Invite
                          <span className="font-mono tracking-widest text-slate-300">
                            {team.inviteCode}
                          </span>
                          <CopyButton value={team.inviteCode} label="Copy" />
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/dashboard?team=${team.id}`}
                        className="btn-primary !px-3.5 !py-2 text-xs"
                      >
                        Open team
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmId((current) => (current === team.id ? null : team.id))
                          setError(null)
                        }}
                        className="rounded-lg border border-status-red/30 bg-status-red/[0.06] px-3 py-2 text-xs font-medium text-status-red transition hover:bg-status-red/15"
                      >
                        {isLead ? 'Delete team' : 'Leave team'}
                      </button>
                    </div>
                  </div>

                  {confirmId === team.id && (
                    <div className="mt-4 rounded-xl border border-status-red/25 bg-status-red/[0.07] px-3.5 py-3">
                      <p className="text-xs leading-relaxed text-slate-300">
                        {isLead
                          ? `Delete “${team.name}”? All tasks, submissions, modules and the invite code are removed. This can not be undone.`
                          : `Leave “${team.name}”? You lose access until the lead shares the invite code again.`}
                      </p>
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => removeTeam(team)}
                          disabled={busyId === team.id}
                          className="rounded-lg border border-status-red/40 bg-status-red/10 px-3 py-1.5 text-[11px] font-semibold text-status-red transition hover:bg-status-red/20 disabled:opacity-60"
                        >
                          {busyId === team.id
                            ? 'Working…'
                            : isLead
                              ? 'Yes, delete team'
                              : 'Yes, leave team'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          disabled={busyId === team.id}
                          className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-slate-300 transition hover:border-white/20 hover:text-white disabled:opacity-60"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </main>
  )
}
