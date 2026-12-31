'use client'

import dynamic from 'next/dynamic'
import { useRef } from 'react'

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2.5 bg-ink-950 text-xs text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/15 border-t-accent-bright" />
      Loading editor…
    </div>
  )
})

type CodeEditorProps = {
  value: string
  onChange: (value: string) => void
  language: string
  path: string
  onFocus?: () => void
  onBlur?: () => void
}

export function CodeEditor({
  value,
  onChange,
  language,
  path,
  onFocus,
  onBlur
}: CodeEditorProps) {
  const handlersRef = useRef({ onFocus, onBlur })
  handlersRef.current = { onFocus, onBlur }

  return (
    <MonacoEditor
      height="100%"
      path={path}
      language={language}
      value={value}
      onChange={(next: string | undefined) => onChange(next ?? '')}
      onMount={(editor) => {
        editor.onDidFocusEditorText(() => handlersRef.current.onFocus?.())
        editor.onDidBlurEditorText(() => handlersRef.current.onBlur?.())
      }}
      beforeMount={(monaco) => {
        monaco.editor.defineTheme('codeorbit', {
          base: 'vs-dark',
          inherit: true,
          rules: [],
          colors: {
            'editor.background': '#0b0d12',
            'editor.lineHighlightBackground': '#121722',
            'editorLineNumber.foreground': '#3b445c',
            'editorLineNumber.activeForeground': '#c4b5fd',
            'editor.selectionBackground': '#8b5cf655',
            'editor.inactiveSelectionBackground': '#8b5cf62e',
            'editorCursor.foreground': '#a78bfa',
            'editorIndentGuide.background1': '#1b2030',
            'editorIndentGuide.activeBackground1': '#343d57',
            'editorWidget.background': '#0f1219',
            'editorWidget.border': '#252c40',
            'input.background': '#0b0d12',
            'scrollbarSlider.background': '#252c4080',
            'scrollbarSlider.hoverBackground': '#343d57aa'
          }
        })
      }}
      theme="codeorbit"
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        fontFamily: 'var(--font-jetbrains-mono), ui-monospace, monospace',
        fontLigatures: true,
        lineHeight: 21,
        padding: { top: 14, bottom: 14 },
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        automaticLayout: true,
        tabSize: 2,
        wordWrap: 'on',
        renderLineHighlight: 'all',
        cursorBlinking: 'smooth',
        scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        glyphMargin: false,
        folding: false,
        contextmenu: false,
        fixedOverflowWidgets: true
      }}
    />
  )
}
