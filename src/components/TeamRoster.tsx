'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { getSupabaseConfig } from '@/lib/env'
import { findModule, moduleBranch, type ModuleKey, type ModuleMeta } from '@/lib/types'
import type { Database } from '@/lib/database.types'

export type RosterMember = {
  id: string
  user_id: string
  role: 'lead' | 'member'
  module: ModuleKey | null
  branch_name: string | null
  username: string | null
  avatar_url: string | null
}

type TeamRosterProps = {
  members: RosterMember[]
  modules: ModuleMeta[]
  isLead: boolean
  currentUserId: string
}

function Avatar({ username, avatarUrl }: { username: string | null; avatarUrl: string | null }) {
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={username ?? 'Member avatar'}
        className="h-10 w-10 rounded-xl border border-white/10 object-cover"
      />
    )
  }
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-ink-800 text-sm font-semibold text-slate-300">
      {(username ?? '?').slice(0, 1).toUpperCase()}
    </span>
  )
}

export function TeamRoster({ members, modules, isLead, currentUserId }: TeamRosterProps) {
  const router = useRouter()
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function assignModule(member: RosterMember, value: string) {
    const moduleKey = value === '' ? null : value
    setError(null)
    setPendingId(member.id)

    try {
      const { url, anonKey } = getSupabaseConfig()
      const supabase = createBrowserClient<Database>(url, anonKey)
      const { error: updateError } = await supabase
        .from('team_members')
        .update({
          module: moduleKey,
          branch_name: moduleKey ? moduleBranch(moduleKey) : null
        })
        .eq('id', member.id)

      if (updateError) {
        setError(
          updateError.code === '23505'
            ? 'That module is already assigned to another member.'
            : updateError.message
        )
      } else {
        // Tasks follow the module owner: claim orphan tasks for the new module
        // and release tasks from the module this member left.
        if (moduleKey) {
          await supabase
            .from('tasks')
            .update({ assigned_to: member.user_id })
            .eq('module', moduleKey)
            .is('assigned_to', null)
        }
        if (member.module && member.module !== moduleKey) {
          await supabase
            .from('tasks')
            .update({ assigned_to: null })
            .eq('module', member.module)
            .eq('assigned_to', member.user_id)
        }
        router.refresh()
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the module.')
    } finally {
      setPendingId(null)
    }
  }

  const takenModules = new Set(
    members.map((member) => member.module).filter((value): value is ModuleKey => value !== null)
  )

  return (
    <div>
      <ul className="divide-y divide-white/[0.06]">
        {members.map((member) => {
          const isSelf = member.user_id === currentUserId
          const takenByOthers = new Set(
            members
              .filter((other) => other.id !== member.id)
              .map((other) => other.module)
              .filter((value): value is ModuleKey => value !== null)
          )
          const busy = pendingId === member.id
          const memberModule = findModule(modules, member.module)

          return (
            <li key={member.id} className="flex flex-wrap items-center gap-3 py-3.5 first:pt-0 last:pb-0">
              <Avatar username={member.username} avatarUrl={member.avatar_url} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-white">
                    @{member.username ?? 'unknown'}
                    {isSelf && <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                      member.role === 'lead'
                        ? 'border border-accent/30 bg-accent/10 text-accent-soft'
                        : 'border border-white/10 bg-white/[0.03] text-slate-400'
                    }`}
                  >
                    {member.role}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                  {member.branch_name ?? 'no branch yet'}
                </p>
              </div>

              {isLead ? (
                <label className="flex items-center gap-2">
                  <span className="sr-only">Assign module for {member.username ?? 'member'}</span>
                  <select
                    value={member.module ?? ''}
                    disabled={busy}
                    onChange={(event) => assignModule(member, event.target.value)}
                    className="rounded-lg border border-white/10 bg-ink-900 px-2.5 py-2 text-xs text-slate-200 outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/25 disabled:opacity-50"
                  >
                    <option value="">No module</option>
                    {modules.map((module) => (
                      <option key={module.key} value={module.key} disabled={takenByOthers.has(module.key)}>
                        {module.name}
                      </option>
                    ))}
                  </select>
                  {busy && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/20 border-t-accent-bright" />
                  )}
                </label>
              ) : memberModule ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    borderColor: `${memberModule.color}40`,
                    backgroundColor: `${memberModule.color}14`,
                    color: memberModule.color
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: memberModule.color }}
                  />
                  {memberModule.name}
                </span>
              ) : (
                <span className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-xs text-slate-500">
                  Awaiting module
                </span>
              )}
            </li>
          )
        })}
      </ul>

      {isLead && (
        <p className="mt-4 text-xs text-slate-500">
          <span className="text-slate-400">
            {takenModules.size}/{modules.length}
          </span>{' '}
          modules assigned. Each member gets one module.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-sm text-status-red"
        >
          {error}
        </p>
      )}
    </div>
  )
}
