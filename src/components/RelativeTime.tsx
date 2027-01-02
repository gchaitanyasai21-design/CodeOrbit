'use client'

import { useEffect, useState } from 'react'

export function formatRelative(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime()
  if (!Number.isFinite(then)) return 'just now'
  const seconds = Math.max(0, Math.round((now - then) / 1000))
  if (seconds < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** Renders a relative timestamp without server/client hydration mismatches. */
export function RelativeTime({ iso, className }: { iso: string; className?: string }) {
  const [label, setLabel] = useState<string | null>(null)
  const [title, setTitle] = useState<string | undefined>(undefined)

  useEffect(() => {
    setLabel(formatRelative(iso))
    setTitle(new Date(iso).toLocaleString('en-US'))
    const timer = window.setInterval(() => setLabel(formatRelative(iso)), 30_000)
    return () => window.clearInterval(timer)
  }, [iso])

  return (
    <time dateTime={iso} className={className} title={title}>
      {label ?? '…'}
    </time>
  )
}
