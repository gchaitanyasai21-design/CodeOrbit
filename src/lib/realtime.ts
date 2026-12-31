import type { ModuleKey } from '@/lib/types'

export type PresenceStatus = 'online' | 'idle' | 'working'

export type PresenceMeta = {
  user_id: string
  username: string
  avatar_url: string | null
  module: ModuleKey | null
  status: PresenceStatus
  current_task: string | null
  current_task_id: string | null
}

export type TeamBroadcast = {
  type: 'submission' | 'review' | 'merge'
  actorId: string
  actorName: string
  module: ModuleKey | null
  taskTitle: string | null
  submissionId: string | null
  decision?: 'approved' | 'rejected'
  note?: string | null
}

export type PresenceStyle = { color: string; label: string; pulse: boolean }

export const PRESENCE_STYLES: Record<PresenceStatus | 'offline', PresenceStyle> = {
  online: { color: '#34d399', label: 'Online', pulse: false },
  idle: { color: '#fbbf24', label: 'Idle', pulse: false },
  working: { color: '#34d399', label: 'Working', pulse: true },
  offline: { color: '#64748b', label: 'Offline', pulse: false }
}

export function teamChannelName(teamId: string): string {
  return `team:${teamId}`
}

const PRESENCE_RANK: Record<PresenceStatus, number> = { working: 3, online: 2, idle: 1 }

/**
 * Collapses presence entries from several tabs into one entry per user.
 * The most active status wins (working > online > idle).
 */
export function aggregatePresence(
  state: Record<string, PresenceMeta[] | undefined>
): Record<string, PresenceMeta> {
  const result: Record<string, PresenceMeta> = {}

  for (const entries of Object.values(state)) {
    if (!Array.isArray(entries)) continue
    for (const entry of entries) {
      if (!entry || typeof entry.user_id !== 'string') continue
      const current = result[entry.user_id]
      if (!current || PRESENCE_RANK[entry.status] > PRESENCE_RANK[current.status]) {
        result[entry.user_id] = entry
      }
    }
  }

  return result
}
