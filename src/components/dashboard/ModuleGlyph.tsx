import type { ModuleKey } from '@/lib/types'

export function ModuleGlyph({
  module,
  className = 'h-4 w-4'
}: {
  module: ModuleKey
  className?: string
}) {
  const shared = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true
  }

  switch (module) {
    case 'database':
      return (
        <svg {...shared}>
          <ellipse cx="12" cy="5" rx="7" ry="3" />
          <path d="M5 5v7c0 1.66 3.13 3 7 3s7-1.34 7-3V5" />
          <path d="M5 12v7c0 1.66 3.13 3 7 3s7-1.34 7-3v-7" />
        </svg>
      )
    case 'uiux':
      return (
        <svg {...shared}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path d="M3 9h18M9 9v11" />
        </svg>
      )
    case 'api':
      return (
        <svg {...shared}>
          <path d="m8 7-5 5 5 5" />
          <path d="m16 7 5 5-5 5" />
          <path d="M13.5 4.5 10 19.5" />
        </svg>
      )
    case 'prototype':
      return (
        <svg {...shared}>
          <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
          <path d="m10 9 5 3-5 3V9Z" />
        </svg>
      )
  }
}
