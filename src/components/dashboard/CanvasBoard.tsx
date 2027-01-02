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
import {
  computeCanvasLayout,
  HUB_NODE_ID,
  moduleNodeId,
  type CanvasLayout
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
  modules: ModuleNodeData[]
  teamId: string
  selectedModule: string | null
  onSelectModule: (module: string | null) => void
}

function buildNodes(
  hub: HubNodeData,
  modules: ModuleNodeData[],
  saved: Record<string, XYPosition>,
  layout: CanvasLayout
): FlowNode[] {
  const hubNode: HubFlowNode = {
    id: HUB_NODE_ID,
    type: 'hub',
    position: saved[HUB_NODE_ID] ?? layout.hub,
    data: hub,
    draggable: false,
    selectable: false
  }

  const moduleNodes = modules.map<ModuleFlowNode>((item) => {
    const id = moduleNodeId(item.module)
    return {
      id,
      type: 'module',
      position: saved[id] ?? layout.modules[item.module] ?? { x: 0, y: 0 },
      data: item,
      selected: item.selected
    }
  })

  return [hubNode, ...moduleNodes]
}

export function CanvasBoard({ hub, modules, teamId, onSelectModule }: CanvasBoardProps) {
  const storageKey = `codeorbit:canvas:${teamId}`
  const savedRef = useRef<Record<string, XYPosition>>({})
  const flowRef = useRef<ReactFlowInstance<FlowNode, StatusFlowEdge> | null>(null)

  const layout = useMemo(() => computeCanvasLayout(modules.map((item) => item.module)), [modules])

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(
    buildNodes(hub, modules, {}, layout)
  )

  const readSaved = useCallback((): Record<string, XYPosition> => {
    const saved: Record<string, XYPosition> = {}
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (!raw) return saved
      const parsed = JSON.parse(raw) as unknown
      if (!parsed || typeof parsed !== 'object') return saved
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        const position = value as { x?: unknown; y?: unknown } | undefined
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
    setNodes(buildNodes(hub, modules, savedRef.current, layout))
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
      buildNodes(hub, modules, savedRef.current, layout).map((node) => {
        const old = previous.find((item) => item.id === node.id)
        if (old?.dragging) {
          return { ...node, position: old.position, dragging: true }
        }
        return node
      })
    )
  }, [hub, modules, layout, setNodes])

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
      modules.map((item) => {
        const key = item.module
        const flowing = item.busy || item.latestSubmission?.status === 'ai_checking'
        return {
          id: `edge-${key}`,
          source: moduleNodeId(key),
          sourceHandle: 'out',
          target: HUB_NODE_ID,
          targetHandle: item.hubHandle,
          type: 'status',
          data: { module: key, status: item.status, flowing, flash: item.flash },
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
