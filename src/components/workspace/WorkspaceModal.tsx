'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Modal } from '@/components/ui/Modal'
import { RelativeTime } from '@/components/RelativeTime'
import { ModuleGlyph } from '@/components/dashboard/ModuleGlyph'
import {
  SUBMISSION_STATUS_META,
  TASK_STATUS_META
} from '@/lib/canvas'
import type { Capabilities, DashboardData, DashboardSubmission } from '@/lib/dashboard'
import { findModule, moduleBranch, type ModuleKey, type Task } from '@/lib/types'
import {
  defaultFilePath,
  languageForPath,
  starterContent,
  validateFilePath
} from '@/lib/workspace'
import { CodeEditor } from './CodeEditor'

export type SubmitOutcome = {
  submissionId: string
  module: ModuleKey
  taskTitle: string
  aiStatus: 'pending' | 'skipped'
}

export type AiFinishedOutcome =
  | { status: 'done'; runStatus: 'completed' | 'needs_human_decision' }
  | { status: 'error'; message: string }

type Draft = { path: string; content: string }

/** Presence returns to "online" when the editor has no focus or typing for this long. */
const WORKING_IDLE_MS = 25_000

function draftKey(taskId: string): string {
  return `codeorbit:draft:${taskId}`
}

function readDraft(taskId: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(draftKey(taskId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Draft>
    if (typeof parsed.path === 'string' && typeof parsed.content === 'string') {
      return { path: parsed.path, content: parsed.content }
    }
  } catch {
    // Ignore unreadable drafts.
  }
  return null
}

function writeDraft(taskId: string, draft: Draft): void {
  try {
    window.localStorage.setItem(draftKey(taskId), JSON.stringify(draft))
  } catch {
    // Draft persistence is optional.
  }
}

function pickInitialTask(tasks: Task[]): string | null {
  const order: Task['status'][] = [
    'in_progress',
    'changes_requested',
    'todo',
    'submitted',
    'approved'
  ]
  for (const status of order) {
    const match = tasks.find((task) => task.status === status)
    if (match) return match.id
  }
  return tasks[0]?.id ?? null
}

function latestForTask(
  submissions: DashboardSubmission[],
  taskId: string
): DashboardSubmission | null {
  return (
    [...submissions]
      .filter((submission) => submission.task_id === taskId)
      .sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )[0] ?? null
  )
}

type WorkspaceModalProps = {
  module: ModuleKey
  data: DashboardData
  capabilities: Capabilities
  onClose: () => void
  onRefresh: () => void
  onWorkingChange: (context: { taskId: string; taskTitle: string; module: ModuleKey } | null) => void
  onSubmitted: (outcome: SubmitOutcome) => void
  onAiFinished: (outcome: AiFinishedOutcome, submissionId: string) => void
}

