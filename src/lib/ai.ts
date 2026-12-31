import type { AiIssue } from '@/lib/types'

export class AiError extends Error {
  status: number
  code: string
  hint: string | null

  constructor(message: string, status = 502, code = 'ai_error', hint: string | null = null) {
    super(message)
    this.name = 'AiError'
    this.status = status
    this.code = code
    this.hint = hint
  }
}

type AiProvider = 'groq' | 'gemini'

type AiConfig = {
  provider: AiProvider
  label: string
  apiKey: string
  keyEnv: string
  baseUrl: string
  model: string
  modelEnv: string
  timeoutMs: number
  lowReasoning: boolean
}

const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1'
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b'
const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai'
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'

function envValue(name: string): string {
  return (process.env[name] ?? '').trim()
}

/**
 * Returns the AI providers in fallback order: Groq first, then Google Gemini.
 * A provider is included only when its API key is set on the server.
 * The per-call timeouts leave room for the next provider inside the route limit.
 */
export function getAiConfigs(): AiConfig[] {
  const configs: AiConfig[] = []
  const groqKey = envValue('GROQ_API_KEY')
  if (groqKey) {
    configs.push({
      provider: 'groq',
      label: 'Groq',
      apiKey: groqKey,
      keyEnv: 'GROQ_API_KEY',
      baseUrl: DEFAULT_GROQ_BASE_URL,
      model: envValue('AI_MODEL') || DEFAULT_GROQ_MODEL,
      modelEnv: 'AI_MODEL',
      timeoutMs: 22_000,
      lowReasoning: false
    })
  }
  const geminiKey = envValue('GEMINI_API_KEY')
  if (geminiKey) {
    configs.push({
      provider: 'gemini',
      label: 'Google Gemini',
      apiKey: geminiKey,
      keyEnv: 'GEMINI_API_KEY',
      baseUrl: DEFAULT_GEMINI_BASE_URL,
      model: envValue('GEMINI_MODEL') || DEFAULT_GEMINI_MODEL,
      modelEnv: 'GEMINI_MODEL',
      timeoutMs: 28_000,
      lowReasoning: true
    })
  }
  return configs
}

export function isAiConfigured(): boolean {
  return getAiConfigs().length > 0
}

export const INTEGRATION_SYSTEM_PROMPT = `You are an AI integration agent. Your job is to adapt submitted code so it fits the current main branch of a repository and is ready to merge. Keep the author's intent and features. Fix only integration problems: broken or missing imports, renamed or missing symbols, type errors, duplicate declarations, clashes with existing files, and merge conflicts. Do not redesign the feature. Do not remove working behavior. If the code can not be adapted safely, set needs_human_decision to true and explain why.

Respond ONLY with valid JSON. Do not add markdown, comments or text outside the JSON. The JSON object must have this exact shape:
{
  "summary": "one or two clear sentences about what you changed and why",
  "needs_human_decision": false,
  "decision_reason": null,
  "files": [
    {
      "path": "path of the submitted file",
      "content": "the full adapted file content",
      "note": "short note on what changed, or null"
    }
  ],
  "issues": [
    {
      "severity": "error" | "warning" | "info",
      "file": "path of the file",
      "line": 12,
      "message": "what was wrong",
      "suggestion": "how you fixed it or how to fix it"
    }
  ]
}

Rules:
- Return every submitted file with its full adapted content and the exact submitted path.
- Do not create new files. Do not use paths outside the submitted file list.
- Leave code that already fits main unchanged.
- Set needs_human_decision to true when the change is risky, ambiguous, or you can not return a valid full file.
- List integration problems you found (fixed or not) in issues. Use [] when there are none.`

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')

  try {
    return asRecord(JSON.parse(cleaned))
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return asRecord(JSON.parse(cleaned.slice(start, end + 1)))
      } catch {
        return null
      }
    }
    return null
  }
}

