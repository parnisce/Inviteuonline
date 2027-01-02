// Cleans the public site settings (Cloudflare Pages build variables) so a value left over from before the rename to
// Nuptera, or a typo, can never be published in the footer, the Terms and Privacy text, llms.txt or the structured data.
// Plain JavaScript with no imports: the app and the build step that writes the static pages both use it.
const STALE = /ever-?after/i
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const cleanCompany = (v) => { const s = String(v ?? '').trim(); return s && !STALE.test(s) ? s : '' }
export const cleanEmail = (v) => { const s = String(v ?? '').trim(); return EMAIL.test(s) && !STALE.test(s) ? s : '' }
/** A Cloudflare Web Analytics site token is a 32-character code; anything else is ignored. */
export const cleanToken = (v) => { const s = String(v ?? '').trim(); return /^[A-Za-z0-9]{32}$/.test(s) ? s : '' }

/** The names of settings that had a value which was ignored, so the build can say so out loud. */
export function ignoredSettings(env) {
  const set = (k) => String(env[k] ?? '').trim() !== ''
  const out = []
  if (set('VITE_COMPANY_NAME') && !cleanCompany(env.VITE_COMPANY_NAME)) out.push('VITE_COMPANY_NAME')
  if (set('VITE_CONTACT_EMAIL') && !cleanEmail(env.VITE_CONTACT_EMAIL)) out.push('VITE_CONTACT_EMAIL')
  if (set('VITE_CF_ANALYTICS_TOKEN') && !cleanToken(env.VITE_CF_ANALYTICS_TOKEN)) out.push('VITE_CF_ANALYTICS_TOKEN')
  return out
}
