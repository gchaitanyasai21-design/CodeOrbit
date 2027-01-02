import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import { requireGitHubToken, toGitHubErrorPayload, verifyRepo } from '@/lib/github'

const REPO_PART = /^[A-Za-z0-9_.-]{1,100}$/

type TeamRow = {
  id: string
  name: string
  repo_owner: string | null
  repo_name: string | null
  invite_code: string
  created_by: string | null
  created_at: string
}

function errorMessage(code: string): string {
  switch (code) {
    case 'not_authenticated':
      return 'You must sign in first.'
    case 'invalid_team_name':
      return 'Team name must be 2–60 characters.'
    default:
      return 'Could not create the team. Please try again.'
  }
}

export async function POST(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response

  const { name, repo_owner, repo_name } = parsed.body
  const teamName = typeof name === 'string' ? name.trim() : ''
  const owner = typeof repo_owner === 'string' ? repo_owner.trim() : ''
  const repo = typeof repo_name === 'string' ? repo_name.trim() : ''

  const fields: Record<string, string> = {}
  if (teamName.length < 2 || teamName.length > 60) {
    fields.name = 'Team name must be 2–60 characters.'
  }
  if (!REPO_PART.test(owner)) {
    fields.repo_owner = 'Enter a valid GitHub owner or organization.'
  }
  if (!REPO_PART.test(repo)) {
    fields.repo_name = 'Enter a valid GitHub repository name.'
  }
  if (Object.keys(fields).length > 0) {
    return apiError('Check the highlighted fields.', 400, { code: 'invalid_fields', fields })
  }

  const github = await requireGitHubToken(supabase)
  if (!github.ok) return github.response

  // Check the repository before saving, so a wrong name gives a clear message.
  try {
    const info = await verifyRepo({ owner, repo }, github.token)
    if (!info.canPush) {
      return apiError(
        `Your GitHub account can read ${owner}/${repo}, but it can not push. Pick a repository with write access.`,
        403,
        { code: 'repo_no_write', fields: { repo_name: 'No write access to this repository.' } }
      )
    }
  } catch (cause) {
    const gh = toGitHubErrorPayload(cause)
    return apiError(gh.message, gh.status, {
      code: gh.code,
      fields: { repo_name: gh.message }
    })
  }

  const { data, error } = await supabase.rpc('create_team', {
    p_name: teamName,
    p_repo_owner: owner,
    p_repo_name: repo
  })

  if (error) {
    const code = error.message.trim()
    const status = code.startsWith('invalid') ? 400 : 500
    return apiError(errorMessage(code), status, { code: code || 'create_team_failed' })
  }

  const team = data as TeamRow | null
  if (!team) {
    return apiError('Could not create the team.', 500, { code: 'create_team_failed' })
  }

  return NextResponse.json({ team }, { status: 201 })
}