function parseIssues(value: unknown): AiIssue[] {
  const issues: AiIssue[] = []
  if (!Array.isArray(value)) return issues

  for (const item of value) {
    const record = asRecord(item)
    if (!record) continue
    const message = typeof record.message === 'string' ? record.message.trim() : ''
    if (!message) continue

    const severityRaw = typeof record.severity === 'string' ? record.severity.toLowerCase() : ''
    const severity: AiIssue['severity'] =
      severityRaw === 'error' || severityRaw === 'warning' || severityRaw === 'info'
        ? severityRaw
        : 'warning'

    const lineValue =
      typeof record.line === 'number' && Number.isFinite(record.line)
        ? Math.max(1, Math.trunc(record.line))
        : null

    issues.push({
      severity,
      ...(typeof record.file === 'string' && record.file.trim().length > 0
        ? { file: record.file.trim() }
        : {}),
      line: lineValue,
      message,
      ...(typeof record.suggestion === 'string' && record.suggestion.trim().length > 0
        ? { suggestion: record.suggestion.trim() }
        : {})
    })
  }

  return issues.slice(0, 25)
}

export type IntegrationInput = {
  taskTitle: string
  taskDescription: string | null
  moduleLabel: string
  repoLabel: string
  baseBranch: string
  repoPaths: string[]
  packageScripts: string | null
  files: { path: string; submitted: string; base: string | null }[]
  originalDiff: string | null
}

export type IntegrationPlanFile = {
  path: string
  content: string
  note: string | null
}

export type IntegrationPlan = {
  summary: string
  needsHumanDecision: boolean
  decisionReason: string | null
  files: IntegrationPlanFile[]
  issues: AiIssue[]
}

function truncate(text: string, limit: number): { text: string; truncated: boolean } {
  if (text.length <= limit) return { text, truncated: false }
  return { text: `${text.slice(0, limit)}\n... (truncated)`, truncated: true }
}

/** Builds a trimmed prompt that fits free-tier token limits. */
export function buildIntegrationPrompt(input: IntegrationInput): string {
  const sections: string[] = []

  sections.push(
    [
      `Repository: ${input.repoLabel}`,
      `Main branch: ${input.baseBranch}`,
      `Module: ${input.moduleLabel}`,
      `Task: ${input.taskTitle}`,
      `Task description: ${input.taskDescription?.trim() || 'No description was provided.'}`
    ].join('\n')
  )

  if (input.repoPaths.length > 0) {
    const { text } = truncate(input.repoPaths.slice(0, 150).join('\n'), 2500)
    sections.push(`Files on main (partial list):\n${text}`)
  }

  if (input.packageScripts) {
    sections.push(`package.json scripts:\n${truncate(input.packageScripts, 1000).text}`)
  }

  const perFileLimit = 5000
  const totalContentLimit = 15000
  let used = 0

  for (const file of input.files) {
    const remaining = Math.max(0, totalContentLimit - used)
    if (remaining < 400) break
    const half = Math.floor(remaining / 2)
    const base =
      file.base === null
        ? 'This file does not exist on main yet (new file).'
        : `\`\`\`\n${truncate(file.base, Math.min(perFileLimit, half)).text}\n\`\`\``
    const submitted = `\`\`\`\n${
      truncate(file.submitted, Math.min(perFileLimit, half)).text
    }\n\`\`\``
    sections.push(
      `File: ${file.path}\nCurrent main version:\n${base}\nSubmitted version:\n${submitted}`
    )
    used += Math.min(file.base?.length ?? 0, half) + Math.min(file.submitted.length, half)
  }

  if (input.originalDiff && input.originalDiff.trim().length > 0 && used < totalContentLimit) {
    const rest = Math.max(1000, totalContentLimit - used)
    sections.push(
      `Submitted pull request diff (reference):\n\`\`\`diff\n${
        truncate(input.originalDiff, Math.min(4000, rest)).text
      }\n\`\`\``
    )
  }

  sections.push('Return the adapted files as the JSON object described in your instructions.')
  return sections.join('\n\n')
}

