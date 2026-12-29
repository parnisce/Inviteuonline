// POST { slug, token }   (no sign-in: guests have no account)
// Gives a guest one upload slot for a wedding's photo album, after the Cloudflare Turnstile check passes.
// The database function that creates slots is callable only by the service role, so this is the only way in.
// With TURNSTILE_SECRET_KEY set, a valid token is required. Without it the check is skipped (the database limits still apply).
import { admin, cors, env, json } from '../_shared/common.ts'
import { verifyTurnstile, visitorIp } from '../_shared/turnstile.ts'

const ERRORS: Record<string, [string, number]> = { rate_limited: ['rate_limited', 429], photos_closed: ['photos_closed', 403], photos_full: ['photos_full', 409] }

Deno.serve(async (req) => {
  const c = cors(req)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, c)
  try {
    const body = await req.json().catch(() => ({})) as Record<string, unknown>
    const slug = typeof body.slug === 'string' ? body.slug.trim() : '', token = typeof body.token === 'string' ? body.token : ''
    if (!slug || slug.length > 80) return json({ error: 'invalid_request' }, 400, c)
    const ip = visitorIp(req)
    const db = admin()
    const rl = await db.rpc('rate_limit', { p_key: `phfn:${ip}`, p_max: 60, p_seconds: 3600 })   // cheap guard before calling Cloudflare
    if (rl.error) return json({ error: /rate_limited/.test(rl.error.message) ? 'rate_limited' : 'server_error' }, /rate_limited/.test(rl.error.message) ? 429 : 500, c)

    const secret = env('TURNSTILE_SECRET_KEY', false)
    if (secret) {
      if (!token) return json({ error: 'captcha_required' }, 400, c)
      if (!(await verifyTurnstile(token, secret, ip))) return json({ error: 'captcha_failed' }, 403, c)
    }
    const { data, error } = await db.rpc('request_guest_photo_upload', { p_slug: slug, p_ip: ip })
    if (error) {
      const known = Object.keys(ERRORS).find((k) => error.message.includes(k))
      return known ? json({ error: ERRORS[known][0] }, ERRORS[known][1], c) : json({ error: 'server_error' }, 500, c)
    }
    return json({ path: data }, 200, c)
  } catch (_e) {
    return json({ error: 'server_error' }, 500, c)
  }
})
