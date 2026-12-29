// Provider-independent model interface plus an Anthropic implementation. Server-side only: the API key never reaches the browser.
// `fetchImpl` is injectable so the retry/timeout logic is unit-tested without network access.

export type Block = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> } | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean }
export type Msg = { role: 'user' | 'assistant'; content: string | Block[] }
export type ToolDef = { name: string; description: string; input_schema: Record<string, unknown> }
export type ModelRequest = { model: string; system: string; messages: Msg[]; tools: ToolDef[]; maxTokens?: number }
export type ModelResponse = { content: Block[]; stopReason: string; inputTokens: number; outputTokens: number }
export type Provider = (req: ModelRequest) => Promise<ModelResponse>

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
