import type { ActivityType } from '@/lib/types'
import type { DashboardActivity } from '@/lib/dashboard'

export const ACTIVITY_COLORS: Record<ActivityType, string> = {
  online: '#34d399',
  offline: '#64748b',
  working: '#34d399',
  submitted: '#fbbf24',
  approved: '#34d399',
  merged: '#34d399',
  rejected: '#f87171',
  comment: '#a78bfa'
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function taskTitle(meta: Record<string, unknown> | null): string | null {
  const value = meta?.task_title
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

/** Human sentence for an activity event (without the actor name). */
export function activitySentence(event: DashboardActivity): string {
  const meta = asRecord(event.metadata)
  const title = taskTitle(meta)
  const prNumber = typeof meta?.pr_number === 'number' ? meta.pr_number : null

  switch (event.type) {
    case 'online':
      return meta?.source === 'login' ? 'signed in with GitHub' : 'came online'
    case 'offline':
      return 'went offline'
    case 'working':
      return title ? `started working on “${title}”` : 'started working'
    case 'submitted':
      return title ? `submitted “${title}” for review` : 'submitted work for review'
    case 'approved':
      return title ? `approved “${title}”` : 'approved a submission'
    case 'merged':
      return title
        ? `merged “${title}” into main${prNumber ? ` (PR #${prNumber})` : ''}`
        : `merged pull request${prNumber ? ` #${prNumber}` : ''} into main`
    case 'rejected':
      return title ? `requested changes on “${title}”` : 'requested changes'
    case 'comment':
      return title ? `commented on “${title}”` : 'left a comment'
    default:
      return 'updated the team'
  }
}

/** Optional note left with a review decision. */
export function activityNote(event: DashboardActivity): string | null {
  const meta = asRecord(event.metadata)
  const note = meta?.note
  return typeof note === 'string' && note.trim().length > 0 ? note.trim() : null
}

export function activityTypeLabel(type: ActivityType): string {
  switch (type) {
    case 'online':
      return 'Online'
    case 'offline':
      return 'Offline'
    case 'working':
      return 'Working'
    case 'submitted':
      return 'Submission'
    case 'approved':
      return 'Approved'
    case 'merged':
      return 'Merged'
    case 'rejected':
      return 'Changes requested'
    case 'comment':
      return 'Comment'
  }
}
