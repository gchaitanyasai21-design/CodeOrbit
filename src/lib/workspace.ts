import type { ModuleKey } from '@/lib/types'

const EXTENSION_LANGUAGES: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  css: 'css',
  scss: 'scss',
  html: 'html',
  md: 'markdown',
  mdx: 'markdown',
  sql: 'sql',
  py: 'python',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'shell',
  prisma: 'prisma',
  graphql: 'graphql',
  gql: 'graphql',
  txt: 'plaintext'
}

/** Monaco language id from a file extension. */
export function languageForPath(path: string): string {
  const file = path.split('/').pop() ?? ''
  const extension = file.includes('.') ? file.split('.').pop()?.toLowerCase() ?? '' : ''
  return EXTENSION_LANGUAGES[extension] ?? 'plaintext'
}

/** Default repository file path when a task has no saved draft. */
export function defaultFilePath(module: ModuleKey): string {
  switch (module) {
    case 'database':
      return 'supabase/schema.sql'
    case 'uiux':
      return 'src/ui/screen.tsx'
    case 'api':
      return 'src/api/handler.ts'
    case 'prototype':
      return 'docs/prototype.md'
    default:
      return `src/${module}/index.ts`
  }
}

/** Small starter template for a new task draft. */
export function starterContent(module: ModuleKey, taskTitle: string): string {
  const title = taskTitle.replace(/\s+/g, ' ').trim() || 'Task'

  switch (module) {
    case 'database':
      return `-- ${title}\n-- Describe the tables, columns, constraints and indexes here.\n\n`
    case 'uiux':
      return `// ${title}\n// Build the screen or component here.\n\nexport function Screen() {\n  return (\n    <main>\n      <h1>${title}</h1>\n    </main>\n  )\n}\n`
    case 'api':
      return `// ${title}\n// Implement the route handler or service here.\n\nexport async function handler(request: Request) {\n  const url = new URL(request.url)\n  return Response.json({ ok: true, path: url.pathname })\n}\n`
    case 'prototype':
      return `# ${title}\n\n## Goal\n\n## User flow\n\n1. \n\n## Notes\n\n`
    default:
      return `// ${title}\n// Module: ${module}\n// Write the code for this task here.\n\nexport const task = ${JSON.stringify(title)}\n`
  }
}

/** Returns an error message, or null when the repository path is valid. */
export function validateFilePath(input: string): string | null {
  const path = input.trim()
  if (path.length === 0) return 'Enter a file path.'
  if (path.length > 200) return 'File path must be 200 characters or fewer.'
  if (path.startsWith('/') || path.endsWith('/')) {
    return 'Use a relative file path without a leading or trailing slash.'
  }
  if (path.includes('\\')) return 'Use forward slashes in the file path.'
  const parts = path.split('/')
  if (parts.some((part) => part === '' || part === '.' || part === '..')) {
    return 'File path can not contain empty, "." or ".." segments.'
  }
  if (!/^[A-Za-z0-9_./-]+$/.test(path)) {
    return 'File path can only use letters, numbers, dots, dashes, underscores and slashes.'
  }
  return null
}
