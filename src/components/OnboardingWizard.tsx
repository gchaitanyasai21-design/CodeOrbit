'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Logo } from '@/components/Logo'
import { MAX_TEAM_MEMBERS } from '@/lib/types'

type Mode = 'create' | 'join'

type RepoOption = {
  fullName: string
  owner: string
  name: string
  isPrivate: boolean
  defaultBranch: string
  url: string
}

export function OnboardingWizard() {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2>(1)
  const [mode, setMode] = useState<Mode>('create')
  const [teamName, setTeamName] = useState('')
  const [repoOwner, setRepoOwner] = useState('')
  const [repoName, setRepoName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  const [repos, setRepos] = useState<RepoOption[]>([])
  const [reposLoading, setReposLoading] = useState(false)
  const [reposError, setReposError] = useState<string | null>(null)
  const [repoQuery, setRepoQuery] = useState('')

  // Load the repository list when the create form opens step 2.
  useEffect(() => {
    if (step !== 2 || mode !== 'create') return
    let cancelled = false
    setReposLoading(true)
    setReposError(null)

    void (async () => {
      try {
        const response = await fetch('/api/github/repos', { cache: 'no-store' })
        const payload = (await response.json().catch(() => ({}))) as {
          repos?: RepoOption[]
          error?: string
        }
        if (cancelled) return
        if (!response.ok || !Array.isArray(payload.repos)) {
          setReposError(
            typeof payload.error === 'string'
              ? payload.error
              : 'Could not load your repositories. You can still type the name below.'
          )
          setRepos([])
          return
        }
        setRepos(payload.repos)
      } catch {
        if (!cancelled) {
          setReposError('Network error. Could not load repositories. You can still type the name below.')
        }
      } finally {
        if (!cancelled) setReposLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [step, mode])

  const filteredRepos = useMemo(() => {
    const query = repoQuery.trim().toLowerCase()
    if (!query) return repos
    return repos.filter((repo) => repo.fullName.toLowerCase().includes(query))
  }, [repos, repoQuery])

  const selectedFullName = repoOwner && repoName ? `${repoOwner}/${repoName}` : null

  function chooseMode(next: Mode) {
    setMode(next)
    setError(null)
    setFieldErrors({})
  }

  function chooseRepo(repo: RepoOption) {
    setRepoOwner(repo.owner)
    setRepoName(repo.name)
    setError(null)
    setFieldErrors((current) => {
      const next = { ...current }
      delete next.repo_owner
      delete next.repo_name
      return next
    })
  }

  function goToStepTwo() {
    setError(null)
    setFieldErrors({})
    if (mode === 'create' && teamName.trim().length < 2) {
      setError('Team name must be at least 2 characters.')
      return
    }
    if (mode === 'join' && inviteCode.trim().length < 4) {
      setError('Enter the invite code from your team lead.')
      return
    }
    setStep(2)
  }

  async function submit() {
    setSubmitting(true)
    setError(null)
    setFieldErrors({})

    try {
      if (mode === 'create') {
        const trimmedOwner = repoOwner.trim()
        const trimmedName = repoName.trim()
        if (!trimmedOwner || !trimmedName) {
          setError('Pick a repository from the list or type the owner and name.')
          setSubmitting(false)
          return
        }
      }

      const endpoint = mode === 'create' ? '/api/teams' : '/api/teams/join'
      const payload =
        mode === 'create'
          ? { name: teamName, repo_owner: repoOwner, repo_name: repoName }
          : { invite_code: inviteCode }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      const data = (await response.json().catch(() => ({}))) as {
        team?: { id?: string }
        team_id?: string
        error?: string
        fields?: Record<string, string>
      }

      if (!response.ok) {
        if (data.fields) setFieldErrors(data.fields)
        setError(typeof data.error === 'string' ? data.error : 'Something went wrong. Try again.')
        setSubmitting(false)
        return
      }

      const teamId = data.team?.id ?? data.team_id
      router.replace(teamId ? `/dashboard?team=${encodeURIComponent(teamId)}` : '/dashboard')
      router.refresh()
    } catch {
      setError('Network error. Check your connection and try again.')
      setSubmitting(false)
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[460px] w-[760px] -translate-x-1/2 rounded-full bg-accent/15 blur-[140px]"
      />

      <header className="relative z-10 flex items-center justify-between px-6 py-6">
        <Logo href="/teams" />
        <form action="/auth/signout" method="post">
          <button type="submit" className="text-sm text-slate-400 transition hover:text-white">
            Sign out
          </button>
        </form>
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-xl flex-col px-6 pb-20 pt-4">
        {/* Stepper */}
        <ol className="mb-6 flex items-center gap-3 text-xs font-medium">
          <li className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-semibold ${
                step === 1
                  ? 'border-accent bg-accent text-white shadow-glow'
                  : 'border-status-green/40 bg-status-green/10 text-status-green'
              }`}
            >
              {step === 1 ? '1' : '✓'}
            </span>
            <span className={step === 1 ? 'text-white' : 'text-slate-400'}>Team</span>
          </li>
          <span aria-hidden="true" className="h-px w-10 bg-white/10" />
          <li className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-semibold ${
                step === 2
                  ? 'border-accent bg-accent text-white shadow-glow'
                  : 'border-white/10 bg-white/[0.03] text-slate-500'
              }`}
            >
              2
            </span>
            <span className={step === 2 ? 'text-white' : 'text-slate-500'}>
              {mode === 'create' ? 'Connect repo' : 'Confirm'}
            </span>
          </li>
        </ol>

        <section className="card animate-fade-up p-7 shadow-card">
          {step === 1 && (
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">
                Create or join a team
              </h1>
              <p className="mt-1.5 text-sm text-slate-400">
                One team holds one project repo and up to {MAX_TEAM_MEMBERS} members. Add custom
                modules after you open the team.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Team action">
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'create'}
                  onClick={() => chooseMode('create')}
                  className={`rounded-xl border p-4 text-left transition ${
                    mode === 'create'
                      ? 'border-accent/60 bg-accent/10 shadow-glow'
                      : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                  }`}
                >
                  <span className="text-sm font-semibold text-white">Create a team</span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-400">
                    You become the team lead and connect the GitHub repo.
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'join'}
                  onClick={() => chooseMode('join')}
                  className={`rounded-xl border p-4 text-left transition ${
                    mode === 'join'
                      ? 'border-accent/60 bg-accent/10 shadow-glow'
                      : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                  }`}
                >
                  <span className="text-sm font-semibold text-white">Join a team</span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-400">
                    Enter the invite code your team lead shared with you.
                  </span>
                </button>
              </div>

              <div className="mt-5">
                {mode === 'create' ? (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400">
                      Team name
                    </span>
                    <input
                      type="text"
                      value={teamName}
                      onChange={(event) => setTeamName(event.target.value)}
                      maxLength={60}
                      placeholder="Orbital Builders"
                      className="input"
                      autoFocus
                    />
                  </label>
                ) : (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400">
                      Invite code
                    </span>
                    <input
                      type="text"
                      value={inviteCode}
                      onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
                      placeholder="A1B2C3D4"
                      className="input font-mono tracking-widest"
                      autoFocus
                    />
                  </label>
                )}
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-sm text-status-red"
                >
                  {error}
                </p>
              )}

              <div className="mt-6 flex items-center justify-between">
                <Link href="/teams" className="text-sm text-slate-400 transition hover:text-white">
                  Back
                </Link>
                <button type="button" onClick={goToStepTwo} className="btn-primary">
                  Continue
                  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
                    <path d="M5 12h14m0 0-5-5m5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {step === 2 && mode === 'create' && (
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">
                Connect your GitHub repo
              </h1>
              <p className="mt-1.5 text-sm text-slate-400">
                Pick a repository from your GitHub account or type it manually. CodeOrbit checks it
                before saving.
              </p>

              <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    Your repositories
                  </span>
                  {repos.length > 0 && (
                    <span className="text-[11px] text-slate-500">{repos.length} found</span>
                  )}
                </div>
                <input
                  type="text"
                  value={repoQuery}
                  onChange={(event) => setRepoQuery(event.target.value)}
                  placeholder="Search repositories…"
                  aria-label="Search repositories"
                  className="input mt-2"
                />

                {reposLoading ? (
                  <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-xs text-slate-400">
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/20 border-t-accent-bright" />
                    Loading repositories from GitHub…
                  </div>
                ) : reposError ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-status-yellow/25 bg-status-yellow/10 px-3.5 py-2.5 text-xs leading-relaxed text-status-yellow"
                  >
                    {reposError}
                  </p>
                ) : repos.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-xs text-slate-500">
                    No repositories found for the server GitHub token. Type the owner and name
                    below.
                  </p>
                ) : (
                  <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {filteredRepos.length === 0 ? (
                      <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-xs text-slate-500">
                        No repository matches “{repoQuery}”.
                      </li>
                    ) : (
                      filteredRepos.map((repo) => {
                        const selected = selectedFullName === repo.fullName
                        return (
                          <li key={repo.fullName}>
                            <button
                              type="button"
                              onClick={() => chooseRepo(repo)}
                              aria-pressed={selected}
                              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                                selected
                                  ? 'border-accent/60 bg-accent/10'
                                  : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                              }`}
                            >
                              <span className="min-w-0">
                                <span className="block truncate font-mono text-xs text-slate-100">
                                  {repo.fullName}
                                </span>
                                <span className="mt-0.5 block text-[10px] text-slate-500">
                                  {repo.isPrivate ? 'Private' : 'Public'} · default branch{' '}
                                  {repo.defaultBranch}
                                </span>
                              </span>
                              {selected && (
                                <span className="shrink-0 rounded-full border border-accent/40 bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-soft">
                                  Selected
                                </span>
                              )}
                            </button>
                          </li>
                        )
                      })
                    )}
                  </ul>
                )}
              </div>

              <div className="mt-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/10" />
                <span className="text-[11px] uppercase tracking-wider text-slate-500">
                  or type manually
                </span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400">
                    Repo owner
                  </span>
                  <input
                    type="text"
                    value={repoOwner}
                    onChange={(event) => setRepoOwner(event.target.value)}
                    placeholder="octocat"
                    className="input"
                  />
                  {fieldErrors.repo_owner && (
                    <span className="mt-1.5 block text-xs text-status-red">
                      {fieldErrors.repo_owner}
                    </span>
                  )}
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400">
                    Repo name
                  </span>
                  <input
                    type="text"
                    value={repoName}
                    onChange={(event) => setRepoName(event.target.value)}
                    placeholder="myapp"
                    className="input"
                  />
                  {fieldErrors.repo_name && (
                    <span className="mt-1.5 block text-xs text-status-red">
                      {fieldErrors.repo_name}
                    </span>
                  )}
                </label>
              </div>

              <p className="mt-3 font-mono text-xs text-slate-500">
                github.com/{repoOwner || 'owner'}/{repoName || 'repo'}
              </p>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-sm text-status-red"
                >
                  {error}
                </p>
              )}

              <div className="mt-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1)
                    setError(null)
                    setFieldErrors({})
                  }}
                  className="text-sm text-slate-400 transition hover:text-white"
                >
                  Back
                </button>
                <button type="button" onClick={submit} disabled={submitting} className="btn-primary">
                  {submitting ? 'Checking repo and creating…' : 'Create team'}
                </button>
              </div>
            </div>
          )}

          {step === 2 && mode === 'join' && (
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">
                Join this team?
              </h1>
              <p className="mt-1.5 text-sm text-slate-400">
                You will join as a member. Your team lead assigns your module after you join.
              </p>

              <div className="mt-6 rounded-xl border border-white/10 bg-ink-950/60 px-4 py-3.5">
                <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Invite code
                </span>
                <span className="mt-1 block font-mono text-lg tracking-[0.25em] text-white">
                  {inviteCode}
                </span>
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-sm text-status-red"
                >
                  {error}
                </p>
              )}

              <div className="mt-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1)
                    setError(null)
                  }}
                  className="text-sm text-slate-400 transition hover:text-white"
                >
                  Back
                </button>
                <button type="button" onClick={submit} disabled={submitting} className="btn-primary">
                  {submitting ? 'Joining…' : 'Join team'}
                </button>
              </div>
            </div>
          )}
        </section>

        <p className="mt-5 text-center text-xs text-slate-500">
          Step {step} of 2 · Up to {MAX_TEAM_MEMBERS} members per team
        </p>
      </div>
    </main>
  )
}
