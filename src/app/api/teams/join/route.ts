import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'

function errorMessage(code: string): string {
  switch (code) {
    case 'not_authenticated':
      return 'You must sign in first.'
    case 'invalid_invite_code':
      return 'That invite code is not valid. Check the code and try again.'
    case 'already_in_team':
      return 'You are already in a team.'
    case 'team_full':
      return 'This team already has 4 members.'
    case 'module_taken':
      return 'That module is already assigned to another member.'
    case 'invalid_module':
      return 'Pick one of: database, uiux, api, prototype.'
    default:
      return 'Could not join the team. Please try again.'
  }
}

export async function POST(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response

  const { invite_code, module } = parsed.body
  const code = typeof invite_code === 'string' ? invite_code.trim().toUpperCase() : ''
  const moduleValue = typeof module === 'string' && module.length > 0 ? module.trim() : null

  if (code.length < 4) {
    return apiError('Enter the invite code from your team lead.', 400, { code: 'invalid_invite_code' })
  }

  const { data, error } = await supabase.rpc('join_team_by_code', {
    p_invite_code: code,
    p_module: moduleValue
  })

  if (error) {
    const code_ = error.message.trim()
    const status =
      code_ === 'already_in_team'
        ? 409
        : code_ === 'team_full'
          ? 409
          : code_ === 'module_taken'
            ? 409
            : code_ === 'invalid_invite_code' || code_ === 'invalid_module'
              ? 400
              : 500
    return apiError(errorMessage(code_), status, { code: code_ || 'join_team_failed' })
  }

  return NextResponse.json({ team_id: data }, { status: 201 })
}
