import { NextResponse } from 'next/server'
import { apiError, requireUser } from '@/lib/api'
import { isGitHubConfigured, listUserRepos, toGitHubErrorPayload } from '@/lib/github'

/** Lists repositories the server GitHub token can reach, for the repo picker. */
export async function GET() {
  const auth = await requireUser()
  if (!auth.ok) return auth.response

  if (!isGitHubConfigured()) {
    return apiError(
      'GitHub is not connected on the server. Add GITHUB_TOKEN to .env.local, then restart the server.',
      503,
      { code: 'github_not_configured' }
    )
  }

  try {
    const repos = await listUserRepos()
    return NextResponse.json({ repos })
  } catch (cause) {
    const gh = toGitHubErrorPayload(cause)
    return apiError(gh.message, gh.status, {
      code: gh.code,
      ...(gh.hint ? { hint: gh.hint } : {})
    })
  }
}
