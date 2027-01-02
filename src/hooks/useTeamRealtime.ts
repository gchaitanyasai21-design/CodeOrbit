'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { isSupabaseConfigured } from '@/lib/env'
import {
  aggregatePresence,
  teamChannelName,
  type PresenceMeta,
  type PresenceStatus,
  type TeamBroadcast
} from '@/lib/realtime'
import { isModuleKey, type ModuleKey } from '@/lib/types'

export type WorkingContext = {
  taskId: string
  taskTitle: string
  module: ModuleKey
}

type TeamRealtimeOptions = {
  teamId: string
  self: {
    id: string
    username: string
    avatar_url: string | null
    module: ModuleKey | null
  }
  onDbChange: () => void
  onBroadcast: (payload: TeamBroadcast) => void
}

export type TeamRealtime = {
  presence: Record<string, PresenceMeta>
  status: PresenceStatus
  connected: boolean
  setWorking: (context: WorkingContext | null) => void
  broadcast: (type: TeamBroadcast['type'], payload: Omit<TeamBroadcast, 'type'>) => void
}

const IDLE_AFTER_MS = 90_000

function asTeamBroadcast(payload: unknown): TeamBroadcast | null {
  if (!payload || typeof payload !== 'object') return null
  const record = payload as Record<string, unknown>

  if (
    record.type !== 'submission' &&
    record.type !== 'review' &&
    record.type !== 'merge'
  ) {
    return null
  }
  if (typeof record.actorId !== 'string') return null

  return {
    type: record.type,
    actorId: record.actorId,
    actorName: typeof record.actorName === 'string' ? record.actorName : 'A teammate',
    module: isModuleKey(record.module) ? record.module : null,
    taskTitle: typeof record.taskTitle === 'string' ? record.taskTitle : null,
    submissionId: typeof record.submissionId === 'string' ? record.submissionId : null,
    decision:
      record.decision === 'approved' || record.decision === 'rejected'
        ? record.decision
        : undefined,
    note: typeof record.note === 'string' ? record.note : null
  }
}

/**
 * One Supabase Realtime channel per team (`team:{teamId}`).
 * - Presence: user_id, username, avatar, module, status (online/idle/working), current task.
 * - Broadcast events: submission, review, merge.
 * - Postgres changes: tasks, submissions, activity_events → onDbChange (debounced by caller).
 */
