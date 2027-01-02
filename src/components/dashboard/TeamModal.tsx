'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { CopyButton } from '@/components/CopyButton'
import { TeamRoster } from '@/components/TeamRoster'
import { Modal } from '@/components/ui/Modal'
import type { Capabilities, DashboardData } from '@/lib/dashboard'
import { MAX_TEAM_MEMBERS, moduleBranch, type TeamModule } from '@/lib/types'

type TeamModalProps = {
  open: boolean
  onClose: () => void
  data: DashboardData
  capabilities: Capabilities
}

function StatusRow({
  label,
  ok,
  okText,
  missingText,
  envName
}: {
  label: string
  ok: boolean
  okText: string
  missingText: string
  envName?: string
}) {
  return (
    <li className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-200">{label}</p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          {ok ? okText : missingText}
          {!ok && envName && (
            <>
              {' '}
              Set <span className="font-mono text-slate-400">{envName}</span> in .env.local.
            </>
          )}
        </p>
      </div>
      <span
        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
          ok
            ? 'border-status-green/30 bg-status-green/10 text-status-green'
            : 'border-status-yellow/30 bg-status-yellow/10 text-status-yellow'
        }`}
      >
        {ok ? 'Ready' : 'Missing'}
      </span>
    </li>
  )
}

function ModulesSection({
  teamId,
  modules,
  isLead
}: {
  teamId: string
  modules: TeamModule[]
  isLead: boolean
}) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null)
  const [forceDelete, setForceDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function addModule(event: FormEvent) {
    event.preventDefault()
    if (adding) return
    setError(null)
    const trimmed = name.trim()
    if (trimmed.length < 2) {
      setError('Module name must be at least 2 characters.')
      return
    }
    setAdding(true)
    try {
      const response = await fetch('/api/modules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ team_id: teamId, name: trimmed })
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setError(typeof payload.error === 'string' ? payload.error : 'Could not add the module.')
        return
      }
      setName('')
      router.refresh()
    } catch {
      setError('Network error. Try again.')
    } finally {
      setAdding(false)
    }
  }

  async function removeModule(id: string, force = false) {
    if (deletingId) return
    setError(null)
    setDeletingId(id)
    try {
      const url = force ? `/api/modules/${id}?force=true` : `/api/modules/${id}`
      const response = await fetch(url, { method: 'DELETE' })
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string
        code?: string
        tasks?: number
        submissions?: number
      }
      if (!response.ok) {
        if (payload.code === 'module_has_tasks' && !force) {
          // Show confirmation dialog for force delete.
          const mod = modules.find((m) => m.id === id)
          setConfirmDelete({ id, name: mod?.name ?? 'this module' })
          setForceDelete(false)
          return
        }
        setError(
          typeof payload.error === 'string' ? payload.error : 'Could not remove the module.'
        )
        return
      }
      setConfirmDelete(null)
      setForceDelete(false)
      router.refresh()
    } catch {
      setError('Network error. Try again.')
    } finally {
      setDeletingId(null)
    }
  }

  async function confirmForceDelete() {
    if (!confirmDelete) return
    setForceDelete(true)
    await removeModule(confirmDelete.id, true)
  }

  return (
    <div className="mt-6 border-t border-white/[0.06] pt-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-white">Modules</h3>
        <span className="text-[11px] text-slate-500">
          {modules.length} {modules.length === 1 ? 'module' : 'modules'}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-slate-500">
        {isLead
          ? 'Type any module name. Each module gets its own block on the canvas.'
          : 'Your team lead adds modules. Each module has its own block on the canvas.'}
      </p>

      {isLead && (
        <form onSubmit={addModule} className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={30}
            placeholder="e.g. Frontend"
            aria-label="New module name"
            disabled={adding}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-950 px-2.5 py-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-accent/60 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={adding}
            className="shrink-0 rounded-lg border border-accent/40 bg-accent/15 px-3 py-2 text-xs font-semibold text-accent-soft transition hover:bg-accent/25 hover:text-white disabled:opacity-60"
          >
            {adding ? 'Adding…' : 'Add module'}
          </button>
        </form>
      )}

      {modules.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-slate-500">
          No modules yet.{isLead ? ' Add the first one above.' : ' Ask your team lead to add one.'}
        </p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {modules.map((module) => (
            <li
              key={module.id}
              className="inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                borderColor: `${module.color}40`,
                backgroundColor: `${module.color}14`,
                color: module.color
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: module.color }} />
              <span className="font-medium">{module.name}</span>
              <span className="font-mono text-[10px] text-slate-500">{moduleBranch(module.key)}</span>
              {isLead && (
                <button
                  type="button"
                  onClick={() => removeModule(module.id)}
                  disabled={deletingId === module.id}
                  title={`Remove ${module.name}`}
                  aria-label={`Remove ${module.name}`}
                  className="ml-0.5 rounded-md p-0.5 text-slate-500 transition hover:bg-white/[0.08] hover:text-status-red disabled:opacity-50"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                    <path
                      d="M6 6l12 12M18 6 6 18"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {confirmDelete && (
        <div className="mt-3 rounded-xl border border-status-red/25 bg-status-red/[0.07] px-3.5 py-3">
          <p className="text-xs leading-relaxed text-slate-300">
            “{confirmDelete.name}” has tasks. Remove it and delete all its tasks and
            submissions? This cannot be undone.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={confirmForceDelete}
              disabled={forceDelete || deletingId === confirmDelete.id}
              className="rounded-lg border border-status-red/40 bg-status-red/10 px-3 py-1.5 text-[11px] font-semibold text-status-red transition hover:bg-status-red/20 disabled:opacity-60"
            >
              {forceDelete || deletingId === confirmDelete.id ? 'Removing…' : 'Yes, remove all'}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(null)
                setError(null)
              }}
              disabled={forceDelete}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-slate-300 transition hover:border-white/20 hover:text-white disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-status-red/25 bg-status-red/10 px-3.5 py-2.5 text-xs text-status-red"
        >
          {error}
        </p>
      )}
    </div>
  )
}

export function TeamModal({ open, onClose, data, capabilities }: TeamModalProps) {
  const { team, modules, members, currentUser, currentMembership } = data
  const isLead = currentMembership.role === 'lead'
  const repoLabel =
    team.repo_owner && team.repo_name ? `${team.repo_owner}/${team.repo_name}` : null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Team & setup"
      subtitle={`${members.length} of ${MAX_TEAM_MEMBERS} seats used · one module per member`}
      icon={
        <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 text-accent-soft">
          <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
            <path
              d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      }
      widthClass="max-w-4xl"
    >
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Team members</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {isLead
                  ? 'Assign one module to each member. Tasks follow the module owner.'
                  : 'Your team lead assigns modules.'}
              </p>
            </div>
            {isLead && (
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] py-1 pl-3 pr-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500">Invite</span>
                <span className="font-mono text-xs tracking-widest text-white">
                  {team.invite_code}
                </span>
                <CopyButton value={team.invite_code} label="Copy" />
              </div>
            )}
          </div>

          <TeamRoster
            members={members}
            modules={modules}
            isLead={isLead}
            currentUserId={currentUser.id}
          />

          {!isLead && (
            <p className="mt-4 text-xs text-slate-500">
              Invite code:{' '}
              <span className="font-mono tracking-widest text-slate-300">{team.invite_code}</span>
            </p>
          )}

          <ModulesSection teamId={team.id} modules={modules} isLead={isLead} />
        </section>

        <section>
          <h3 className="text-sm font-semibold text-white">Integrations</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Server keys stay on the server. Restart after env changes.
          </p>

          <ul className="mt-4 space-y-2.5">
            <StatusRow
              label="Supabase"
              ok
              okText="Auth, database and realtime are connected."
              missingText=""
            />
            <StatusRow
              label="GitHub repository"
              ok={capabilities.repoConnected}
              okText={repoLabel ?? ''}
              missingText="No repo linked to this team."
            />
            <StatusRow
              label="GitHub account"
              ok={capabilities.github}
              okText="Your GitHub account can open branches, commits, PRs and merges."
              missingText="Sign in with GitHub again to connect your GitHub account."
            />
            <StatusRow
              label="AI integration agent"
              ok={capabilities.ai}
              okText="Adapts each submission to main and opens an integration PR. Groq first, Google Gemini as fallback."
              missingText="Submissions go to the lead without AI integration."
              envName="GROQ_API_KEY or GEMINI_API_KEY"
            />
          </ul>

          <div className="mt-4 rounded-xl border border-white/[0.06] bg-ink-950/50 p-3.5 text-[11px] leading-relaxed text-slate-400">
            <p className="font-medium text-slate-300">How the flow works</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>The lead creates tasks for each module.</li>
              <li>A member writes code in the workspace and submits.</li>
              <li>CodeOrbit opens a PR on feature/&lt;module&gt; and runs the AI integration agent.</li>
              <li>The agent adapts the code to main on an integration branch; GitHub Actions checks it.</li>
              <li>The lead compares original and adapted code, then merges or requests changes.</li>
            </ol>
          </div>
        </section>
      </div>
    </Modal>
  )
}
