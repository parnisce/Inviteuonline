// Cloudflare Turnstile server-side check, plus the visitor's address from the request headers. No imports, so it can be unit-tested.
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

/** The visitor's address as Cloudflare or Supabase saw it. 'unknown' when no header is present. */
export function visitorIp(req: Request): string {
  const h = (n: string) => (req.headers.get(n) ?? '').trim()
  const ip = h('cf-connecting-ip') || h('x-forwarded-for').split(',')[0]?.trim() || h('x-real-ip')
  return ip.slice(0, 64) || 'unknown'
}

/** True only when Cloudflare confirms the token. Any error, timeout or odd answer counts as a failure (never fail open). */
export async function verifyTurnstile(token: string, secret: string, ip: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (!token || token.length > 2048 || !secret) return false
  try {
    const body = new URLSearchParams({ secret, response: token })
    if (ip && ip !== 'unknown') body.set('remoteip', ip)
    const r = await fetchImpl(VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(5000) })
    if (!r.ok) return false
    const j = await r.json() as { success?: unknown }
    return j.success === true
  } catch (_e) {
    return false
  }
}
