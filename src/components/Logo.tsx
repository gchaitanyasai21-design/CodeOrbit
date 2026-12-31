import Link from 'next/link'

type LogoProps = {
  href?: string
  compact?: boolean
}

export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="6.5" fill="#8b5cf6" />
      <circle cx="24" cy="24" r="10.5" stroke="#8b5cf6" strokeOpacity="0.4" strokeWidth="1.6" />
      <circle cx="9" cy="9" r="3.4" fill="#34d399" />
      <circle cx="39" cy="9" r="3.4" fill="#fbbf24" />
      <circle cx="9" cy="39" r="3.4" fill="#64748b" />
      <circle cx="39" cy="39" r="3.4" fill="#f87171" />
      <path
        d="M24 24 9 9m15 15L39 9M24 24 9 39m15-15 15 15"
        stroke="#ffffff"
        strokeOpacity="0.28"
        strokeWidth="1.6"
      />
    </svg>
  )
}

export function Logo({ href = '/', compact = false }: LogoProps) {
  const content = (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      {!compact && (
        <span className="text-[17px] font-semibold tracking-tight text-white">
          Code<span className="text-accent-soft">Orbit</span>
        </span>
      )}
    </span>
  )

  if (!href) return content

  return (
    <Link href={href} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/50">
      {content}
    </Link>
  )
}
