import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import { isModuleKey, MODULE_KEYS } from '@/lib/types'

export async function POST(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response

  const { module: moduleValue, title, description } = parsed.body
  const moduleKey = typeof moduleValue === 'string' ? moduleValue.trim().toLowerCase() : ''

  if (!isModuleKey(moduleKey)) {
    return apiError(`Pick a valid module: ${MODULE_KEYS.join(', ')}.`, 400, {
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
    .limit(1)
    .maybeSingle()

  if (!membership) {
    return apiError('Join a team before creating tasks.', 403, { code: 'not_in_team' })
  }
  if (membership.role !== 'lead') {
    return apiError('Only the team lead can create tasks.', 403, { code: 'not_lead' })
  }

  // Tasks follow the module owner. Orphan tasks are linked when a module is assigned.
  const { data: owner } = await supabase
    .from('team_members')
    .select('user_id')
    .eq('team_id', membership.team_id)
    .eq('module', moduleKey)
    .limit(1)
    .maybeSingle()

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      team_id: membership.team_id,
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
