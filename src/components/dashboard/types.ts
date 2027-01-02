import type { Edge, Node } from '@xyflow/react'
import type { ModuleKey, Task } from '@/lib/types'
import type { HubHandle, ModuleStatus } from '@/lib/canvas'
import type { PresenceMeta } from '@/lib/realtime'
import type { DashboardMember, DashboardSubmission } from '@/lib/dashboard'

export type HubNodeData = {
  teamName: string
  repoLabel: string | null
  repoUrl: string | null
  approvedModules: number
  totalModules: number
  pendingReviews: number
  lastMergeLabel: string | null
  lastMergeAt: string | null
  flash: boolean
}

export type ModuleNodeData = {
  module: ModuleKey
  label: string
  color: string
  branch: string
  hubHandle: HubHandle
  handleSide: 'left' | 'right'
  member: DashboardMember | null
  status: ModuleStatus
  tasks: Task[]
  latestSubmission: DashboardSubmission | null
  presence: PresenceMeta | null
  isSelf: boolean
  isLead: boolean
  canOpenWorkspace: boolean
  canReview: boolean
  selected: boolean
  flash: boolean
  busy: boolean
  onOpenWorkspace?: () => void
  onReview?: () => void
  onManage?: () => void
}

export type HubFlowNode = Node<HubNodeData, 'hub'>
export type ModuleFlowNode = Node<ModuleNodeData, 'module'>
export type FlowNode = HubFlowNode | ModuleFlowNode

export type StatusEdgeData = {
  module: ModuleKey
  status: ModuleStatus
  flowing: boolean
  flash: boolean
}

export type StatusFlowEdge = Edge<StatusEdgeData, 'status'>
