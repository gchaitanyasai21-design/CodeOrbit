'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { findModule, isModuleKey, moduleBranch, type ModuleKey, type Task } from '@/lib/types'
import type { Capabilities, DashboardData, DashboardMember } from '@/lib/dashboard'
import {
  computeCanvasLayout,
  deriveModuleStatus,
  isReviewableStatus,
  latestSubmissionForModule
} from '@/lib/canvas'
import type { TeamBroadcast } from '@/lib/realtime'
import { useTeamRealtime } from '@/hooks/useTeamRealtime'
import { Modal } from '@/components/ui/Modal'
import { ToastProvider, useToast } from '@/components/ui/Toaster'
import { Confetti } from '@/components/ui/Confetti'
import { ActivityFeed } from './ActivityFeed'
import { CanvasBoard } from './CanvasBoard'
import { DetailBar } from './DetailBar'
import { TeamModal } from './TeamModal'
import { TopBar, type PendingReviewItem } from './TopBar'
import {
  WorkspaceModal,
  type AiFinishedOutcome,
  type SubmitOutcome
} from '@/components/workspace/WorkspaceModal'
import {
  SubmissionReviewModal,
  type DecisionOutcome
} from '@/components/review/SubmissionReviewModal'
import type { HubNodeData, ModuleNodeData } from './types'

type DashboardShellProps = {
  data: DashboardData
  capabilities: Capabilities
}

export function DashboardShell({ data, capabilities }: DashboardShellProps) {
  return (
    <ToastProvider>
      <DashboardWorkspace data={data} capabilities={capabilities} />
    </ToastProvider>
  )
}