/** Validates the model output and keeps only submitted file paths. */
export function parseIntegration(
  raw: string,
  submittedFiles: { path: string; content: string }[]
): IntegrationPlan {
  const fallbackFiles: IntegrationPlanFile[] = submittedFiles.map((file) => ({
    path: file.path,
    content: file.content,
    note: 'Kept the submitted content.'
  }))

  const parsed = parseJsonObject(raw)
  if (!parsed) {
    return {
      summary: 'The AI integration agent returned an unreadable response. Try again or review the code manually.',
      needsHumanDecision: true,
      decisionReason: 'The AI response was not valid JSON.',
      files: fallbackFiles,
      issues: []
    }
  }

  const allowed = new Map(submittedFiles.map((file) => [file.path, file.content]))
  const returned = new Map<string, IntegrationPlanFile>()

  if (Array.isArray(parsed.files)) {
    for (const item of parsed.files) {
      const record = asRecord(item)
      if (!record) continue
      const path = typeof record.path === 'string' ? record.path.trim().replace(/^\.\//, '') : ''
      if (!path || !allowed.has(path)) continue
      const content = typeof record.content === 'string' ? record.content : null
      if (content === null || content.length === 0 || content.length > 300_000) continue
      const note =
        typeof record.note === 'string' && record.note.trim().length > 0
          ? record.note.trim()
          : null
      returned.set(path, { path, content, note })
    }
  }

  const files: IntegrationPlanFile[] = submittedFiles.map((file) => {
    const adapted = returned.get(file.path)
    if (adapted) return adapted
    return {
      path: file.path,
      content: file.content,
      note: 'The AI did not return this file; the submitted content was kept.'
    }
  })

  const needsHumanDecision = parsed.needs_human_decision === true
  const reasonRaw = typeof parsed.decision_reason === 'string' ? parsed.decision_reason.trim() : ''
  const decisionReason = needsHumanDecision
    ? reasonRaw || 'The AI agent asked for a human decision.'
    : null

  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
      ? parsed.summary.trim()
      : needsHumanDecision
        ? 'The AI agent could not adapt the code safely.'
        : 'The AI agent adapted the submitted code to fit main.'

  return {
    summary,
    needsHumanDecision,
    decisionReason,
    files,
    issues: parseIssues(parsed.issues)
  }
}

async function callOpenAiCompatible(
  config: AiConfig,
  input: { system: string; user: string; maxTokens: number },
  useJsonMode: boolean,
  useLowReasoning: boolean
): Promise<{ ok: true; text: string } | { ok: false; status: number; raw: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), config.timeoutMs)
  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.1,
        max_tokens: input.maxTokens,
        ...(useLowReasoning ? { reasoning_effort: 'low' } : {}),
        ...(useJsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: input.system },
          { role: 'user', content: input.user }
        ]
      }),
      signal: controller.signal
    })

    const payload: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      const record = asRecord(payload)
      const errorRecord = asRecord(record?.error)
      const raw =
        typeof errorRecord?.message === 'string'
          ? errorRecord.message
          : typeof record?.error === 'string'
            ? record.error
            : ''
      return { ok: false, status: response.status, raw }
    }

    const record = asRecord(payload)
    const choices = Array.isArray(record?.choices) ? record.choices : []
    const first = asRecord(choices[0])
    const message = asRecord(first?.message)
    const content = message?.content
    if (typeof content === 'string') return { ok: true, text: content }
    if (Array.isArray(content)) {
      const text = content
        .map((part) => (typeof asRecord(part)?.text === 'string' ? String(asRecord(part)?.text) : ''))
        .join('\n')
      return { ok: true, text }
    }
    return { ok: true, text: '' }
  } finally {
    clearTimeout(timer)
  }
}

type ChatInput = { system: string; user: string; maxTokens: number }

