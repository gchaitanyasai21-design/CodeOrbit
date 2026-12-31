'use client'

import { useState } from 'react'

type CopyButtonProps = {
  value: string
  label: string
  copiedLabel?: string
  className?: string
}

export function CopyButton({
  value,
  label,
  copiedLabel = 'Copied',
  className
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)

  async function copy() {
    setFailed(false)
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setFailed(true)
      window.setTimeout(() => setFailed(false), 1800)
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={
        className ??
        'inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:text-white'
      }
    >
      {failed ? (
        'Copy failed'
      ) : copied ? (
        <>
          <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5 text-status-green" aria-hidden="true">
            <path d="m5 13 4 4L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {copiedLabel}
        </>
      ) : (
        <>
          <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
            <rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M5 15V6a2 2 0 0 1 2-2h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          {label}
        </>
      )}
    </button>
  )
}