function DashboardWorkspace({ data, capabilities }: DashboardShellProps) {
  const router = useRouter()
  const toast = useToast()

  const [selectedModule, setSelectedModule] = useState<ModuleKey | null>(null)
  const [teamOpen, setTeamOpen] = useState(false)
  const [activityOpen, setActivityOpen] = useState(false)
  const [syncTick, setSyncTick] = useState(0)
  const [flashModule, setFlashModule] = useState<ModuleKey | null>(null)
  const [confettiKey, setConfettiKey] = useState(0)
  const [workspaceModule, setWorkspaceModule] = useState<ModuleKey | null>(null)
  const [reviewId, setReviewId] = useState<string | null>(null)

  const refreshTimer = useRef<number | null>(null)
  const flashTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (refreshTimer.current) window.clearTimeout(refreshTimer.current)
      if (flashTimer.current) window.clearTimeout(flashTimer.current)
    }
  }, [])

  const { team, modules: teamModules, members, tasks, submissions, currentUser, currentMembership } =
    data
  const isLead = currentMembership.role === 'lead'

  // Clear selections when the lead removes the selected module.
  useEffect(() => {
    if (selectedModule && !teamModules.some((item) => item.key === selectedModule)) {
      setSelectedModule(null)
    }
    if (workspaceModule && !teamModules.some((item) => item.key === workspaceModule)) {
      setWorkspaceModule(null)
    }
  }, [teamModules, selectedModule, workspaceModule])

  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current)
    refreshTimer.current = window.setTimeout(() => {
      setSyncTick((tick) => tick + 1)
      router.refresh()
    }, 220)
  }, [router])

  const celebrateMerge = useCallback((module: ModuleKey | null) => {
    setConfettiKey((key) => key + 1)
    setFlashModule(module)
    if (flashTimer.current) window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlashModule(null), 2400)
  }, [])

  const handleBroadcast = useCallback(
    (payload: TeamBroadcast) => {
      if (payload.actorId === currentUser.id) return

      const actor =
        members.find((member) => member.user_id === payload.actorId)?.username ??
        payload.actorName
      const title = payload.taskTitle ? `“${payload.taskTitle}”` : 'a submission'
      const moduleLabel = findModule(teamModules, payload.module)?.name ?? null

      if (payload.type === 'submission') {
        const canReview = currentMembership.role === 'lead' && Boolean(payload.submissionId)
        toast.push({
          title: `${actor} submitted ${title}`,
          description: moduleLabel
            ? `${moduleLabel} module · AI integration is running.`
            : 'AI integration is running.',
          tone: 'info',
          ...(canReview
            ? {
                actionLabel: 'Review',
                onAction: () => {
                  if (payload.submissionId) setReviewId(payload.submissionId)
                }
              }
            : {})
        })
      } else if (payload.type === 'review') {
        if (payload.decision === 'approved') {
          toast.push({
            title: `${actor} approved ${title}`,
            description: 'The pull request is merging into main.',
            tone: 'success'
          })
        } else {
          toast.push({
            title: `${actor} requested changes on ${title}`,
            description: payload.note ? `“${payload.note}”` : 'Open the workspace to fix the issues.',
            tone: 'warning'
          })
        }
      } else {
        toast.push({
          title: `${actor} merged ${title} into main`,
          description: moduleLabel
            ? `${moduleLabel} module is updated on main.`
            : 'The main branch is updated.',
          tone: 'success'
        })
        celebrateMerge(payload.module ?? null)
      }
    },
    [currentUser.id, members, toast, celebrateMerge, currentMembership.role, teamModules]
  )

  const self = useMemo(
    () => ({
      id: currentUser.id,
      username: currentUser.username,
      avatar_url: currentUser.avatar_url,
      module: currentMembership.module
    }),
    [currentUser.id, currentUser.username, currentUser.avatar_url, currentMembership.module]
  )

  const { presence, connected, setWorking, broadcast } = useTeamRealtime({
    teamId: team.id,
    self,
    onDbChange: scheduleRefresh,
    onBroadcast: handleBroadcast
  })

  const memberByModule = useMemo(() => {
    const map: Partial<Record<ModuleKey, DashboardMember>> = {}
    for (const member of members) {
      if (member.module) map[member.module] = member
    }
    return map
  }, [members])

  const tasksByModule = useMemo(() => {
    const map: Record<string, Task[]> = {}
    for (const module of teamModules) map[module.key] = []
    for (const task of tasks) {
      if (!isModuleKey(task.module)) continue
      if (!map[task.module]) map[task.module] = []
      map[task.module].push(task)
    }
    return map
  }, [tasks, teamModules])

  const pending = useMemo<PendingReviewItem[]>(() => {
    const taskById = new Map(tasks.map((task) => [task.id, task]))
    return submissions
      .filter((submission) => isReviewableStatus(submission.status))
      .map((submission) => ({
        submission,
        task: taskById.get(submission.task_id) ?? null,
        author: members.find((member) => member.user_id === submission.author_id) ?? null
      }))
      .sort(
        (a, b) =>
          new Date(b.submission.created_at).getTime() -
          new Date(a.submission.created_at).getTime()
      )
  }, [submissions, tasks, members])

  const approvedModules = teamModules.filter(
    (module) => deriveModuleStatus(module.key, tasks, submissions) === 'approved'
  ).length

  const lastMerge = useMemo(() => {
    return (
      [...submissions]
        .filter((submission) => submission.status === 'merged')
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0] ??
      null
    )
  }, [submissions])

  const lastMergeTask = lastMerge
    ? tasks.find((task) => task.id === lastMerge.task_id) ?? null
    : null

  const hub: HubNodeData = {
    teamName: team.name,
    repoLabel:
      team.repo_owner && team.repo_name ? `${team.repo_owner}/${team.repo_name}` : null,
    repoUrl:
      team.repo_owner && team.repo_name
        ? `https://github.com/${team.repo_owner}/${team.repo_name}`
        : null,
    approvedModules,
    totalModules: teamModules.length,
    pendingReviews: pending.length,
    lastMergeLabel: lastMergeTask?.title ?? (lastMerge ? 'Pull request merged' : null),
    lastMergeAt: lastMerge?.updated_at ?? null,
    flash: flashModule !== null
  }

  const openTeam = useCallback(() => setTeamOpen(true), [])

  const openWorkspace = useCallback((module: ModuleKey) => {
    setSelectedModule(module)
    setWorkspaceModule(module)
  }, [])

  const openReview = useCallback((submissionId: string) => {
    setReviewId(submissionId)
  }, [])

  const handleDecision = useCallback(
    (outcome: DecisionOutcome) => {
      const title = outcome.taskTitle ? `“${outcome.taskTitle}”` : 'the submission'
      const common = {
        actorId: currentUser.id,
        actorName: currentUser.username,
        module: outcome.module,
        taskTitle: outcome.taskTitle,
        submissionId: outcome.submissionId,
        note: outcome.note
      }

      if (outcome.decision === 'approved') {
        broadcast('review', { ...common, decision: 'approved' })
        broadcast('merge', common)
        const mergedLabel = findModule(teamModules, outcome.module)?.name
        toast.push({
          title: `Merged ${title} into main`,
          description: mergedLabel
            ? `${mergedLabel} module is updated on main.`
            : 'The main branch is updated.',
          tone: 'success'
        })
        celebrateMerge(outcome.module)
      } else {
        broadcast('review', { ...common, decision: 'rejected' })
        toast.push({
          title: `Changes requested on ${title}`,
          description: outcome.note
            ? `“${outcome.note}”`
            : 'The author can update the code and submit again.',
          tone: 'warning'
        })
      }
      scheduleRefresh()
    },
    [broadcast, toast, currentUser.id, currentUser.username, celebrateMerge, scheduleRefresh, teamModules]
  )

  const handleSubmitted = useCallback(
    (outcome: SubmitOutcome) => {
      const branch = moduleBranch(outcome.module)
      toast.push({
        title: `Submitted “${outcome.taskTitle}”`,
        description:
          outcome.aiStatus === 'pending'
            ? `Pull request opened on ${branch}. AI integration is starting.`
            : 'Pull request opened. AI integration is off, so the lead can review now.',
        tone: 'info'
      })
      broadcast('submission', {
        actorId: currentUser.id,
        actorName: currentUser.username,
        module: outcome.module,
        taskTitle: outcome.taskTitle,
        submissionId: outcome.submissionId
      })
      scheduleRefresh()
    },
    [toast, broadcast, currentUser.id, currentUser.username, scheduleRefresh]
  )

  const handleAiFinished = useCallback(
    (outcome: AiFinishedOutcome, _submissionId: string) => {
      if (outcome.status === 'error') {
        toast.push({
          title: 'AI integration failed',
          description: outcome.message,
          tone: 'warning'
        })
        return
      }
      if (outcome.runStatus === 'completed') {
        toast.push({
          title: 'AI integration ready',
          description: 'The adapted code is on the integration branch. The lead can review and merge.',
          tone: 'success'
        })
      } else {
        toast.push({
          title: 'AI integration needs a decision',
          description: 'Open the submission to see why. The lead can still review and decide.',
          tone: 'warning'
        })
      }
    },
    [toast]
  )

  const modules = useMemo<ModuleNodeData[]>(() => {
    const layout = computeCanvasLayout(teamModules.map((module) => module.key))
    return teamModules.map((item) => {
      const key = item.key
      const member = memberByModule[key] ?? null
      const latestSubmission = latestSubmissionForModule(key, tasks, submissions)
      const canReview =
        isLead && latestSubmission !== null && isReviewableStatus(latestSubmission.status)
      return {
        module: key,
        label: item.name,
        color: item.color,
        branch: moduleBranch(key),
        hubHandle: layout.hubHandles[key] ?? 'n',
        handleSide: layout.handleSides[key] ?? 'left',
        member,
        status: deriveModuleStatus(key, tasks, submissions),
        tasks: tasksByModule[key] ?? [],
        latestSubmission,
        presence: member ? presence[member.user_id] ?? null : null,
        isSelf: member?.user_id === currentUser.id,
        isLead,
        canOpenWorkspace: isLead || currentMembership.module === key,
        canReview,
        selected: selectedModule === key,
        flash: flashModule === key,
        busy: false,
        onOpenWorkspace: () => openWorkspace(key),
        onReview: latestSubmission ? () => openReview(latestSubmission.id) : undefined,
        onManage: openTeam
      }
    })
  }, [
    teamModules,
    memberByModule,
    tasksByModule,
    tasks,
    submissions,
    selectedModule,
    currentUser.id,
    currentMembership.module,
    isLead,
    openTeam,
    openWorkspace,
    openReview,
    presence,
    flashModule
  ])

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-ink-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid opacity-30 [mask-image:radial-gradient(ellipse_at_center,black,transparent_78%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-[160px]"
      />

      <TopBar
        data={data}
        presence={presence}
        pending={pending}
        capabilities={capabilities}
        connected={connected}
        onOpenTeam={openTeam}
        onOpenActivity={() => setActivityOpen(true)}
        onReview={openReview}
      />

      <div className="relative z-10 flex min-h-0 flex-1">
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <CanvasBoard
              hub={hub}
              modules={modules}
              teamId={team.id}
              selectedModule={selectedModule}
              onSelectModule={setSelectedModule}
            />
          </div>
          <DetailBar
            data={data}
            selectedModule={selectedModule}
            isLead={isLead}
            onOpenWorkspace={openWorkspace}
            onReview={openReview}
          />
        </div>

        <ActivityFeed
          activity={data.activity}
          className="hidden w-[330px] shrink-0 flex-col border-l border-white/[0.06] bg-ink-900/50 lg:flex"
        />
      </div>

      <TeamModal
        open={teamOpen}
        onClose={() => setTeamOpen(false)}
        data={data}
        capabilities={capabilities}
      />

      {workspaceModule && (
        <WorkspaceModal
          module={workspaceModule}
          data={data}
          capabilities={capabilities}
          onClose={() => setWorkspaceModule(null)}
          onRefresh={scheduleRefresh}
          onWorkingChange={setWorking}
          onSubmitted={handleSubmitted}
          onAiFinished={handleAiFinished}
        />
      )}

      {reviewId && (
        <SubmissionReviewModal
          submissionId={reviewId}
          syncTick={syncTick}
          data={data}
          onClose={() => setReviewId(null)}
          onRefresh={scheduleRefresh}
          onDecision={handleDecision}
        />
      )}

      <Modal
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        title="Team activity"
        subtitle="Live events from your team"
        widthClass="max-w-md"
      >
        <ActivityFeed activity={data.activity} className="flex h-[60vh] flex-col" />
      </Modal>

      <Confetti trigger={confettiKey} />
    </div>
  )
}
