'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Logo } from '@/components/Logo'

type Mode = 'create' | 'join'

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

  function chooseMode(next: Mode) {
    setMode(next)
    setError(null)
    setFieldErrors({})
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
        error?: string
        fields?: Record<string, string>
      }

      if (!response.ok) {
        if (data.fields) setFieldErrors(data.fields)
        setError(typeof data.error === 'string' ? data.error : 'Something went wrong. Try again.')
        setSubmitting(false)
        return
      }

      router.replace('/dashboard')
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
        <Logo href="/dashboard" />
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
                One team holds one project repo and up to 4 members.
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
                <Link href="/" className="text-sm text-slate-400 transition hover:text-white">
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
                One GitHub repo per team. The main branch is the center hub on your canvas.
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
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
                    autoFocus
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
                  {submitting ? 'Creating team…' : 'Create team'}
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
          Step {step} of 2 · Up to 4 members per team
        </p>
      </div>
    </main>
  )
}
