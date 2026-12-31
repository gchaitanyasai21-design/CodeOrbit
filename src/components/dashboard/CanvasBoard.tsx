'use client'

import { useCallback, useEffect, useMemo, useRef } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  useNodesState,
  type EdgeTypes,
  type NodeTypes,
  type ReactFlowInstance,
  type XYPosition
} from '@xyflow/react'
import { MODULE_KEYS, type ModuleKey } from '@/lib/types'
import {
  DEFAULT_NODE_POSITIONS,
  HUB_NODE_ID,
  MODULE_HUB_HANDLE,
  moduleNodeId
} from '@/lib/canvas'
import { HubNode } from './nodes/HubNode'
import { ModuleNode } from './nodes/ModuleNode'
import { StatusEdge } from './StatusEdge'
import type {
  FlowNode,
  HubFlowNode,
  HubNodeData,
  ModuleFlowNode,
  ModuleNodeData,
  StatusFlowEdge
} from './types'

const nodeTypes = { hub: HubNode, module: ModuleNode } as unknown as NodeTypes
const edgeTypes = { status: StatusEdge } as unknown as EdgeTypes

type CanvasBoardProps = {
  hub: HubNodeData
  modules: Record<ModuleKey, ModuleNodeData>
  teamId: string
  selectedModule: ModuleKey | null
  onSelectModule: (module: ModuleKey | null) => void
}

function buildNodes(
  hub: HubNodeData,
  modules: Record<ModuleKey, ModuleNodeData>,
  saved: Record<string, XYPosition>
): FlowNode[] {
  const hubNode: HubFlowNode = {
    id: HUB_NODE_ID,
    type: 'hub',
    position: saved[HUB_NODE_ID] ?? DEFAULT_NODE_POSITIONS[HUB_NODE_ID],
    data: hub,
    draggable: false,
    selectable: false
  }

  const moduleNodes = MODULE_KEYS.map<ModuleFlowNode>((key) => {
    const id = moduleNodeId(key)
    return {
      id,
      type: 'module',
      position: saved[id] ?? DEFAULT_NODE_POSITIONS[id],
      data: modules[key],
      selected: modules[key].selected
    }
  })

  return [hubNode, ...moduleNodes]
}

export function CanvasBoard({
  hub,
  modules,
  teamId,
  onSelectModule
}: CanvasBoardProps) {
  const storageKey = `codeorbit:canvas:${teamId}`
  const savedRef = useRef<Record<string, XYPosition>>({})
  const flowRef = useRef<ReactFlowInstance<FlowNode, StatusFlowEdge> | null>(null)

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(
    buildNodes(hub, modules, {})
  )

  const readSaved = useCallback((): Record<string, XYPosition> => {
    const saved: Record<string, XYPosition> = {}
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (!raw) return saved
      const parsed = JSON.parse(raw) as unknown
      if (!parsed || typeof parsed !== 'object') return saved
      for (const key of Object.keys(DEFAULT_NODE_POSITIONS)) {
        const position = (parsed as Record<string, unknown>)[key] as
          | { x?: unknown; y?: unknown }
          | undefined
        if (
          position &&
          typeof position.x === 'number' &&
          Number.isFinite(position.x) &&
          typeof position.y === 'number' &&
          Number.isFinite(position.y)
        ) {
          saved[key] = { x: position.x, y: position.y }
        }
      }
    } catch {
      // Ignore unreadable localStorage data and use default positions.
    }
    return saved
  }, [storageKey])

  // Restore saved drag positions when the team changes, then fit the canvas.
  useEffect(() => {
    savedRef.current = readSaved()
    setNodes(buildNodes(hub, modules, savedRef.current))
    const timer = window.setTimeout(() => {
      void flowRef.current?.fitView({ padding: 0.16, maxZoom: 1 })
    }, 80)
    return () => window.clearTimeout(timer)
    // Re-run only when the team changes. Node data updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamId, readSaved, setNodes])

  // Keep node data fresh without resetting positions or the current viewport.
  useEffect(() => {
    setNodes((previous) =>
      buildNodes(hub, modules, savedRef.current).map((node) => {
        const old = previous.find((item) => item.id === node.id)
        if (old?.dragging) {
          return { ...node, position: old.position, dragging: true }
        }
        return node
      })
    )
  }, [hub, modules, setNodes])

  const handleDragStop = useCallback(
    (nodeId: string, position: XYPosition) => {
      savedRef.current = { ...savedRef.current, [nodeId]: position }
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(savedRef.current))
      } catch {
        // Position persistence is optional.
      }
    },
    [storageKey]
  )

  const edges = useMemo<StatusFlowEdge[]>(
    () =>
      MODULE_KEYS.map((key) => {
        const data = modules[key]
        const flowing = data.busy || data.latestSubmission?.status === 'ai_checking'
        return {
          id: `edge-${key}`,
          source: moduleNodeId(key),
          sourceHandle: 'out',
          target: HUB_NODE_ID,
          targetHandle: MODULE_HUB_HANDLE[key],
          type: 'status',
          data: { module: key, status: data.status, flowing, flash: data.flash },
          selectable: false,
          focusable: false
        }
      }),
    [modules]
  )

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={(_event, node) => handleDragStop(node.id, node.position)}
        onNodeClick={(_event, node) => {
          if (node.type === 'module') {
            onSelectModule((node.data as ModuleNodeData).module)
          }
        }}
        onPaneClick={() => onSelectModule(null)}
        nodesConnectable={false}
        elementsSelectable
        panOnScroll
        zoomOnDoubleClick={false}
        minZoom={0.25}
        maxZoom={1.5}
        fitView
        fitViewOptions={{ padding: 0.16, maxZoom: 1 }}
        proOptions={{ hideAttribution: true }}
        onInit={(instance) => {
          flowRef.current = instance as ReactFlowInstance<FlowNode, StatusFlowEdge>
        }}
        className="!bg-transparent"
      >
        <Background variant={BackgroundVariant.Dots} gap={26} size={1.2} color="#1f2637" />
        <Controls showInteractive={false} position="bottom-left" className="!mb-3 !ml-3" />
      </ReactFlow>
    </div>
  )
}
