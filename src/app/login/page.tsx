'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { Logo } from '@/components/Logo'
import { getSupabaseConfig, isSupabaseConfigured } from '@/lib/env'

export default function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const configured = isSupabaseConfigured()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const errorCode = params.get('error')
    if (errorCode === 'auth_callback_failed') {
      setError('GitHub sign in did not complete. Please try again.')
    } else if (errorCode === 'not_configured') {
      setError('Supabase is not configured yet. Add your keys to .env.local.')
    }
  }, [])

  async function handleSwitchAccount() {
    if (switching) return
    setError(null)
    setNotice(null)
    setSwitching(true)

    // Open a blank tab first, so the browser does not block it after the async sign out.
    const popup = window.open('', '_blank')
    if (popup) popup.opener = null

    try {
      if (configured) {
        const { url, anonKey } = getSupabaseConfig()
        const supabase = createBrowserClient(url, anonKey)
        await supabase.auth.signOut()
      }
    } catch {
      // Local sign out failed: the GitHub sign out page still helps.
    }

    if (popup && !popup.closed) {
      popup.location.href = 'https://github.com/logout'
      setNotice(
        'GitHub sign out is open in a new tab. Finish the sign out there, then come back to this tab and click Continue with GitHub.'
      )
      setSwitching(false)
      return
    }

    // Popup blocked: open the GitHub sign out page in this tab.
    window.location.href = 'https://github.com/logout'
  }

  async function handleGitHubSignIn() {
    setError(null)
    if (!configured) {
      setError(
        'Supabase is not configured. Copy .env.local.example to .env.local and add your project keys.'
      )
      return
    }

    setLoading(true)
    try {
      const { url, anonKey } = getSupabaseConfig()
      const supabase = createBrowserClient(url, anonKey)
      const { error: signInError } = await supabase.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          scopes: 'read:user user:email repo'
        }
      })
      if (signInError) {
        setError(signInError.message)
        setLoading(false)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start GitHub sign in.')
      setLoading(false)
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-[420px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/15 blur-[140px]"
      />

      <header className="relative z-10 flex items-center justify-between px-6 py-6">
        <Logo />
        <Link href="/" className="text-sm text-slate-400 transition hover:text-white">
          Back to home
        </Link>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center px-6 pb-16">
        <section className="card w-full max-w-md animate-fade-up p-8 shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/30 bg-accent/10 shadow-glow">
            <svg viewBox="0 0 48 48" fill="none" className="h-7 w-7" aria-hidden="true">
              <circle cx="24" cy="24" r="6.5" fill="#8b5cf6" />
              <circle cx="9" cy="9" r="3.4" fill="#34d399" />
              <circle cx="39" cy="9" r="3.4" fill="#fbbf24" />
              <circle cx="9" cy="39" r="3.4" fill="#64748b" />
              <circle cx="39" cy="39" r="3.4" fill="#f87171" />
              <path
                d="M24 24 9 9m15 15L39 9M24 24 9 39m15-15 15 15"
                stroke="#fff"
                strokeOpacity="0.3"
                strokeWidth="1.6"
              />
            </svg>
          </div>

          <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight text-white">
            Welcome to CodeOrbit
          </h1>
          <p className="mt-2 text-center text-sm leading-relaxed text-slate-400">
            Sign in with GitHub to open your team workspace, or create a new team after sign in.
          </p>

          <button
            type="button"
            onClick={handleGitHubSignIn}
            disabled={loading}
            className="btn-primary mt-7 w-full !py-3.5 text-[15px]"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Opening GitHub…
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                  <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a10.9 10.9 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                </svg>
                Continue with GitHub
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSwitchAccount}
            disabled={switching}
            className="btn-ghost mt-3 w-full border border-white/10 !py-3 text-[14px]"
          >
            {switching ? 'Opening GitHub sign out…' : 'Switch GitHub account'}
          </button>

          {notice && (
            <p
              role="status"
              className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs leading-relaxed text-slate-300"
            >
              {notice}
            </p>
          )}

          <p className="mt-3 px-1 text-center text-xs leading-relaxed text-slate-500">
            GitHub reuses the account that is already signed in to this browser. To sign in with a
            second GitHub account, use a private window or another browser.
          </p>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-sm text-status-red"
            >
              {error}
            </p>
          )}

          {!configured && (
            <p className="mt-4 rounded-xl border border-status-yellow/25 bg-status-yellow/10 px-3.5 py-2.5 text-sm text-status-yellow">
              Setup needed: add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to
              .env.local, then restart the dev server.
            </p>
          )}

          <p className="mt-6 text-center text-xs leading-relaxed text-slate-500">
            CodeOrbit uses GitHub OAuth through Supabase. Your GitHub access token stays on the
            server and never reaches the browser.
          </p>
        </section>
      </div>
    </main>
  )
}
