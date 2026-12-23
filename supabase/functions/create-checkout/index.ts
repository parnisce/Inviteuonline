// POST { plan, billing, provider, promo? }  (user JWT required)
// The price is computed HERE from the plans table + promo table. The browser never supplies an amount.
import { admin, appUrl, cors, env, json, requireUser } from '../_shared/common.ts'
import { computePrice, isBilling } from '../_shared/pricing.ts'

Deno.serve(async (req) => {
  const c = cors(req)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, c)
  try {
    const user = await requireUser(req)
    if (!user) return json({ error: 'unauthorized' }, 401, c)
    const body = await req.json().catch(() => ({}))
    const { plan: planId, billing, provider } = body as Record<string, string>
    const promo = typeof body.promo === 'string' && body.promo.trim() ? body.promo.trim().slice(0, 40) : null
    if (!isBilling(billing) || !['xendit', 'stripe'].includes(provider) || typeof planId !== 'string') return json({ error: 'invalid_request' }, 400, c)

    const db = admin()
    const { data: plan } = await db.from('plans').select('id,name,monthly_price,annual_price,currency,is_active').eq('id', planId).maybeSingle()
    if (!plan || !plan.is_active) return json({ error: 'plan_unavailable' }, 400, c)
    const { data: sub } = await db.from('subscriptions').select('id,status').eq('user_id', user.id).maybeSingle()
    if (!sub) return json({ error: 'no_workspace' }, 400, c)

    // throttle: at most 10 checkout attempts per hour per user
    const { count } = await db.from('payments').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', new Date(Date.now() - 3600_000).toISOString())
    if ((count ?? 0) >= 10) return json({ error: 'too_many_attempts' }, 429, c)

    let pct = 0
    if (promo) {
      const { data: p } = await db.from('promo_codes').select('discount_percent,plan_id,max_redemptions,redeemed_count,expires_at,is_active').ilike('code', promo.replace(/[%_]/g, '\\$&')).maybeSingle()
      const ok = p && p.is_active && (!p.expires_at || new Date(p.expires_at) > new Date()) && (p.max_redemptions == null || p.redeemed_count < p.max_redemptions) && (!p.plan_id || p.plan_id === plan.id)
      if (!ok) return json({ error: 'invalid_promo' }, 400, c)
      pct = p.discount_percent
    }
    const amount = computePrice(plan, billing, pct)
    if (amount < 20) return json({ error: 'amount_too_low' }, 400, c)   // provider minimums
    const app = appUrl()
    const ref = `ea-${crypto.randomUUID()}`

    const { error: insErr } = await db.from('payments').insert({ user_id: user.id, subscription_id: sub.id, amount, currency: 'PHP', status: 'pending', provider, provider_ref: ref, plan_id: plan.id, billing_period: billing, promo_code: promo })
    if (insErr) throw insErr

    try {
      if (provider === 'xendit') {
        const r = await fetch('https://api.xendit.co/v2/invoices', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(env('XENDIT_SECRET_KEY') + ':') },
          body: JSON.stringify({ external_id: ref, amount, currency: 'PHP', payer_email: user.email, description: `EverAfter ${plan.name} (${billing})`, invoice_duration: 86400,
            success_redirect_url: `${app}/app/subscription?paid=1`, failure_redirect_url: `${app}/app/subscription?paid=0` }) })
        const j = await r.json(); if (!r.ok || !j.invoice_url) throw new Error('xendit: ' + (j.message ?? r.status))
        return json({ url: j.invoice_url }, 200, c)
      }
      const form = new URLSearchParams({ mode: 'subscription', customer_email: user.email ?? '', success_url: `${app}/app/subscription?paid=1`, cancel_url: `${app}/app/subscription?paid=0`,
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'php', 'line_items[0][price_data][unit_amount]': String(Math.round(amount * 100)),
        'line_items[0][price_data][recurring][interval]': billing === 'annual' ? 'year' : 'month', 'line_items[0][price_data][product_data][name]': `EverAfter ${plan.name}` })
      for (const [k, v] of Object.entries({ user_id: user.id, plan: plan.id, billing, promo: promo ?? '' })) { form.set(`subscription_data[metadata][${k}]`, v); form.set(`metadata[${k}]`, v) }
      const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form })
      const j = await r.json(); if (!r.ok || !j.url) throw new Error('stripe: ' + (j.error?.message ?? r.status))
      return json({ url: j.url }, 200, c)
    } catch (e) {
      await db.from('payments').update({ status: 'failed' }).eq('provider', provider).eq('provider_ref', ref)
      console.error('checkout provider error', (e as Error).message)
      return json({ error: 'provider_error' }, 502, c)
    }
  } catch (e) {
    console.error('create-checkout', (e as Error).message)
    return json({ error: 'server_error' }, 500, c)
  }
})
