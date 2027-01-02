// The "System check" page's rules, kept apart from the screen so they can be tested.

/** Edge Functions the browser can check safely. A harmless preflight request is answered by the function itself when it
 *  is deployed, and cannot be reached when it is not. The webhooks and the scheduled job are not callable from a browser. */
export const BROWSER_FUNCTIONS = [
  { name: 'ai-chat', needs: 'AI Copilot chat' },
  { name: 'ai-approve', needs: 'AI approvals' },
  { name: 'guest-photo-slot', needs: 'Guest photo uploads' },
  { name: 'contact-inquiry', needs: 'The Contact form' },
  { name: 'create-checkout', needs: 'Paying for a plan (only when payments are on)' },
  { name: 'cancel-subscription', needs: 'Cancelling a plan (only when payments are on)' },
]
export const SERVER_ONLY_FUNCTIONS = [
  { name: 'cron', needs: 'Daily briefings, reminders, trial emails (needs the CRON_SECRET secret and a 5-minute schedule)' },
  { name: 'xendit-webhook', needs: 'Xendit payment confirmations' },
  { name: 'stripe-webhook', needs: 'Stripe payment confirmations' },
]

/** env: the build-time values (import.meta.env); site: the cleaned settings from src/lib/site.js. */
export function settingsChecks(env, site, defaultUrl) {
  const has = (v) => String(v ?? '').trim() !== ''
  const rows = [
    site.contactEmail ? ['Contact email', 'ok', site.contactEmail] : ['Contact email', 'warn', 'Not set. Set VITE_CONTACT_EMAIL so the footer, Terms and Privacy pages show a real address.'],
    site.company !== 'Nuptera' ? ['Company name', 'ok', site.company] : ['Company name', 'info', 'Using "Nuptera". Set VITE_COMPANY_NAME to your registered business name for the Terms and Privacy pages.'],
    site.url !== defaultUrl ? ['Site address', 'ok', site.url] : ['Site address', 'info', `Using the default ${defaultUrl}. Set VITE_SITE_URL when you add your own domain.`],
    has(env.VITE_TURNSTILE_SITE_KEY) ? ['CAPTCHA', 'ok', 'Turnstile site key is set'] : ['CAPTCHA', 'warn', 'No Turnstile site key: sign-in, the Contact form and guest photo uploads run without the security check.'],
    site.analyticsToken ? ['Visit counting', 'ok', 'Cloudflare Web Analytics token is set'] : ['Visit counting', 'info', 'Off. Set VITE_CF_ANALYTICS_TOKEN (or switch on Web Analytics in Cloudflare Pages) to see visits.'],
    has(env.VITE_GOOGLE_SITE_VERIFICATION) || has(env.VITE_BING_SITE_VERIFICATION) ? ['Search engines', 'ok', 'Verification tag is set'] : ['Search engines', 'info', 'No Google or Bing verification tag. Add one in Search Console or Bing Webmaster Tools to see search traffic.'],
    has(env.VITE_PAYMENT_PROVIDERS) ? ['Payments', 'ok', env.VITE_PAYMENT_PROVIDERS] : ['Payments', 'info', 'Off. Set VITE_PAYMENT_PROVIDERS once the payment functions, keys and webhooks are ready.'],
  ]
  return rows.map(([label, state, detail]) => ({ label, state, detail }))
}

/** Result of a preflight: a number means the function answered; anything else means it could not be reached. */
export async function probeFunction(url, fetchFn = fetch, timeoutMs = 6000) {
  const ctl = typeof AbortController === 'undefined' ? null : new AbortController()
  const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null
  try {
    const r = await fetchFn(url, { method: 'OPTIONS', signal: ctl?.signal })
    return { reachable: true, status: r.status }
  } catch {
    return { reachable: false }
  } finally { if (timer) clearTimeout(timer) }
}
