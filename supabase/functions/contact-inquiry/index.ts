// POST { name, email, topic, message, token, website }   (no sign-in: anyone can contact us)
// Stores a message from the public Contact page. The Cloudflare Turnstile check runs first when TURNSTILE_SECRET_KEY is set,
// then the service-role-only database function applies the limits and validation. "website" is a hidden field only bots fill in.
import { admin, cors, env, json } from '../_shared/common.ts'
import { verifyTurnstile, visitorIp } from '../_shared/turnstile.ts'

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

Deno.serve(async (req) => {
  const c = cors(req)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, c)
  try {
    const body = await req.json().catch(() => ({})) as Record<string, unknown>
    if (str(body.website, 200)) return json({ ok: true }, 200, c)                       // honeypot: pretend it worked, store nothing
    const name = str(body.name, 120), email = str(body.email, 254), topic = str(body.topic, 30), message = str(body.message, 4000), token = typeof body.token === 'string' ? body.token : ''
    if (!name || !email || !message) return json({ error: 'invalid_request' }, 400, c)
    const ip = visitorIp(req)
    const db = admin()
    const secret = env('TURNSTILE_SECRET_KEY', false)
    if (secret) {
      if (!token) return json({ error: 'captcha_required' }, 400, c)
      if (!(await verifyTurnstile(token, secret, ip))) return json({ error: 'captcha_failed' }, 403, c)
    }
    const { error } = await db.rpc('submit_inquiry', { p_name: name, p_email: email, p_topic: topic || 'general', p_message: message, p_ip: ip })
    if (error) {
      if (error.message.includes('rate_limited')) return json({ error: 'rate_limited' }, 429, c)
      if (error.message.includes('invalid_inquiry')) return json({ error: 'invalid_request' }, 400, c)
      return json({ error: 'server_error' }, 500, c)
    }
    return json({ ok: true }, 200, c)
  } catch (_e) {
    return json({ error: 'server_error' }, 500, c)
  }
})
