// Scheduled every ~5 minutes. Auth: Authorization: Bearer CRON_SECRET. Does lifecycle, reminders, renewals, storage totals, email delivery.
import { admin, appUrl, env, json } from '../_shared/common.ts'
import { timingSafeEqual } from '../_shared/crypto.ts'
import { renderEmail } from '../_shared/emails.ts'
import { runAutomations } from '../_shared/ai/runner.ts'
import { embedPending, supabaseEmbedder } from '../_shared/ai/embeddings.ts'

Deno.serve(async (req) => {
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!timingSafeEqual(bearer, env('CRON_SECRET'))) return json({ error: 'unauthorized' }, 401)
  const db = admin(); const out: Record<string, unknown> = {}
  const step = async (name: string, fn: () => Promise<unknown>) => { try { out[name] = await fn() } catch (e) { out[name] = { error: (e as Error).message }; console.error(name, (e as Error).message) } }

  await step('lifecycle', async () => { const { data, error } = await db.rpc('process_subscription_lifecycle'); if (error) throw error; return data })
  await step('reminders', async () => { const { data, error } = await db.rpc('queue_rsvp_reminders'); if (error) throw error; return data })
  await step('ai_automations', () => runAutomations(db, new Date(), appUrl()))
  // Keeps the semantic-memory index current (new or edited notes). Does nothing, and loads no model, when nothing is pending.
  await step('ai_embeddings', () => embedPending(db, supabaseEmbedder(), { limit: 40 }))
  await step('storage', async () => { const { error } = await db.rpc('recalc_storage'); if (error) throw error; return 'ok' })

  await step('renewals', async () => {
    const xKey = Deno.env.get('XENDIT_SECRET_KEY'); if (!xKey) return 'xendit not configured'
    const { data, error } = await db.rpc('renewals_due'); if (error) throw error
    let created = 0
    for (const r of data ?? []) {
      const ref = `ea-${crypto.randomUUID()}`
      const { error: e1 } = await db.from('payments').insert({ user_id: r.user_id, amount: r.amount, currency: 'PHP', status: 'pending', provider: 'xendit', provider_ref: ref, plan_id: r.plan_id, billing_period: r.billing_period })
      if (e1) continue
      const res = await fetch('https://api.xendit.co/v2/invoices', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(xKey + ':') },
        body: JSON.stringify({ external_id: ref, amount: r.amount, currency: 'PHP', payer_email: r.email, description: `Nuptera renewal (${r.billing_period})`, invoice_duration: 5 * 86400, success_redirect_url: `${appUrl()}/app/subscription?paid=1` }) })
      if (res.ok) created++; else await db.from('payments').update({ status: 'failed' }).eq('provider_ref', ref)
    }
    return { created }
  })

  await step('emails', async () => {
    const key = Deno.env.get('RESEND_API_KEY'); if (!key) return 'resend not configured (emails stay queued)'
    const from = env('EMAIL_FROM'); const app = appUrl(); let sent = 0, failed = 0
    for (let batch = 0; batch < 4; batch++) {
      const { data: rows, error } = await db.rpc('claim_emails', { p_limit: 25 }); if (error) throw error
      if (!rows?.length) break
      for (const m of rows) {
        const mail = renderEmail(m.template, m.data ?? {}, app)
        if (!mail) { await db.rpc('finish_email', { p_id: m.id, p_ok: false, p_error: 'unknown template' }); failed++; continue }
        const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': m.id },
          body: JSON.stringify({ from, to: [m.to_email], subject: mail.subject, html: mail.html }) })
        if (r.ok) { await db.rpc('finish_email', { p_id: m.id, p_ok: true }); sent++ }
        else { await db.rpc('finish_email', { p_id: m.id, p_ok: false, p_error: `resend ${r.status}` }); failed++ }
      }
    }
    return { sent, failed }
  })
  return json(out)
})
