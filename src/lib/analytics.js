import { SITE } from '@/lib/site'

// Privacy-friendly visit counting with Cloudflare Web Analytics (no cookies, no cross-site tracking). It only runs when
// VITE_CF_ANALYTICS_TOKEN is set, and never on the signed-in or admin areas. (Turning on "Web Analytics" in the
// Cloudflare Pages dashboard does the same without this; use one or the other, not both.)
const PRIVATE = /^\/(admin|app|checkin|coordinator|auth)(\/|$)/

export function initAnalytics(win = window) {
  if (!SITE.analyticsToken || PRIVATE.test(win.location.pathname) || win.document.querySelector('script[data-cf-beacon]')) return false
  const s = win.document.createElement('script')
  s.defer = true
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  s.setAttribute('data-cf-beacon', JSON.stringify({ token: SITE.analyticsToken }))
  win.document.head.appendChild(s)
  return true
}
