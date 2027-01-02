import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/env'
import { OnboardingWizard } from '@/components/OnboardingWizard'

export const dynamic = 'force-dynamic'

export default async function OnboardingPage() {
  if (!isSupabaseConfigured()) {
    redirect('/login')
  }

  const supabase = createClient()
  const {
    data: { user }
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  return <OnboardingWizard />
}
