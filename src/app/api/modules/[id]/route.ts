import { NextResponse } from 'next/server'
import { apiError, requireUser } from '@/lib/api'

export async function DELETE(request: Request, context: { params: { id: string } }) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, user } = auth

  const { data: module } = await supabase
    .from('team_modules')
    .select('id, team_id, key, name')
    .eq('id', context.params.id)
    .maybeSingle()

  if (!module) {
    return apiError('Module not found.', 404, { code: 'module_not_found' })
  }

  const { data: membership } = await supabase
    .from('team_members')
    .select('role')
    .eq('user_id', user.id)
    .eq('team_id', module.team_id)
    .maybeSingle()

  if (!membership) {
    return apiError('You are not a member of this team.', 403, { code: 'not_team_member' })
  }
  if (membership.role !== 'lead') {
    return apiError('Only the team lead can remove modules.', 403, { code: 'not_lead' })
  }

  const url = new URL(request.url)
  const force = url.searchParams.get('force') === 'true'

  // Get task IDs for this module.
  const { data: moduleTasks, error: tasksLookupError } = await supabase
    .from('tasks')
    .select('id')
    .eq('team_id', module.team_id)
    .eq('module', module.key)

  if (tasksLookupError) {
    return apiError(`Could not read the module tasks: ${tasksLookupError.message}`, 500, {
      code: 'module_tasks_lookup_failed'
    })
  }

  const taskIds = (moduleTasks ?? []).map((t) => t.id)
  const taskCount = taskIds.length

  // Count submissions for those tasks.
  let submissionCount = 0
  if (taskIds.length > 0) {
    const { count, error: countError } = await supabase
      .from('submissions')
      .select('id', { count: 'exact', head: true })
      .in('task_id', taskIds)
    if (countError) {
      return apiError(`Could not read the module submissions: ${countError.message}`, 500, {
        code: 'module_submissions_lookup_failed'
      })
    }
    submissionCount = count ?? 0
  }

  if ((taskCount > 0 || submissionCount > 0) && !force) {
    const parts: string[] = []
    if (taskCount > 0) parts.push(`${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}`)
    if (submissionCount > 0)
      parts.push(`${submissionCount} ${submissionCount === 1 ? 'submission' : 'submissions'}`)
    return apiError(
      `“${module.name}” still has ${parts.join(' and ')}. Delete them first, or remove the module with all its tasks.`,
      409,
      { code: 'module_has_tasks', tasks: taskCount, submissions: submissionCount }
    )
  }

  if (force && taskIds.length > 0) {
    // Delete submissions first (they reference tasks), then tasks.
    // Stop on any error so no task is left behind without its module.
    const { error: submissionsError } = await supabase
      .from('submissions')
      .delete()
      .in('task_id', taskIds)
    if (submissionsError) {
      return apiError(`Could not remove the module submissions: ${submissionsError.message}`, 500, {
        code: 'module_submissions_delete_failed'
      })
    }

    const { error: tasksError } = await supabase.from('tasks').delete().in('id', taskIds)
    if (tasksError) {
      return apiError(`Could not remove the module tasks: ${tasksError.message}`, 500, {
        code: 'module_tasks_delete_failed'
      })
    }
  }

  // Final guard: never remove the module while a task still uses its key.
  const { count: remainingTasks, error: verifyError } = await supabase
    .from('tasks')
    .select('id', { count: 'exact', head: true })
    .eq('team_id', module.team_id)
    .eq('module', module.key)
  if (verifyError) {
    return apiError(`Could not verify the module tasks: ${verifyError.message}`, 500, {
      code: 'module_tasks_verify_failed'
    })
  }
  if ((remainingTasks ?? 0) > 0) {
    return apiError(
      `“${module.name}” still has ${remainingTasks} task${remainingTasks === 1 ? '' : 's'}. The module was not removed.`,
      409,
      { code: 'module_still_has_tasks', tasks: remainingTasks ?? 0 }
    )
  }

  // Release the member who owned this module.
  const { error: releaseError } = await supabase
    .from('team_members')
    .update({ module: null, branch_name: null })
    .eq('team_id', module.team_id)
    .eq('module', module.key)
  if (releaseError) {
    return apiError(`Could not release the module owner: ${releaseError.message}`, 500, {
      code: 'module_owner_release_failed'
    })
  }

  const { error } = await supabase.from('team_modules').delete().eq('id', module.id)
  if (error) {
    return apiError(`Could not remove the module: ${error.message}`, 500, {
      code: 'module_delete_failed'
    })
  }

  return NextResponse.json({ deleted: module.id, tasksRemoved: force ? taskCount : 0 })
}