// Provider-independent model interface with two implementations: OpenRouter (preferred) and Anthropic direct. Server-side only: the API key never reaches the browser.
// Everything above this file speaks one format (Anthropic-style blocks); each provider translates to and from its own wire format here.
// `fetchImpl` is injectable so the retry/timeout logic is unit-tested without network access.

export type Block = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> } | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean }
export type Msg = { role: 'user' | 'assistant'; content: string | Block[] }
export type ToolDef = { name: string; description: string; input_schema: Record<string, unknown> }
export type ModelRequest = { model: string; system: string; messages: Msg[]; tools: ToolDef[]; maxTokens?: number }
export type ModelResponse = { content: Block[]; stopReason: string; inputTokens: number; outputTokens: number; costUsd?: number }
export type Provider = (req: ModelRequest) => Promise<ModelResponse>

/** The error code a couple's browser gets for a failed model call. Only timeouts and rate limits get their own message; the exact reason stays in the admin usage log. */
export const clientErrorFor = (code: string) => (code === 'provider_timeout' ? 'ai_timeout' : code === 'provider_http_429' ? 'ai_busy' : 'ai_unavailable')
export class ProviderError extends Error { retryable: boolean; status: number; constructor(m: string, status = 0, retryable = false) { super(m); this.status = status; this.retryable = retryable } }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function anthropicProvider(opts: { apiKey: string; timeoutMs?: number; retries?: number; fetchImpl?: typeof fetch; baseUrl?: string; sleepImpl?: (ms: number) => Promise<void> }): Provider {
  const f = opts.fetchImpl ?? fetch, timeout = opts.timeoutMs ?? 45000, retries = opts.retries ?? 2, wait = opts.sleepImpl ?? sleep
  const url = (opts.baseUrl ?? 'https://api.anthropic.com') + '/v1/messages'
  return async (req) => {
    let last: ProviderError | null = null
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt) await wait(500 * 2 ** (attempt - 1))
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeout)
      try {
        const res = await f(url, { method: 'POST', signal: ctl.signal,
          headers: { 'content-type': 'application/json', 'x-api-key': opts.apiKey, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model: req.model, max_tokens: req.maxTokens ?? 1500, system: req.system, messages: req.messages, tools: req.tools.length ? req.tools : undefined }) })
        if (res.ok) {
          const j = await res.json()
          return { content: (j.content ?? []) as Block[], stopReason: String(j.stop_reason ?? ''), inputTokens: Number(j.usage?.input_tokens ?? 0), outputTokens: Number(j.usage?.output_tokens ?? 0) }
        }
        const retryable = res.status === 429 || res.status >= 500
        last = new ProviderError(`provider_http_${res.status}`, res.status, retryable)
        if (!retryable) throw last
      } catch (e) {
        if (e instanceof ProviderError && !e.retryable) throw e
        last = e instanceof ProviderError ? e : new ProviderError((e as Error)?.name === 'AbortError' ? 'provider_timeout' : 'provider_network', 0, true)
      } finally { clearTimeout(timer) }
    }
    throw last ?? new ProviderError('provider_failed')
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// OpenRouter (https://openrouter.ai): one OpenAI-compatible endpoint for many models. Tool calling uses the OpenAI format,
// so messages are translated from and to the Anthropic-style blocks the rest of the code uses.

type Json = Record<string, unknown>
const textOf = (blocks: Block[]) => blocks.filter((b): b is Extract<Block, { type: 'text' }> => b.type === 'text').map((b) => b.text).join('\n')

export function toOpenAiMessages(system: string, messages: Msg[]): Json[] {
  const out: Json[] = [{ role: 'system', content: system }]
  for (const m of messages) {
    if (typeof m.content === 'string') { out.push({ role: m.role, content: m.content }); continue }
    if (m.role === 'assistant') {
      const text = textOf(m.content)
      const calls = m.content.filter((b): b is Extract<Block, { type: 'tool_use' }> => b.type === 'tool_use')
        .map((b) => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }))
      out.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}) })
    } else {
      for (const b of m.content) if (b.type === 'tool_result') out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: b.content })
      const text = textOf(m.content)
      if (text) out.push({ role: 'user', content: text })
    }
  }
  return out
}

export const toOpenAiTools = (tools: ToolDef[]): Json[] => tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }))

const parseArgs = (a: unknown): Record<string, unknown> => {
  if (a && typeof a === 'object') return a as Record<string, unknown>
  try { const v = JSON.parse(String(a ?? '{}')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} } catch { return {} }
}

