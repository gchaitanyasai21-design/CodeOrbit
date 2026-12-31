import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/env'

export async function POST(request: Request) {
  const url = new URL(request.url)

  if (isSupabaseConfigured()) {
    const supabase = createClient()
    await supabase.auth.signOut()
  }

  return NextResponse.redirect(`${url.origin}/login`, { status: 303 })
}
