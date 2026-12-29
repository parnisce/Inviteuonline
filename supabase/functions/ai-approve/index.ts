// POST { action_id, decision: 'approve' | 'reject' }   (user JWT required)
// All the real checks (membership, expiry, status, subscription, idempotency) happen inside ai_resolve_action() in one transaction.
import { admin, cors, json, requireUser } from '../_shared/common.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STATUS: Record<string, number> = { forbidden: 403, not_found: 404, subscription_inactive: 402, expired: 410 }

Deno.serve(async (req) => {
  const c = cors(req)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, c)
  try {
    const user = await requireUser(req)
    if (!user) return json({ error: 'unauthorized' }, 401, c)
    const body = await req.json().catch(() => ({})) as Record<string, unknown>
    const id = String(body.action_id ?? ''), decision = body.decision
    if (!UUID.test(id) || (decision !== 'approve' && decision !== 'reject')) return json({ error: 'invalid_request' }, 400, c)
    const db = admin()
    const rl = await db.rpc('rate_limit', { p_key: `ai-approve:${user.id}`, p_max: 30, p_seconds: 60 })
    if (rl.error) return json({ error: /rate_limited/.test(rl.error.message) ? 'rate_limited' : 'server_error' }, /rate_limited/.test(rl.error.message) ? 429 : 500, c)
    const { data, error } = await db.rpc('ai_resolve_action', { p_action: id, p_user: user.id, p_decision: decision })
    if (error || !data) return json({ error: 'server_error' }, 500, c)
    return json(data, data.ok ? 200 : (STATUS[String(data.error)] ?? 409), c)
  } catch (_e) {
    return json({ error: 'server_error' }, 500, c)
  }
})
