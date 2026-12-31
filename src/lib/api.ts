import { NextResponse } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/env'

export type ServerSupabase = ReturnType<typeof createClient>

/** JSON error response with a stable shape: { error, code?, hint?, ...extra }. */
export function apiError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...(extra ?? {}) }, { status })
}

/** 503 response used when public Supabase keys are missing on the server. */
export function supabaseMissing() {
  return apiError(
    'Supabase is not configured on the server. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, then restart the server.',
    503,
    { code: 'supabase_not_configured' }
  )
}

export type RequireUserResult =
  | { ok: true; supabase: ServerSupabase; user: User }
  | { ok: false; response: NextResponse }

/**
 * Checks Supabase configuration and the signed-in user.
 * Returns a ready JSON error response when either is missing.
 */
export async function requireUser(): Promise<RequireUserResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, response: supabaseMissing() }
  }

  let supabase: ServerSupabase
  try {
    supabase = createClient()
  } catch {
    return { ok: false, response: supabaseMissing() }
  }

  const {
    data: { user },
    error
  } = await supabase.auth.getUser()

  if (error) {
    return {
      ok: false,
      response: apiError('Could not verify your session. Sign in again.', 401, {
        code: 'session_error'
      })
    }
  }

  if (!user) {
    return {
      ok: false,
      response: apiError('You must sign in first.', 401, { code: 'not_authenticated' })
    }
  }

  return { ok: true, supabase, user }
}

export type ReadJsonResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: NextResponse }

/** Parses a request body and guarantees a plain JSON object. */
export async function readJson(request: Request): Promise<ReadJsonResult> {
  let parsed: unknown
  try {
    parsed = await request.json()
  } catch {
    return { ok: false, response: apiError('Invalid JSON body.', 400, { code: 'invalid_json' }) }
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      response: apiError('Send a JSON object as the request body.', 400, { code: 'invalid_body' })
    }
  }

  return { ok: true, body: parsed as Record<string, unknown> }
}

/** Short text value helper for request payloads. */
export function textValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