/** Calls one provider and turns every failure into an AiError. */
async function callProvider(config: AiConfig, input: ChatInput): Promise<string> {
  let result: Awaited<ReturnType<typeof callOpenAiCompatible>> | null = null
  let useJsonMode = true
  let useLowReasoning = config.lowReasoning

  try {
    // Ask for JSON mode (and low reasoning on Gemini) first. If the model rejects
    // one of these fields, retry once without it.
    for (let step = 0; step < 3; step++) {
      result = await callOpenAiCompatible(config, input, useJsonMode, useLowReasoning)
      if (result.ok) {
        if (result.text.trim().length > 0) return result.text
        throw new AiError(`${config.label} returned an empty answer.`, 502, 'ai_error')
      }
      if (
        result.status === 400 &&
        useLowReasoning &&
        /reasoning_effort|reasoning/i.test(result.raw)
      ) {
        useLowReasoning = false
        continue
      }
      if (result.status === 400 && useJsonMode && /response_format|json/i.test(result.raw)) {
        useJsonMode = false
        continue
      }
      break
    }
  } catch (cause) {
    if (cause instanceof AiError) throw cause
    if ((cause as Error | null)?.name === 'AbortError') {
      throw new AiError(`${config.label} took too long to answer.`, 504, 'ai_timeout')
    }
    throw new AiError(`${config.label} did not respond.`, 502, 'ai_error')
  }

  if (!result) {
    throw new AiError(`${config.label} returned an empty answer.`, 502, 'ai_error')
  }

  const { status, raw } = result
  if (status === 401 || status === 403) {
    throw new AiError(
      `${config.label} rejected ${config.keyEnv}. Check the key and restart the server.`,
      502,
      'ai_auth'
    )
  }
  if (status === 429) {
    throw new AiError(
      `${config.label} rate limit reached.`,
      429,
      'ai_rate_limit',
      'Free tiers limit requests per minute, tokens per minute and requests per day.'
    )
  }
  if (status === 404 || /does not exist|not found|decommissioned/i.test(raw)) {
    throw new AiError(
      `The configured ${config.label} model "${config.model}" was not found. Check ${config.modelEnv}.`,
      502,
      'ai_model'
    )
  }
  throw new AiError(
    `${config.label} request failed: ${raw || `HTTP ${status}`}`,
    502,
    'ai_error'
  )
}

/**
 * Calls the configured LLMs in fallback order (Groq, then Google Gemini) and returns
 * plain text. The next provider starts when the current one hits a rate limit, a
 * timeout, a key error, a missing model, an empty answer or any other failure.
 */
export async function callLlm(input: ChatInput): Promise<string> {
  const configs = getAiConfigs()
  if (configs.length === 0) {
    throw new AiError(
      'AI is not configured on the server. Add GROQ_API_KEY or GEMINI_API_KEY to .env.local and restart the server.',
      503,
      'ai_not_configured',
      'Create free keys at https://console.groq.com and https://aistudio.google.com/apikey.'
    )
  }

  const failures: { label: string; error: AiError }[] = []
  for (const config of configs) {
    try {
      return await callProvider(config, input)
    } catch (cause) {
      const error =
        cause instanceof AiError
          ? cause
          : new AiError(`${config.label} request failed.`, 502, 'ai_error')
      failures.push({ label: config.label, error })
    }
  }

  if (failures.length === 1) throw failures[0].error

  const summary = failures
    .map((item) => `${item.label}: ${item.error.message}`)
    .join(' | ')
  const allRateLimited = failures.every((item) => item.error.code === 'ai_rate_limit')
  const last = failures[failures.length - 1].error
  throw new AiError(
    `All AI providers failed. ${summary}`,
    allRateLimited ? 429 : last.status,
    allRateLimited ? 'ai_rate_limit' : 'ai_all_failed',
    'Try again in a minute. Free tiers limit requests per minute, tokens per minute and requests per day.'
  )
}

/** Asks the AI integration agent to adapt the submitted files to main. */
export async function adaptCode(input: IntegrationInput): Promise<IntegrationPlan> {
  const raw = await callLlm({
    system: INTEGRATION_SYSTEM_PROMPT,
    user: buildIntegrationPrompt(input),
    maxTokens: 3200
  })
  return parseIntegration(
    raw,
    input.files.map((file) => ({ path: file.path, content: file.submitted }))
  )
}
