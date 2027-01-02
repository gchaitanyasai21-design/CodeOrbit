import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/env'

type AuthUserLike = {
  user_metadata?: Record<string, unknown> | null
  email?: string | null
}

function profileFromUser(user: AuthUserLike) {
  const meta = user.user_metadata ?? {}
  function pick(...keys: string[]): string | null {
    for (const key of keys) {
      const value = meta[key]
      if (typeof value === 'string' && value.length > 0) return value
    }
    return null
  }

  const username =
    pick('user_name', 'preferred_username', 'login') ??
    (user.email ? user.email.split('@')[0] : null)

  return {
    github_username: username,
    avatar_url: pick('avatar_url')
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const nextParam = url.searchParams.get('next')
  const safeNext =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : '/teams'

  const forwardedHost = request.headers.get('x-forwarded-host')
  const isLocal = process.env.NODE_ENV === 'development'
  const base = isLocal
    ? url.origin
    : forwardedHost
      ? `https://${forwardedHost}`
      : url.origin

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${base}/login?error=not_configured`)
  }

  if (!code) {
    return NextResponse.redirect(`${base}/login?error=auth_callback_failed`)
  }

  const supabase = createClient()
  const { data: exchanged, error } = await supabase.auth.exchangeCodeForSession(code)

  if (error) {
    return NextResponse.redirect(`${base}/login?error=auth_callback_failed`)
  }

  // Save this user's GitHub token so every GitHub call runs as their account.
  const providerToken = exchanged.session?.provider_token
  if (providerToken) {
    const { error: tokenError } = await supabase.rpc('save_github_token', {
      p_token: providerToken
    })
    if (tokenError) {
      console.error('Could not save the GitHub token:', tokenError.message)
    }
  }

  const {
    data: { user }
  } = await supabase.auth.getUser()

  if (user) {
    const profile = profileFromUser(user)

    // Keep the public profile in sync with GitHub metadata.
    await supabase
      .from('users')
      .upsert({ id: user.id, ...profile }, { onConflict: 'id' })

    // Activity feed: log a login event for each team the user belongs to.
    const { data: memberships } = await supabase
      .from('team_members')
      .select('team_id')
      .eq('user_id', user.id)

    if (memberships && memberships.length > 0) {
      await supabase.from('activity_events').insert(
        memberships.map((membership) => ({
          team_id: membership.team_id,
          user_id: user.id,
          type: 'online' as const,
          metadata: { source: 'login' }
        }))
      )
    }
  }

  return NextResponse.redirect(`${base}${safeNext}`)
}
