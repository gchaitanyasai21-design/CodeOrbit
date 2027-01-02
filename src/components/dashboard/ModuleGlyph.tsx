export function ModuleGlyph({
  module,
  className = 'h-4 w-4'
}: {
  module: string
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

  const key = module.toLowerCase()

  if (key === 'database' || /data|db|schema|sql/.test(key)) {
    return (
      <svg {...shared}>
        <ellipse cx="12" cy="5" rx="7" ry="3" />
        <path d="M5 5v7c0 1.66 3.13 3 7 3s7-1.34 7-3V5" />
        <path d="M5 12v7c0 1.66 3.13 3 7 3s7-1.34 7-3v-7" />
      </svg>
    )
  }
  if (key === 'uiux' || /ui|ux|front|design|screen|web/.test(key)) {
    return (
      <svg {...shared}>
        <rect x="3" y="4" width="18" height="16" rx="2.5" />
        <path d="M3 9h18M9 9v11" />
      </svg>
    )
  }
  if (key === 'api' || /api|back|server|service|auth/.test(key)) {
    return (
      <svg {...shared}>
        <path d="m8 7-5 5 5 5" />
        <path d="m16 7 5 5-5 5" />
        <path d="M13.5 4.5 10 19.5" />
      </svg>
    )
  }
  if (key === 'prototype' || /proto|flow|doc|test|qa/.test(key)) {
    return (
      <svg {...shared}>
        <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
        <path d="m10 9 5 3-5 3V9Z" />
      </svg>
    )
  }
  // Generic module glyph for custom modules.
  return (
    <svg {...shared}>
      <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" />
      <path d="M4 7.5 12 12l8-4.5M12 12v9" />
    </svg>
  )
}