export function WorkspaceModal({
  module,
  data,
  capabilities,
  onClose,
  onRefresh,
  onWorkingChange,
  onSubmitted,
  onAiFinished
}: WorkspaceModalProps) {
  const moduleMeta = findModule(data.modules, module) ?? {
    key: module,
    name: module,
    color: '#94a3b8'
  }
  const meta = { label: moduleMeta.name, branch: moduleBranch(module), color: moduleMeta.color }
  const { currentUser, currentMembership, tasks, submissions, members } = data

  const owner = members.find((member) => member.module === module) ?? null

  const moduleTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.module === module)
        .sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        ),
    [tasks, module]
  )

  const [activeTaskId, setActiveTaskId] = useState<string | null>(() =>
    pickInitialTask(moduleTasks)
  )
  const [draftTaskId, setDraftTaskId] = useState<string | null>(null)
  const [path, setPath] = useState('')
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitHint, setSubmitHint] = useState<string | null>(null)

  const [showTaskForm, setShowTaskForm] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [creating, setCreating] = useState(false)
  const [taskError, setTaskError] = useState<string | null>(null)

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [taskMenuId, setTaskMenuId] = useState<string | null>(null)

  const autoStartedRef = useRef<Set<string>>(new Set())

  const activeTask = moduleTasks.find((task) => task.id === activeTaskId) ?? null
  const isModuleOwner = currentMembership.module === module
  const canEditCode =
    Boolean(activeTask) &&
    isModuleOwner &&
    activeTask?.status !== 'approved' &&
    (activeTask?.assigned_to === null || activeTask?.assigned_to === currentUser.id)

  // Keep a valid selection while tasks change.
  useEffect(() => {
    setActiveTaskId((current) =>
      current && moduleTasks.some((task) => task.id === current)
        ? current
        : pickInitialTask(moduleTasks)
    )
  }, [moduleTasks])

  // Load the saved draft (or a starter file) when the selected task changes.
  useEffect(() => {
    if (!activeTaskId) {
      setDraftTaskId(null)
      setPath('')
      setContent('')
      return
    }
    const task = moduleTasks.find((item) => item.id === activeTaskId)
    const saved = readDraft(activeTaskId)
    if (saved) {
      setPath(saved.path)
      setContent(saved.content)
    } else {
      setPath(defaultFilePath(module))
      setContent(starterContent(module, task?.title ?? 'Task'))
    }
    setDraftTaskId(activeTaskId)
    setSubmitError(null)
    setSubmitHint(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTaskId, module])

  // Autosave the draft in the browser.
  useEffect(() => {
    if (!draftTaskId) return
    const timer = window.setTimeout(() => {
      writeDraft(draftTaskId, { path, content })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [draftTaskId, path, content])

  // Presence: "working" while the module owner focuses or types in the editor.
  // Blur, 25 s without typing, a task switch or closing the modal clears it.
  const workingContext = useMemo(() => {
    const task = moduleTasks.find((item) => item.id === activeTaskId)
    return task ? { taskId: task.id, taskTitle: task.title, module } : null
  }, [activeTaskId, module, moduleTasks])
  const workingContextRef = useRef(workingContext)
  const workingActiveRef = useRef(false)
  const workingTimerRef = useRef<number | null>(null)

  useEffect(() => {
    workingContextRef.current = workingContext
  }, [workingContext])

  const stopWorking = useCallback(() => {
    if (workingTimerRef.current) {
      window.clearTimeout(workingTimerRef.current)
      workingTimerRef.current = null
    }
    if (workingActiveRef.current) {
      workingActiveRef.current = false
      onWorkingChange(null)
    }
  }, [onWorkingChange])

  const markEditorActivity = useCallback(() => {
    const context = workingContextRef.current
    if (!context) return
    if (!workingActiveRef.current) {
      workingActiveRef.current = true
      onWorkingChange(context)
    }
    if (workingTimerRef.current) window.clearTimeout(workingTimerRef.current)
    workingTimerRef.current = window.setTimeout(() => {
      workingTimerRef.current = null
      workingActiveRef.current = false
      onWorkingChange(null)
    }, WORKING_IDLE_MS)
  }, [onWorkingChange])

  // Clear presence when the modal closes or the selected task changes.
  useEffect(() => stopWorking, [stopWorking, activeTaskId, module])

  // Move a todo task to in_progress when its owner opens it.
  useEffect(() => {
    if (!activeTaskId || !canEditCode) return
    const task = moduleTasks.find((item) => item.id === activeTaskId)
    if (!task || task.status !== 'todo' || autoStartedRef.current.has(task.id)) return
    autoStartedRef.current.add(task.id)
    void (async () => {
      try {
        const response = await fetch(`/api/tasks/${task.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'in_progress' })
        })
        if (response.ok) onRefresh()
      } catch {
        // The task stays in todo; submission still works.
      }
    })()
  }, [activeTaskId, canEditCode, moduleTasks, onRefresh])

  const latest = activeTask ? latestForTask(submissions, activeTask.id) : null
  const latestMeta = latest ? SUBMISSION_STATUS_META[latest.status] : null
  const language = languageForPath(path)
  const hasActiveSubmission =
    latest !== null &&
    ['pending', 'ai_checking', 'ai_passed', 'ai_flagged'].includes(latest.status)

  async function handleSubmit() {
    if (!activeTask || submitting) return
    setSubmitError(null)
    setSubmitHint(null)

    const trimmedPath = path.trim().replace(/^\/+/, '')
    const pathError = validateFilePath(trimmedPath)
    if (pathError) {
      setSubmitError(pathError)
      return
    }
    if (content.trim().length === 0) {
      setSubmitError('Write some code before you submit.')
      return
    }
    if (content.length > 200_000) {
      setSubmitError('The file is too large. Keep it under 200,000 characters.')
      return
    }
    if (hasActiveSubmission) {
      setSubmitError('This task already has a submission waiting for review.')
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_id: activeTask.id,
          files: [{ path: trimmedPath, content }]
        })
      })
      const payload = (await response.json().catch(() => ({}))) as {
        submission?: { id: string; status?: string }
        ai?: { status?: 'pending' | 'skipped' }
        error?: string
        hint?: string
      }

      if (!response.ok || !payload.submission) {
        setSubmitError(
          typeof payload.error === 'string'
            ? payload.error
            : 'Could not submit the work. Try again.'
        )
        if (typeof payload.hint === 'string') setSubmitHint(payload.hint)
        return
      }

      writeDraft(activeTask.id, { path: trimmedPath, content })
      const submissionId = payload.submission.id
      const aiStatus: 'pending' | 'skipped' =
        payload.ai?.status === 'pending' ? 'pending' : 'skipped'

      onSubmitted({
        submissionId,
        module,
        taskTitle: activeTask.title,
        aiStatus
      })

      if (aiStatus === 'pending') {
        void (async () => {
          try {
            const aiResponse = await fetch('/api/ai/integrate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ submission_id: submissionId })
            })
            const aiPayload = (await aiResponse.json().catch(() => ({}))) as {
              run?: { status?: string }
              error?: string
              code?: string
            }
            if (!aiResponse.ok) {
              // The lead already merged or rejected while the AI was running.
              if (!(aiResponse.status === 409 && aiPayload.code === 'submission_changed')) {
                onAiFinished(
                  {
                    status: 'error',
                    message:
                      typeof aiPayload.error === 'string'
                        ? aiPayload.error
                        : 'AI integration failed.'
                  },
                  submissionId
                )
              }
            } else {
              const runStatus =
                aiPayload.run?.status === 'needs_human_decision'
                  ? 'needs_human_decision'
                  : 'completed'
              onAiFinished({ status: 'done', runStatus }, submissionId)
            }
          } catch {
            onAiFinished(
              { status: 'error', message: 'AI integration could not reach the server.' },
              submissionId
            )
          }
          onRefresh()
        })()
      }
    } catch {
      setSubmitError('Network error. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  function startEditTask(task: Task) {
    setEditingTaskId(task.id)
    setEditTitle(task.title)
    setEditDescription(task.description ?? '')
    setEditError(null)
    setConfirmDeleteId(null)
    setShowTaskForm(false)
  }

  async function handleEditTask(event: FormEvent, taskId: string) {
    event.preventDefault()
    if (savingEdit) return
    setEditError(null)
    const title = editTitle.trim()
    if (title.length < 3) {
      setEditError('Task title must be at least 3 characters.')
      return
    }
    setSavingEdit(true)
    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description: editDescription })
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setEditError(
          typeof payload.error === 'string' ? payload.error : 'Could not update the task.'
        )
        return
      }
      setEditingTaskId(null)
      onRefresh()
    } catch {
      setEditError('Network error. Try again.')
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDeleteTask(task: Task) {
    if (deletingId) return
    setDeletingId(task.id)
    setTaskError(null)
    try {
      const response = await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setTaskError(
          typeof payload.error === 'string' ? payload.error : 'Could not delete the task.'
        )
        return
      }
      setConfirmDeleteId(null)
      if (editingTaskId === task.id) setEditingTaskId(null)
      if (activeTaskId === task.id) setActiveTaskId(null)
      onRefresh()
    } catch {
      setTaskError('Network error. Try again.')
    } finally {
      setDeletingId(null)
    }
  }

  async function handleCreateTask(event: FormEvent) {
    event.preventDefault()
    setTaskError(null)
    const title = newTitle.trim()
    if (title.length < 3) {
      setTaskError('Task title must be at least 3 characters.')
      return
    }
    setCreating(true)
    try {
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          team_id: data.team.id,
          module,
          title,
          description: newDescription
        })
      })
      const payload = (await response.json().catch(() => ({}))) as {
        task?: Task
        error?: string
      }
      if (!response.ok || !payload.task) {
        setTaskError(
          typeof payload.error === 'string' ? payload.error : 'Could not create the task.'
        )
        return
      }
      setNewTitle('')
      setNewDescription('')
      setShowTaskForm(false)
      setActiveTaskId(payload.task.id)
      onRefresh()
    } catch {
      setTaskError('Network error. Try again.')
    } finally {
      setCreating(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      locked={submitting}
      title={`${meta.label} workspace`}
      subtitle={`${meta.branch} · ${owner ? `@${owner.username ?? 'member'}` : 'no owner yet'}`}
      icon={
        <span
          className="flex h-8 w-8 items-center justify-center rounded-xl border"
          style={{
            borderColor: `${meta.color}40`,
            backgroundColor: `${meta.color}14`,
            color: meta.color
          }}
        >
          <ModuleGlyph module={module} className="h-4 w-4" />
        </span>
      }
      widthClass="max-w-6xl"
    >
      <div className="flex min-h-[560px] flex-col md:h-[78vh] md:flex-row">
        {/* Task column */}
        <div className="flex shrink-0 flex-col border-b border-white/[0.06] md:w-[290px] md:border-b-0 md:border-r">
          <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Tasks · {moduleTasks.length}
            </p>
            {currentMembership.role === 'lead' && (
              <button
                type="button"
                onClick={() => setShowTaskForm((open) => !open)}
                className="rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent-soft transition hover:bg-accent/25 hover:text-white"
              >
                {showTaskForm ? 'Cancel' : '+ New task'}
              </button>
            )}
          </div>

          {showTaskForm && currentMembership.role === 'lead' && (
            <form
              onSubmit={handleCreateTask}
              className="mx-4 mb-3 space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3"
            >
              <input
                type="text"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Task title"
                maxLength={120}
                className="w-full rounded-lg border border-white/10 bg-ink-950 px-2.5 py-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-accent/60"
                autoFocus
              />
              <textarea
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                placeholder="Details for the module owner (optional)"
                rows={3}
                maxLength={2000}
                className="w-full resize-none rounded-lg border border-white/10 bg-ink-950 px-2.5 py-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-accent/60"
              />
              {taskError && <p className="text-[11px] text-status-red">{taskError}</p>}
              <button
                type="submit"
                disabled={creating}
                className="w-full rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white transition hover:bg-accent-bright disabled:opacity-60"
              >
                {creating ? 'Creating…' : 'Create task'}
              </button>
              {!owner && (
                <p className="text-[10px] leading-relaxed text-slate-500">
                  This module has no owner yet. Assign it in Team so a member can pick up the task.
                </p>
              )}
            </form>
          )}

          {taskError && !showTaskForm && (
            <p className="mx-4 mb-2 text-[11px] text-status-red">{taskError}</p>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
            {moduleTasks.length === 0 ? (
              <div className="mx-1 mt-2 rounded-xl border border-dashed border-white/10 px-3 py-6 text-center">
                <p className="text-xs text-slate-400">No tasks yet.</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  {currentMembership.role === 'lead'
                    ? 'Create the first task with “+ New task”.'
                    : 'Your team lead creates tasks for this module.'}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {moduleTasks.map((task) => {
                  const statusMeta = TASK_STATUS_META[task.status]
                  const isActive = task.id === activeTaskId

                  if (editingTaskId === task.id) {
                    return (
                      <li key={task.id}>
                        <form
                          onSubmit={(event) => handleEditTask(event, task.id)}
                          className="space-y-2 rounded-xl border border-accent/30 bg-white/[0.03] p-3"
                        >
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(event) => setEditTitle(event.target.value)}
                            placeholder="Task title"
                            aria-label="Task title"
                            maxLength={120}
                            autoFocus
                            disabled={savingEdit}
                            className="w-full rounded-lg border border-white/10 bg-ink-950 px-2.5 py-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-accent/60 disabled:opacity-60"
                          />
                          <textarea
                            value={editDescription}
                            onChange={(event) => setEditDescription(event.target.value)}
                            placeholder="Task details (optional)"
                            aria-label="Task details"
                            rows={3}
                            maxLength={2000}
                            disabled={savingEdit}
                            className="w-full resize-none rounded-lg border border-white/10 bg-ink-950 px-2.5 py-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-accent/60 disabled:opacity-60"
                          />
                          {editError && <p className="text-[11px] text-status-red">{editError}</p>}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="submit"
                              disabled={savingEdit}
                              className="flex-1 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-accent-bright disabled:opacity-60"
                            >
                              {savingEdit ? 'Saving…' : 'Save changes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTaskId(null)}
                              disabled={savingEdit}
                              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-white/20 hover:text-white disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      </li>
                    )
                  }

                  return (
                    <li key={task.id}>
                      <div
                        className={`rounded-xl border transition ${
                          isActive
                            ? 'border-white/20 bg-white/[0.06]'
                            : 'border-transparent hover:border-white/10 hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-start gap-1">
                          <button
                            type="button"
                            onClick={() => setActiveTaskId(task.id)}
                            className="min-w-0 flex-1 rounded-xl px-3 py-2.5 text-left"
                          >
                            <p className="truncate text-xs font-medium text-white">{task.title}</p>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <span
                                className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium"
                                style={{
                                  borderColor: statusMeta.border,
                                  backgroundColor: statusMeta.bg,
                                  color: statusMeta.color
                                }}
                              >
                                <span
                                  className="h-1 w-1 rounded-full"
                                  style={{ backgroundColor: statusMeta.color }}
                                />
                                {statusMeta.label}
                              </span>
                              <span className="text-[10px] text-slate-600">
                                <RelativeTime iso={task.created_at} />
                              </span>
                            </div>
                          </button>

                          {currentMembership.role === 'lead' && (
                            <div className="relative shrink-0 py-1.5 pr-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setTaskMenuId((current) => (current === task.id ? null : task.id))
                                }
                                title={`Options for ${task.title}`}
                                aria-label={`Options for ${task.title}`}
                                aria-haspopup="menu"
                                aria-expanded={taskMenuId === task.id}
                                className="rounded-md p-1 text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
                              >
                                <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                                  <circle cx="5" cy="12" r="1.7" />
                                  <circle cx="12" cy="12" r="1.7" />
                                  <circle cx="19" cy="12" r="1.7" />
                                </svg>
                              </button>

                              {taskMenuId === task.id && (
                                <div
                                  role="menu"
                                  className="absolute right-0 top-full z-30 mt-1 w-36 overflow-hidden rounded-xl border border-white/10 bg-ink-900/95 py-1 shadow-2xl"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setTaskMenuId(null)
                                      startEditTask(task)
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] text-slate-200 transition hover:bg-white/[0.06] hover:text-white"
                                  >
                                    <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                                      <path
                                        d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"
                                        stroke="currentColor"
                                        strokeWidth="1.7"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                    Edit task
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setTaskMenuId(null)
                                      setShowTaskForm(false)
                                      setConfirmDeleteId(task.id)
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] text-status-red transition hover:bg-status-red/10"
                                  >
                                    <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                                      <path
                                        d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"
                                        stroke="currentColor"
                                        strokeWidth="1.7"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                    Delete task
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {confirmDeleteId === task.id && (
                          <div className="border-t border-white/[0.06] px-3 py-2">
                            <p className="text-[11px] leading-relaxed text-slate-400">
                              Delete “{task.title}”? Its submissions and AI reports are removed too.
                            </p>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task)}
                                disabled={deletingId === task.id}
                                className="rounded-lg border border-status-red/40 bg-status-red/10 px-2.5 py-1 text-[11px] font-semibold text-status-red transition hover:bg-status-red/20 disabled:opacity-60"
                              >
                                {deletingId === task.id ? 'Deleting…' : 'Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={deletingId === task.id}
                                className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-white/20 hover:text-white disabled:opacity-60"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Editor column */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {!activeTask ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <span
                className="flex h-12 w-12 items-center justify-center rounded-2xl border"
                style={{
                  borderColor: `${meta.color}40`,
                  backgroundColor: `${meta.color}14`,
                  color: meta.color
                }}
              >
                <ModuleGlyph module={module} className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-white">
                {moduleTasks.length === 0 ? 'No task selected' : 'Pick a task'}
              </h3>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
                {moduleTasks.length === 0
                  ? currentMembership.role === 'lead'
                    ? 'Create a task for this module from the task column.'
                    : 'This module has no tasks yet. Ask your team lead to create one.'
                  : 'Select a task from the list to open its code draft and submit work.'}
              </p>
            </div>
          ) : (
            <>
              <div className="shrink-0 border-b border-white/[0.06] px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white">{activeTask.title}</h3>
                    {activeTask.description && (
                      <p className="mt-1 max-w-2xl whitespace-pre-line text-xs leading-relaxed text-slate-400">
                        {activeTask.description}
                      </p>
                    )}
                  </div>
                  <span
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      borderColor: TASK_STATUS_META[activeTask.status].border,
                      backgroundColor: TASK_STATUS_META[activeTask.status].bg,
                      color: TASK_STATUS_META[activeTask.status].color
                    }}
                  >
                    {TASK_STATUS_META[activeTask.status].label}
                  </span>
                </div>

                {latest && latestMeta && (
                  <div
                    className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 text-[11px]"
                    style={{
                      borderColor: `${latestMeta.color}33`,
                      backgroundColor: `${latestMeta.color}12`,
                      color: latestMeta.color
                    }}
                  >
                    <span className="font-semibold">
                      {latest.status === 'rejected'
                        ? 'Changes requested — update the code and submit again.'
                        : `Latest submission: ${latestMeta.label}`}
                    </span>
                    {latest.pr_url && (
                      <a
                        href={latest.pr_url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline decoration-current/40 underline-offset-2"
                      >
                        PR #{latest.pr_number}
                      </a>
                    )}
                  </div>
                )}
              </div>

              {canEditCode ? (
                <>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.06] px-4 py-2.5">
                    <label className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        File
                      </span>
                      <input
                        type="text"
                        value={path}
                        onChange={(event) => setPath(event.target.value)}
                        spellCheck={false}
                        autoComplete="off"
                        placeholder="src/feature/file.ts"
                        disabled={submitting}
                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-950 px-2.5 py-1.5 font-mono text-xs text-slate-200 outline-none placeholder:text-slate-600 focus:border-accent/60 disabled:opacity-60"
                      />
                    </label>
                    <span className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[10px] text-slate-400">
                      {language}
                    </span>
                  </div>

                  <div className="h-[320px] min-h-0 md:h-auto md:flex-1">
                    <CodeEditor
                      value={content}
                      onChange={(value) => {
                        setContent(value)
                        markEditorActivity()
                      }}
                      language={language}
                      path={`${activeTask.id}/${path}`}
                      onFocus={markEditorActivity}
                      onBlur={stopWorking}
                    />
                  </div>

                  <div className="shrink-0 border-t border-white/[0.06] bg-ink-900/80 px-4 py-3">
                    {(submitError || submitHint) && (
                      <div
                        role="alert"
                        className="mb-2.5 rounded-xl border border-status-red/25 bg-status-red/10 px-3 py-2 text-xs text-status-red"
                      >
                        <p>{submitError}</p>
                        {submitHint && <p className="mt-0.5 text-[11px] opacity-80">{submitHint}</p>}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[11px] text-slate-500">
                        {submitting
                          ? 'Creating branch, committing files, opening PR and starting AI integration…'
                          : capabilities.github
                            ? `Submitting opens a PR on ${meta.branch} and starts the AI integration agent.`
                            : 'Your GitHub sign in is missing. Sign in with GitHub again before submitting.'}
                      </p>
                      <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={submitting || hasActiveSubmission}
                        className="btn-primary !px-4 !py-2.5 text-xs"
                      >
                        {submitting ? (
                          <>
                            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                            Submitting…
                          </>
                        ) : hasActiveSubmission ? (
                          'Waiting for review'
                        ) : (
                          'Submit for review'
                        )}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-slate-400">
                    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                      <path
                        d="M12 15v2m-6 4h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2Zm10-10V7a4 4 0 0 0-8 0v4"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <h4 className="mt-3 text-sm font-semibold text-white">
                    {activeTask.status === 'approved'
                      ? 'This task is merged'
                      : owner
                        ? `Code editing belongs to @${owner.username ?? 'the module owner'}`
                        : 'This module has no owner yet'}
                  </h4>
                  <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
                    {activeTask.status === 'approved'
                      ? 'The pull request is merged into main. Create a new task for more work in this module.'
                      : owner
                        ? currentMembership.role === 'lead'
                          ? 'As team lead you can create tasks and review submissions. Only the module owner writes code here.'
                          : 'Only the member who owns this module can edit the code.'
                        : currentMembership.role === 'lead'
                          ? 'Assign this module to a member in Team. New tasks find the owner automatically.'
                          : 'Ask your team lead to assign this module.'}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