export function useTeamRealtime({
  teamId,
  self,
  onDbChange,
  onBroadcast
}: TeamRealtimeOptions): TeamRealtime {
  const supabase = useMemo(() => (isSupabaseConfigured() ? createClient() : null), [])
  const [presence, setPresence] = useState<Record<string, PresenceMeta>>({})
  const [status, setStatus] = useState<PresenceStatus>('online')
  const [connected, setConnected] = useState(false)

  const channelRef = useRef<RealtimeChannel | null>(null)
  const selfRef = useRef(self)
  const onDbChangeRef = useRef(onDbChange)
  const onBroadcastRef = useRef(onBroadcast)
  const workingRef = useRef<WorkingContext | null>(null)
  const baseStatusRef = useRef<Exclude<PresenceStatus, 'working'>>('online')
  const lastActivityRef = useRef(Date.now())

  useEffect(() => {
    selfRef.current = self
  }, [self])

  useEffect(() => {
    onDbChangeRef.current = onDbChange
  }, [onDbChange])

  useEffect(() => {
    onBroadcastRef.current = onBroadcast
  }, [onBroadcast])

  const trackNow = useCallback(() => {
    const channel = channelRef.current
    if (!channel) return

    const working = workingRef.current
    const currentStatus: PresenceStatus = working ? 'working' : baseStatusRef.current
    const currentSelf = selfRef.current

    const meta: PresenceMeta = {
      user_id: currentSelf.id,
      username: currentSelf.username,
      avatar_url: currentSelf.avatar_url,
      module: currentSelf.module,
      status: currentStatus,
      current_task: working?.taskTitle ?? null,
      current_task_id: working?.taskId ?? null
    }

    void channel.track(meta)
    setStatus(currentStatus)
  }, [])

  useEffect(() => {
    if (!supabase) return
    let cancelled = false

    const channel = supabase.channel(teamChannelName(teamId), {
      config: { presence: { key: self.id } }
    })
    channelRef.current = channel

    const handleBroadcast = (message: { payload?: unknown }) => {
      const payload = asTeamBroadcast(message.payload)
      if (payload) onBroadcastRef.current(payload)
    }

    channel
      .on('presence', { event: 'sync' }, () => {
        setPresence(aggregatePresence(channel.presenceState<PresenceMeta>()))
      })
      .on('broadcast', { event: 'submission' }, handleBroadcast)
      .on('broadcast', { event: 'review' }, handleBroadcast)
      .on('broadcast', { event: 'merge' }, handleBroadcast)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', filter: `team_id=eq.${teamId}` },
        () => onDbChangeRef.current()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'submissions', filter: `team_id=eq.${teamId}` },
        () => onDbChangeRef.current()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'activity_events',
          filter: `team_id=eq.${teamId}`
        },
        () => onDbChangeRef.current()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'team_modules',
          filter: `team_id=eq.${teamId}`
        },
        () => onDbChangeRef.current()
      )
      .subscribe((subscriptionStatus) => {
        if (cancelled) return
        const ready = subscriptionStatus === 'SUBSCRIBED'
        setConnected(ready)
        if (ready) trackNow()
      })

    return () => {
      cancelled = true
      channelRef.current = null
      setConnected(false)
      setPresence({})
      void supabase.removeChannel(channel)
    }
  }, [supabase, teamId, self.id, self.username, self.avatar_url, self.module, trackNow])

  // Online / idle detection from pointer, keyboard and tab visibility.
  useEffect(() => {
    function markActive() {
      lastActivityRef.current = Date.now()
      if (baseStatusRef.current === 'idle' && !document.hidden) {
        baseStatusRef.current = 'online'
        trackNow()
      }
    }

    function handleVisibility() {
      if (document.hidden) {
        baseStatusRef.current = 'idle'
      } else {
        lastActivityRef.current = Date.now()
        baseStatusRef.current = 'online'
      }
      trackNow()
    }

    const windowEvents: (keyof WindowEventMap)[] = [
      'pointerdown',
      'pointermove',
      'keydown',
      'scroll',
      'touchstart'
    ]
    windowEvents.forEach((name) => window.addEventListener(name, markActive, { passive: true }))
    document.addEventListener('visibilitychange', handleVisibility)

    const interval = window.setInterval(() => {
      const next =
        document.hidden || Date.now() - lastActivityRef.current > IDLE_AFTER_MS
          ? 'idle'
          : 'online'
      if (next !== baseStatusRef.current) {
        baseStatusRef.current = next
        trackNow()
      }
    }, 10_000)

    return () => {
      windowEvents.forEach((name) => window.removeEventListener(name, markActive))
      document.removeEventListener('visibilitychange', handleVisibility)
      window.clearInterval(interval)
    }
  }, [trackNow])

  const setWorking = useCallback(
    (context: WorkingContext | null) => {
      const previousTaskId = workingRef.current?.taskId ?? null
      workingRef.current = context
      lastActivityRef.current = Date.now()
      trackNow()

      // Log the start of work so the live activity feed shows it via postgres_changes.
      if (supabase && context && previousTaskId !== context.taskId) {
        void supabase
          .from('activity_events')
          .insert({
            team_id: teamId,
            user_id: self.id,
            type: 'working',
            metadata: {
              task_id: context.taskId,
              task_title: context.taskTitle,
              module: context.module
            }
          })
          .then(
            () => undefined,
            () => undefined
          )
      }
    },
    [trackNow, supabase, teamId, self.id]
  )

  const broadcast = useCallback(
    (type: TeamBroadcast['type'], payload: Omit<TeamBroadcast, 'type'>) => {
      const channel = channelRef.current
      if (!channel) return
      const full: TeamBroadcast = { ...payload, type }
      void channel.send({ type: 'broadcast', event: type, payload: full })
    },
    []
  )

  return { presence, status, connected, setWorking, broadcast }
}
