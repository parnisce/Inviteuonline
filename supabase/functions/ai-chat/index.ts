// POST { wedding_id, agent_id, message, conversation_id? }   (user JWT required)
// Order of checks matters: identity → shape → rate limit → ai_authorize (SQL: switch, account, membership, plan, quota) → model.
// The wedding id from the browser is only a REQUEST; ai_authorize proves this user is an owner/partner of it before anything is read.
import { admin, cors, env, json, requireUser } from '../_shared/common.ts'
import { buildSystemPrompt, isAgentId } from '../_shared/ai/agents.ts'
import { estimateCostUsd, fence, safeText, trimHistory } from '../_shared/ai/logic.ts'
import { runAgent } from '../_shared/ai/loop.ts'
import { ProviderError, clientErrorFor, resolveModel, selectProvider, type Msg } from '../_shared/ai/provider.ts'
import { toolsFor } from '../_shared/ai/tools.ts'
import { relevantMemories, supabaseEmbedder } from '../_shared/ai/embeddings.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HTTP: Record<string, number> = { ai_disabled: 503, account_inactive: 403, forbidden: 403, plan_required: 402, quota_exceeded: 429, agent_quota_exceeded: 429 }
const manilaToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)

Deno.serve(async (req) => {
  const c = cors(req)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, c)
  const started = Date.now()
  try {
    const user = await requireUser(req)
    if (!user) return json({ error: 'unauthorized' }, 401, c)
    const body = await req.json().catch(() => ({})) as Record<string, unknown>
    const weddingId = String(body.wedding_id ?? ''), message = safeText(body.message, 4000), asked = body.agent_id
    const conversationIn = body.conversation_id ? String(body.conversation_id) : null
    if (!UUID.test(weddingId) || !message || (conversationIn && !UUID.test(conversationIn)) || (asked !== undefined && !isAgentId(asked))) return json({ error: 'invalid_request' }, 400, c)

    const db = admin()
    const rl = await db.rpc('rate_limit', { p_key: `ai:${user.id}`, p_max: 20, p_seconds: 60 })
    if (rl.error) return json({ error: /rate_limited/.test(rl.error.message) ? 'rate_limited' : 'server_error' }, /rate_limited/.test(rl.error.message) ? 429 : 500, c)

    const gate = await db.rpc('ai_authorize', { p_user: user.id, p_wedding: weddingId })
    if (gate.error) return json({ error: 'server_error' }, 500, c)
    if (!gate.data?.ok) {
      const reason = String(gate.data?.reason ?? 'forbidden')
      if (reason !== 'ai_disabled') await db.from('ai_usage_logs').insert({ wedding_id: reason === 'forbidden' ? null : weddingId, user_id: user.id, status: 'blocked', error: reason })
      return json({ error: reason, limit: gate.data?.limit, used: gate.data?.used }, HTTP[reason] ?? 403, c)
    }

    // Conversation: an existing one must belong to this user AND this wedding; its agent wins over the request.
    let conversationId = conversationIn, agentId = (asked as string | undefined) ?? 'nia'
    if (conversationId) {
      const { data } = await db.from('ai_conversations').select('id,agent_id').eq('id', conversationId).eq('user_id', user.id).eq('wedding_id', weddingId).maybeSingle()
      if (!data) return json({ error: 'not_found' }, 404, c)
      agentId = data.agent_id
    }
    if (!isAgentId(agentId)) return json({ error: 'invalid_request' }, 400, c)
    const { data: agent } = await db.from('ai_agents').select('id,instructions,model,enabled').eq('id', agentId).maybeSingle()
    if (!agent || !agent.enabled) return json({ error: 'agent_disabled' }, 403, c)
    // Optional per-agent monthly cap per wedding (set by a super admin). Checked before anything is created or sent to the model.
    const cap = await db.rpc('ai_agent_quota_ok', { p_wedding: weddingId, p_agent: agentId })
    if (cap.error) return json({ error: 'server_error' }, 500, c)
    if (!cap.data?.ok) {
      await db.from('ai_usage_logs').insert({ wedding_id: weddingId, user_id: user.id, agent_id: agentId, status: 'blocked', error: 'agent_quota_exceeded' })
      return json({ error: 'agent_quota_exceeded', limit: cap.data?.cap, used: cap.data?.used }, 429, c)
    }
    if (!conversationId) {
      const ins = await db.from('ai_conversations').insert({ wedding_id: weddingId, user_id: user.id, agent_id: agentId, title: message.slice(0, 60) }).select('id').single()
      if (ins.error) return json({ error: 'server_error' }, 500, c)
      conversationId = ins.data.id
    }

    const chosen = selectProvider((k) => env(k, false))   // OpenRouter if OPENROUTER_API_KEY is set, else Anthropic direct
    if (!chosen) return json({ error: 'ai_not_configured' }, 503, c)

    const embedder = supabaseEmbedder()
    const [{ data: w }, recall, { data: past }, { data: setting }] = await Promise.all([
      db.from('weddings').select('couple_name,wedding_date,venue').eq('id', weddingId).maybeSingle(),
      relevantMemories(db, embedder, weddingId, message),
      db.from('ai_messages').select('role,content').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(30),
      db.from('platform_settings').select('value').eq('key', 'ai_default_model').maybeSingle(),
    ])
    const model = resolveModel(chosen.kind, [agent.model, env('AI_MODEL', false), setting?.value])   // a name meant for the other provider is skipped
    const today = manilaToday()
    const system = buildSystemPrompt({ id: agentId, instructions: agent.instructions }, { today, coupleName: safeText(w?.couple_name, 120) || 'the couple', weddingDate: w?.wedding_date ?? null, venue: w?.venue ?? null,
      memories: recall.rows.map((m: { kind: string; content: string }) => `- [${m.kind}] ${fence('saved_memory', m.content, 300)}`) })
    const history: Msg[] = trimHistory(((past ?? []) as { role: string; content: string }[]).reverse().filter((m) => m.role === 'user' || m.role === 'assistant')).map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))
    history.push({ role: 'user', content: message })
    await db.from('ai_messages').insert({ conversation_id: conversationId, wedding_id: weddingId, role: 'user', content: message })

    const before = new Date().toISOString()
    let result
    try {
      result = await runAgent({ provider: chosen.provider, model, system, history, tools: toolsFor(agentId, { db, weddingId, userId: user.id, conversationId: conversationId!, agentId, today, embedder }) })
    } catch (e) {
      const code = e instanceof ProviderError ? e.message : 'ai_failed'
      await db.from('ai_usage_logs').insert({ wedding_id: weddingId, user_id: user.id, agent_id: agentId, model, status: 'error', error: code, duration_ms: Date.now() - started })
      return json({ error: clientErrorFor(code), conversation_id: conversationId }, 502, c)
    }
    await db.from('ai_messages').insert({ conversation_id: conversationId, wedding_id: weddingId, role: 'assistant', content: result.text.slice(0, 20000), tool_calls: result.toolTrace })
    await db.from('ai_conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId)
    await db.from('ai_usage_logs').insert({ wedding_id: weddingId, user_id: user.id, agent_id: agentId, model, input_tokens: result.inputTokens, output_tokens: result.outputTokens,
      est_cost_usd: result.costUsd ?? estimateCostUsd(result.inputTokens, result.outputTokens, Number(env('AI_PRICE_IN_PER_MTOK', false)) || 0, Number(env('AI_PRICE_OUT_PER_MTOK', false)) || 0), duration_ms: Date.now() - started, status: 'ok' })
    const { data: actions } = await db.from('ai_action_requests').select('id,title,description,action_type,expires_at').eq('conversation_id', conversationId).eq('status', 'pending').gte('created_at', before)
    return json({ conversation_id: conversationId, reply: result.text, actions: actions ?? [], agent: agentId }, 200, c)
  } catch (_e) {
    return json({ error: 'server_error' }, 500, c)
  }
})
