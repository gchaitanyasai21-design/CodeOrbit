import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getSupabaseConfig } from '@/lib/env'
import type { Database } from '@/lib/database.types'

/**
 * Server-side Supabase client for Server Components, Route Handlers
 * and Server Actions. Uses the public anon key plus the user session
 * stored in httpOnly cookies. RLS applies.
 */
export function createClient() {
  const cookieStore = cookies()
  const { url, anonKey } = getSupabaseConfig()

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options)
          })
        } catch {
          // Called from a Server Component: middleware refreshes the session instead.
        }
      }
    }
  })
}
