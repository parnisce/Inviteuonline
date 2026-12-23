// POST (user JWT). Cancels at the provider first, then in our database. Wedding data is never deleted.
import { admin, cors, env, json, requireUser } from '../_shared/common.ts'

Deno.serve(async (req) => {
  const c = cors(req)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, c)
  try {
    const user = await requireUser(req)
    if (!user) return json({ error: 'unauthorized' }, 401, c)
    const db = admin()
    const { data: sub } = await db.from('subscriptions').select('provider,provider_subscription_id,status').eq('user_id', user.id).maybeSingle()
    if (!sub) return json({ error: 'no_subscription' }, 400, c)
    if (sub.provider === 'stripe' && sub.provider_subscription_id && sub.status !== 'cancelled') {
      const r = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(sub.provider_subscription_id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}` } })
      if (!r.ok && r.status !== 404) return json({ error: 'provider_error' }, 502, c)
    }
    const { error } = await db.rpc('provider_cancelled', { p_user: user.id })
    if (error) throw error
    return json({ ok: true }, 200, c)
  } catch (e) { console.error('cancel-subscription', (e as Error).message); return json({ error: 'server_error' }, 500, c) }
})
