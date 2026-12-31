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

  const { data: membership } = await supabase
    .from('team_members')
    .select('id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (membership) {
    redirect('/dashboard')
  }

  return <OnboardingWizard />
}
