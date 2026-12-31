import { createBrowserClient } from '@supabase/ssr'
import { getSupabaseConfig } from '@/lib/env'
import type { Database } from '@/lib/database.types'

/** Browser-side Supabase client (uses the public anon key only). */
export function createClient() {
  const { url, anonKey } = getSupabaseConfig()
  return createBrowserClient<Database>(url, anonKey)
}
