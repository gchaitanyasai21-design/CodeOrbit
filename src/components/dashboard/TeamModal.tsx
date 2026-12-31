'use client'

import { CopyButton } from '@/components/CopyButton'
import { TeamRoster } from '@/components/TeamRoster'
import { Modal } from '@/components/ui/Modal'
import type { Capabilities, DashboardData } from '@/lib/dashboard'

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

export function TeamModal({ open, onClose, data, capabilities }: TeamModalProps) {
  const { team, members, currentUser, currentMembership } = data
  const isLead = currentMembership.role === 'lead'
  const repoLabel =
    team.repo_owner && team.repo_name ? `${team.repo_owner}/${team.repo_name}` : null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Team & setup"
      subtitle={`${members.length} of 4 seats used · one module per member`}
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
            isLead={isLead}
            currentUserId={currentUser.id}
          />

          {!isLead && (
            <p className="mt-4 text-xs text-slate-500">
              Invite code:{' '}
              <span className="font-mono tracking-widest text-slate-300">{team.invite_code}</span>
            </p>
          )}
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
              label="GitHub token"
              ok={capabilities.github}
              okText="Branch, commit, PR and merge are enabled."
              missingText="Submit and merge need a server token."
              envName="GITHUB_TOKEN"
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
