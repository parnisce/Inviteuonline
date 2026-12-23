// Stripe webhook. Authenticity: Stripe-Signature HMAC over the raw body (5 min replay window).
// Plan/user come from subscription metadata set by OUR create-checkout, fetched from Stripe (not from the webhook body alone).
import { admin, env, json } from '../_shared/common.ts'
import { verifyStripeSignature } from '../_shared/crypto.ts'

const stripeGet = async (path: string) => {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, { headers: { Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}` } })
  if (!r.ok) throw new Error(`stripe ${path} ${r.status}`)
  return r.json()
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  const raw = await req.text()
  if (!(await verifyStripeSignature(raw, req.headers.get('stripe-signature'), env('STRIPE_WEBHOOK_SECRET')))) return json({ error: 'bad_signature' }, 400)
  const ev = JSON.parse(raw)
  const db = admin()
  try {
    if (ev.type === 'invoice.paid' || ev.type === 'invoice.payment_failed') {
      const inv = ev.data.object
      const subId = inv.subscription ?? inv.parent?.subscription_details?.subscription
      if (!subId) return json({ ignored: 'no_subscription' })
      const sub = await stripeGet(`subscriptions/${encodeURIComponent(subId)}`)
      const m = sub.metadata ?? {}
      if (!m.user_id || !m.plan) return json({ ignored: 'no_metadata' })
      if (ev.type === 'invoice.payment_failed') {
        const { error } = await db.rpc('apply_payment_failure', { p_user: m.user_id, p_provider: 'stripe', p_ref: inv.id, p_amount: (inv.amount_due ?? 0) / 100 })
        if (error) throw error
        return json({ ok: true })
      }
      if (!(inv.amount_paid > 0)) return json({ ignored: 'zero_amount' })
      const { error } = await db.rpc('apply_payment', { p_user: m.user_id, p_plan: m.plan, p_billing: m.billing === 'annual' ? 'annual' : 'monthly', p_amount: inv.amount_paid / 100,
        p_currency: String(inv.currency ?? 'php').toUpperCase(), p_provider: 'stripe', p_ref: inv.id, p_promo: m.promo || null, p_customer: inv.customer ?? null, p_provider_sub: subId, p_renewal: inv.billing_reason === 'subscription_cycle' })
      if (error) throw error
      return json({ ok: true })
    }
    if (ev.type === 'customer.subscription.deleted') {
      const uid = ev.data.object?.metadata?.user_id
      if (uid) { const { error } = await db.rpc('provider_cancelled', { p_user: uid }); if (error) throw error }
      return json({ ok: true })
    }
    return json({ ignored: ev.type })
  } catch (e) {
    console.error('stripe-webhook', (e as Error).message)
    return json({ error: 'processing_failed' }, 500)   // Stripe retries
  }
})
