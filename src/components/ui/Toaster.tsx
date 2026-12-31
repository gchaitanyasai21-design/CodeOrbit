'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'

export type ToastTone = 'info' | 'success' | 'warning' | 'error'

export type ToastInput = {
  title: string
  description?: string
  tone?: ToastTone
  actionLabel?: string
  onAction?: () => void
}

type ToastItem = ToastInput & { id: number; tone: ToastTone }

type ToastContextValue = {
  push: (toast: ToastInput) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used inside ToastProvider')
  }
  return context
}

const TONE_STYLES: Record<ToastTone, { border: string; dot: string }> = {
  info: { border: 'border-white/15', dot: 'bg-slate-300' },
  success: { border: 'border-status-green/40', dot: 'bg-status-green' },
  warning: { border: 'border-status-yellow/40', dot: 'bg-status-yellow' },
  error: { border: 'border-status-red/40', dot: 'bg-status-red' }
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const counter = useRef(0)

  const dismiss = useCallback((id: number) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id))
  }, [])

  const push = useCallback(
    (input: ToastInput) => {
      counter.current += 1
      const id = counter.current
      const toast: ToastItem = { ...input, tone: input.tone ?? 'info', id }
      setToasts((previous) => [...previous.slice(-3), toast])
      window.setTimeout(() => dismiss(id), 5600)
    },
    [dismiss]
  )

  const value = useMemo(() => ({ push }), [push])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2.5"
      >
        {toasts.map((toast) => {
          const tone = TONE_STYLES[toast.tone]
          return (
            <div
              key={toast.id}
              role="status"
              className={`animate-toast-in pointer-events-auto relative overflow-hidden rounded-xl border bg-ink-900/95 p-3.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl ${tone.border}`}
            >
              <div className="flex items-start gap-3">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${tone.dot}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug text-white">{toast.title}</p>
                  {toast.description && (
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                      {toast.description}
                    </p>
                  )}
                  {toast.actionLabel && toast.onAction && (
                    <button
                      type="button"
                      onClick={() => {
                        toast.onAction?.()
                        dismiss(toast.id)
                      }}
                      className="mt-2 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs font-medium text-white transition hover:bg-white/10"
                    >
                      {toast.actionLabel}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded-md p-1 text-slate-500 transition hover:text-white"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                    <path
                      d="m6 6 12 12M18 6 6 18"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
