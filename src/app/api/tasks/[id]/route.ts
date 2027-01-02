import { NextResponse } from 'next/server'
import { apiError, readJson, requireUser } from '@/lib/api'
import { isTaskStatus } from '@/lib/canvas'
import type { Task } from '@/lib/types'

type TaskUpdate = {
  status?: Task['status']
  title?: string
  description?: string | null
}

export async function PATCH(request: Request, context: { params: { id: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const parsed = await readJson(request)
  if (!parsed.ok) return parsed.response

  const { status, title, description } = parsed.body

  const { data: task } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', context.params.id)
    .maybeSingle()

  if (!task) {
    return apiError('Task not found.', 404, { code: 'task_not_found' })
  }

  const { data: membership } = await supabase
    .from('team_members')
    .select('team_id, role, module')
    .eq('user_id', user.id)
    .eq('team_id', task.team_id)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }

  const isLead = membership.role === 'lead'
  const ownsModule =
    membership.module === task.module &&
    (task.assigned_to === null || task.assigned_to === user.id)

  if (!isLead && !ownsModule) {
    return apiError('You can only update tasks for your assigned module.', 403, {
      code: 'forbidden'
    })
  }

  const updates: TaskUpdate = {}

  if (status !== undefined) {
    if (!isTaskStatus(status)) {
      return apiError(
        'Invalid task status. Use todo, in_progress, submitted, approved or changes_requested.',
        400,
        { code: 'invalid_status', field: 'status' }
      )
    }
    updates.status = status
  }

  if (title !== undefined) {
    if (!isLead) {
      return apiError('Only the team lead can rename tasks.', 403, { code: 'not_lead' })
    }
    const nextTitle = typeof title === 'string' ? title.trim() : ''
    if (nextTitle.length < 3 || nextTitle.length > 120) {
      return apiError('Task title must be 3–120 characters.', 400, {
        code: 'invalid_title',
        field: 'title'
      })
    }
    updates.title = nextTitle
  }

  if (description !== undefined) {
    if (!isLead) {
      return apiError('Only the team lead can edit task descriptions.', 403, {
        code: 'not_lead'
      })
    }
    if (description !== null && typeof description !== 'string') {
      return apiError('Description must be text.', 400, {
        code: 'invalid_description',
        field: 'description'
      })
    }
    const nextDescription = typeof description === 'string' ? description.trim() : ''
    if (nextDescription.length > 2000) {
      return apiError('Task description must be 2000 characters or fewer.', 400, {
        code: 'invalid_description',
        field: 'description'
      })
    }
    updates.description = nextDescription || null
  }

  if (Object.keys(updates).length === 0) {
    return apiError('Nothing to update. Send status, title or description.', 400, {
      code: 'empty_update'
    })
  }

  const { data: updated, error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', task.id)
    .select('*')
    .single()

  if (error || !updated) {
    return apiError(`Could not update the task: ${error?.message ?? 'unknown error'}`, 500, {
      code: 'task_update_failed'
    })
  }

  return NextResponse.json({ task: updated })
}

export async function DELETE(_request: Request, context: { params: { id: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const { data: task } = await supabase
    .from('tasks')
    .select('id, team_id, title')
    .eq('id', context.params.id)
    .maybeSingle()

  if (!task) {
    return apiError('Task not found.', 404, { code: 'task_not_found' })
  }

  const { data: membership } = await supabase
    .from('team_members')
    .select('role')
    .eq('user_id', user.id)
    .eq('team_id', task.team_id)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }
  if (membership.role !== 'lead') {
    return apiError('Only the team lead can delete tasks.', 403, { code: 'not_lead' })
  }

  // Remove submissions first (and their AI reports / integration runs via cascade)
  // so no orphan rows remain even if the database cascade is not available.
  const { error: submissionsError } = await supabase
    .from('submissions')
    .delete()
    .eq('task_id', task.id)
  if (submissionsError) {
    return apiError(`Could not delete the task submissions: ${submissionsError.message}`, 500, {
      code: 'task_submissions_delete_failed'
    })
  }

  const { error } = await supabase.from('tasks').delete().eq('id', task.id)
  if (error) {
    return apiError(`Could not delete the task: ${error.message}`, 500, {
      code: 'task_delete_failed'
    })
  }

  return NextResponse.json({ deleted: task.id })
}
