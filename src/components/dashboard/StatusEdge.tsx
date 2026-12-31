'use client'

import { memo } from 'react'
import { getBezierPath, type EdgeProps } from '@xyflow/react'
import { MODULE_STATUS_META } from '@/lib/canvas'
import type { StatusFlowEdge } from './types'

function StatusEdgeComponent({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data
}: EdgeProps<StatusFlowEdge>) {
  const [path] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.38
  })

  const status = data?.status ?? 'idle'
  const color = MODULE_STATUS_META[status].color
  const flowing = Boolean(data?.flowing)
  const flash = Boolean(data?.flash)

  return (
    <g>
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeOpacity={0.14}
        strokeWidth={10}
        strokeLinecap="round"
      />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeOpacity={flowing || flash ? 0.95 : 0.7}
        strokeWidth={flash ? 3 : 2}
        strokeLinecap="round"
      />
      {flowing && (
        <path
          d={path}
          fill="none"
          stroke="#ffffff"
          strokeOpacity={0.95}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray="5 9"
          className="status-edge-flow"
        />
      )}
      {flash && (
        <path
          d={path}
          fill="none"
          stroke="#34d399"
          strokeOpacity={0.8}
          strokeWidth={5}
          strokeLinecap="round"
          className="animate-pulse-soft"
        />
      )}
      <circle cx={targetX} cy={targetY} r={7} fill={color} fillOpacity={0.18} />
      <circle cx={targetX} cy={targetY} r={3.5} fill={color} />
    </g>
  )
}

export const StatusEdge = memo(StatusEdgeComponent)
