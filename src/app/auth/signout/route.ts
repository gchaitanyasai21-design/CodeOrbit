import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/env'

export async function POST(request: Request) {
  const url = new URL(request.url)

  if (isSupabaseConfigured()) {
    const supabase = createClient()
    // Remove the saved GitHub token for this user. Best effort.
    try {
      await supabase.rpc('clear_github_token')
    } catch {
      // The token row is harmless if it stays; the next login replaces it.
    }
    await supabase.auth.signOut()
  }

  return NextResponse.redirect(`${url.origin}/login`, { status: 303 })
}
