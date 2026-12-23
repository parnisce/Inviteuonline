// Xendit invoice callback. Authenticity: x-callback-token must equal XENDIT_WEBHOOK_TOKEN (constant-time compare).
// The amount and plan are taken from OUR pending payment row, never from the webhook body.
import { admin, env, json } from '../_shared/common.ts'
import { timingSafeEqual } from '../_shared/crypto.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!timingSafeEqual(req.headers.get('x-callback-token') ?? '', env('XENDIT_WEBHOOK_TOKEN'))) return json({ error: 'unauthorized' }, 401)
  const ev = await req.json().catch(() => null)
  if (!ev || typeof ev.external_id !== 'string') return json({ error: 'bad_request' }, 400)
  const db = admin()
  const { data: pay } = await db.from('payments').select('*').eq('provider', 'xendit').eq('provider_ref', ev.external_id).maybeSingle()
  if (!pay) { console.warn('xendit: unknown external_id'); return json({ ignored: 'unknown_reference' }) }

  const status = String(ev.status ?? '').toUpperCase()
  if (status === 'PAID' || status === 'SETTLED') {
    const paid = Number(ev.paid_amount ?? ev.amount)
    if (!(paid + 0.01 >= Number(pay.amount))) { console.error('xendit: amount mismatch', ev.external_id); return json({ ignored: 'amount_mismatch' }) }
    const { data: sub } = await db.from('subscriptions').select('plan_id,status,provider').eq('user_id', pay.user_id).maybeSingle()
    const renewal = !!sub && sub.provider === 'xendit' && sub.plan_id === pay.plan_id && ['active', 'past_due'].includes(sub.status)
    const { error } = await db.rpc('apply_payment', { p_user: pay.user_id, p_plan: pay.plan_id, p_billing: pay.billing_period, p_amount: pay.amount, p_currency: pay.currency, p_provider: 'xendit',
      p_ref: pay.provider_ref, p_promo: pay.promo_code, p_customer: null, p_provider_sub: null, p_renewal: renewal })
    if (error) { console.error('apply_payment', error.message); return json({ error: 'apply_failed' }, 500) }   // 500 => Xendit retries
    return json({ ok: true })
  }
  if (status === 'EXPIRED' || status === 'FAILED') {
    await db.from('payments').update({ status: 'failed' }).eq('id', pay.id).eq('status', 'pending')
    return json({ ok: true })
  }
  return json({ ignored: status })
})
