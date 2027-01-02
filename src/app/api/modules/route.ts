import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import { moduleBranch, moduleColorForName, slugifyModuleName } from '@/lib/types'

const NAME_MIN = 2
const NAME_MAX = 30

export async function POST(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response

  const teamId = typeof parsed.body.team_id === 'string' ? parsed.body.team_id.trim() : ''
  const rawName = typeof parsed.body.name === 'string' ? parsed.body.name.trim().replace(/\s+/g, ' ') : ''

  if (!teamId) {
    return apiError('Missing team_id.', 400, { code: 'invalid_team', field: 'team_id' })
  }
  if (rawName.length < NAME_MIN || rawName.length > NAME_MAX) {
    return apiError(`Module name must be ${NAME_MIN}–${NAME_MAX} characters.`, 400, {
      code: 'invalid_module_name',
      field: 'name'
    })
  }

  const { data: membership } = await supabase
    .from('team_members')
    .select('role')
    .eq('user_id', user.id)
    .eq('team_id', teamId)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }
  if (membership.role !== 'lead') {
    return apiError('Only the team lead can add modules.', 403, { code: 'not_lead' })
  }

  const { data: existing } = await supabase
    .from('team_modules')
    .select('key, name, color')
    .eq('team_id', teamId)

  const modules = existing ?? []
  if (modules.some((item) => item.name.toLowerCase() === rawName.toLowerCase())) {
    return apiError('That module name already exists in this team.', 409, {
      code: 'module_name_taken',
      field: 'name'
    })
  }
  if (modules.length >= 12) {
    return apiError('A team can have at most 12 modules. Remove one first.', 409, {
      code: 'too_many_modules'
    })
  }

  const baseKey = slugifyModuleName(rawName)
  const keys = new Set(modules.map((item) => item.key))
  let key = baseKey
  for (let suffix = 2; keys.has(key); suffix++) {
    key = `${baseKey.slice(0, 27)}-${suffix}`
  }

  const color = moduleColorForName(rawName, modules.map((item) => item.color))

  const { data: created, error } = await supabase
    .from('team_modules')
    .insert({ team_id: teamId, key, name: rawName, color })
    .select('*')
    .single()

  if (error || !created) {
    const code = error?.code === '23505' ? 'module_name_taken' : 'module_create_failed'
    return apiError(
      code === 'module_name_taken'
        ? 'That module name already exists in this team.'
        : `Could not add the module: ${error?.message ?? 'unknown error'}`,
      code === 'module_name_taken' ? 409 : 500,
      { code, field: 'name' }
    )
  }

  return NextResponse.json(
    { module: created, branch: moduleBranch(created.key) },
    { status: 201 }
  )
}