/** Turn an OpenRouter chat-completion body into a ModelResponse. Throws ProviderError for an error body (OpenRouter can return one with HTTP 200). */
export function fromOpenAiResponse(j: Json): ModelResponse {
  const err = (j.error ?? (j.choices as Json[] | undefined)?.[0]?.error) as Json | undefined
  if (err) { const code = Number(err.code) || 502; throw new ProviderError(`provider_http_${code}`, code, code === 429 || code === 408 || code >= 500) }
  const choice = (j.choices as Json[] | undefined)?.[0]
  if (!choice) throw new ProviderError('provider_empty', 502, true)
  const msg = (choice.message ?? {}) as Json
  const content: Block[] = []
  const raw = msg.content
  const text = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.map((p) => (p && typeof p === 'object' && typeof (p as Json).text === 'string' ? (p as Json).text : '')).join('') : ''
  if (text.trim()) content.push({ type: 'text', text })
  for (const c of (Array.isArray(msg.tool_calls) ? msg.tool_calls : []) as Json[]) {
    const fn = (c.function ?? {}) as Json
    if (typeof fn.name === 'string' && fn.name) content.push({ type: 'tool_use', id: String(c.id ?? `call_${content.length}`), name: fn.name, input: parseArgs(fn.arguments) })
  }
  const usage = (j.usage ?? {}) as Json
  const cost = Number(usage.cost)
  const finish = String(choice.finish_reason ?? '')
  return { content, stopReason: content.some((b) => b.type === 'tool_use') ? 'tool_use' : finish === 'length' ? 'max_tokens' : 'end_turn',
    inputTokens: Number(usage.prompt_tokens ?? 0) || 0, outputTokens: Number(usage.completion_tokens ?? 0) || 0, ...(Number.isFinite(cost) && usage.cost != null ? { costUsd: cost } : {}) }
}

export function openRouterProvider(opts: { apiKey: string; siteUrl?: string; appName?: string; allowDataCollection?: boolean; timeoutMs?: number; retries?: number; fetchImpl?: typeof fetch; baseUrl?: string; sleepImpl?: (ms: number) => Promise<void> }): Provider {
  const f = opts.fetchImpl ?? fetch, timeout = opts.timeoutMs ?? 60000, retries = opts.retries ?? 2, wait = opts.sleepImpl ?? sleep
  const url = (opts.baseUrl ?? 'https://openrouter.ai/api/v1') + '/chat/completions'
  return async (req) => {
    let last: ProviderError | null = null
    const body = JSON.stringify({
      model: req.model, max_tokens: req.maxTokens ?? 1500, messages: toOpenAiMessages(req.system, req.messages),
      ...(req.tools.length ? { tools: toOpenAiTools(req.tools), tool_choice: 'auto' } : {}),
      usage: { include: true },   // asks OpenRouter to report the real cost of the call
      // Only route to providers that support every parameter we send (tools), and, unless the operator opts out,
      // only to providers that do not store prompts or train on them: these messages contain a couple's private plans.
      provider: { require_parameters: true, ...(opts.allowDataCollection ? {} : { data_collection: 'deny' }) },
    })
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt) await wait(500 * 2 ** (attempt - 1))
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeout)
      try {
        const res = await f(url, { method: 'POST', signal: ctl.signal, body,
          headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}`, 'HTTP-Referer': opts.siteUrl ?? 'https://inviteuonline.pages.dev', 'X-Title': opts.appName ?? 'Nuptera' } })
        if (res.ok) return fromOpenAiResponse(await res.json())
        const retryable = res.status === 429 || res.status === 408 || res.status >= 500
        last = new ProviderError(`provider_http_${res.status}`, res.status, retryable)
        if (!retryable) throw last
      } catch (e) {
        if (e instanceof ProviderError && !e.retryable) throw e
        last = e instanceof ProviderError ? e : new ProviderError((e as Error)?.name === 'AbortError' ? 'provider_timeout' : 'provider_network', 0, true)
      } finally { clearTimeout(timer) }
    }
    throw last ?? new ProviderError('provider_failed')
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// Choosing the provider and the model

export type ProviderKind = 'openrouter' | 'anthropic'
export const DEFAULT_MODELS: Record<ProviderKind, string> = { openrouter: 'anthropic/claude-sonnet-5.6', anthropic: 'claude-sonnet-5-6' }

/** OpenRouter names are "vendor/model"; Anthropic's own are not. A name for the other provider is ignored rather than sent. */
export function isModelFor(kind: ProviderKind, m: unknown): m is string {
  if (typeof m !== 'string') return false
  const v = m.trim()
  if (!v || v.length > 100 || !/^[A-Za-z0-9._:/-]+$/.test(v)) return false
  return kind === 'openrouter' ? /^[^/]+\/[^/]+/.test(v) : !v.includes('/')
}
/** First usable name from `candidates` (agent setting, AI_MODEL, platform setting, ...), else the provider's default. */
export const resolveModel = (kind: ProviderKind, candidates: unknown[]): string => (candidates.find((c) => isModelFor(kind, c)) as string | undefined)?.trim() ?? DEFAULT_MODELS[kind]

/** OpenRouter wins if its key is set; otherwise Anthropic direct; otherwise null (the AI is not configured). */
export function selectProvider(get: (name: string) => string | undefined, fetchImpl?: typeof fetch): { kind: ProviderKind; provider: Provider } | null {
  const or = get('OPENROUTER_API_KEY')?.trim()
  if (or) return { kind: 'openrouter', provider: openRouterProvider({ apiKey: or, siteUrl: get('APP_URL')?.trim() || undefined, allowDataCollection: get('OPENROUTER_ALLOW_DATA_COLLECTION') === 'true', fetchImpl }) }
  const an = get('ANTHROPIC_API_KEY')?.trim()
  if (an) return { kind: 'anthropic', provider: anthropicProvider({ apiKey: an, fetchImpl }) }
  return null
}
