import { NextResponse } from 'next/server'
import { apiError, requireUser } from '@/lib/api'
import { listUserRepos, requireGitHubToken, toGitHubErrorPayload } from '@/lib/github'

/** Lists repositories for the signed-in user's GitHub account, for the repo picker. */
export async function GET() {
  const auth = await requireUser()
  if (!auth.ok) return auth.response

  const github = await requireGitHubToken(auth.supabase)
  if (!github.ok) return github.response

  try {
    const repos = await listUserRepos(github.token)
    return NextResponse.json({ repos })
  } catch (cause) {
    const gh = toGitHubErrorPayload(cause)
    return apiError(gh.message, gh.status, {
      code: gh.code,
      ...(gh.hint ? { hint: gh.hint } : {})
    })
  }
}
