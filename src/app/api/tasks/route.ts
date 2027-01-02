import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import { isModuleKey } from '@/lib/types'

export async function POST(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response

  const { team_id, module: moduleValue, title, description } = parsed.body
  const teamId = typeof team_id === 'string' ? team_id.trim() : ''
  const moduleKey = typeof moduleValue === 'string' ? moduleValue.trim().toLowerCase() : ''

  if (!teamId) {
    return apiError('Missing team_id.', 400, { code: 'invalid_team', field: 'team_id' })
  }
  if (!isModuleKey(moduleKey)) {
    return apiError('Pick a module from this team.', 400, {
      code: 'invalid_module',
      field: 'module'
    })
  }

  const taskTitle = typeof title === 'string' ? title.trim() : ''
  if (taskTitle.length < 3 || taskTitle.length > 120) {
    return apiError('Task title must be 3–120 characters.', 400, {
      code: 'invalid_title',
      field: 'title'
    })
  }

  const taskDescription = typeof description === 'string' ? description.trim() : ''
  if (taskDescription.length > 2000) {
    return apiError('Task description must be 2000 characters or fewer.', 400, {
      code: 'invalid_description',
      field: 'description'
    })
  }

  const { data: membership } = await supabase
    .from('team_members')
    .select('team_id, role')
    .eq('user_id', user.id)
    .eq('team_id', teamId)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }
  if (membership.role !== 'lead') {
    return apiError('Only the team lead can create tasks.', 403, { code: 'not_lead' })
  }

  const { data: moduleRow } = await supabase
    .from('team_modules')
    .select('id')
    .eq('team_id', teamId)
    .eq('key', moduleKey)
    .maybeSingle()

  if (!moduleRow) {
    return apiError('That module does not exist in this team anymore.', 400, {
      code: 'invalid_module',
      field: 'module'
    })
  }

  // Tasks follow the module owner. Orphan tasks are linked when a module is assigned.
  const { data: owner } = await supabase
    .from('team_members')
    .select('user_id')
    .eq('team_id', teamId)
    .eq('module', moduleKey)
    .limit(1)
    .maybeSingle()

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      team_id: teamId,
      module: moduleKey,
      title: taskTitle,
      description: taskDescription || null,
      status: 'todo',
      assigned_to: owner?.user_id ?? null
    })
    .select('*')
    .single()

  if (error || !task) {
    return apiError(`Could not create the task: ${error?.message ?? 'unknown error'}`, 500, {
      code: 'task_create_failed'
    })
  }

  return NextResponse.json({ task }, { status: 201 })
}
