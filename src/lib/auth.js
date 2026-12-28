import { supabase } from '@/lib/supabase'

// Highest-privilege role wins when a user holds several.
const PRIORITY = ['super_admin', 'coordinator', 'checkin_staff', 'couple_owner', 'couple_member']

export const ROLE_HOME = {
  super_admin: '/admin',
  couple_owner: '/app',
  couple_member: '/app',
  coordinator: '/coordinator',
  checkin_staff: '/checkin',
}

/** Reads the signed-in user's roles from the DB (RLS limits this to their own rows). */
export async function fetchRoles(userId) {
  const { data, error } = await supabase.from('user_roles').select('role').eq('user_id', userId)
  if (error) return { roles: [], error }
  return { roles: (data ?? []).map((r) => r.role), error: null }
}

export function primaryRole(roles) {
  return PRIORITY.find((r) => roles.includes(r)) ?? null
}

/** Where to send a user after sign-in. Falls back to /app if roles couldn't load. */
export async function homeFor(userId) {
  const { roles } = await fetchRoles(userId)
  const role = primaryRole(roles)
  return role ? ROLE_HOME[role] : '/app'
}

/** "Remember me" off => session ends when the browser session ends. */
export function setRemember(remember) {
  if (remember) localStorage.removeItem('ea_session_only')
  else localStorage.setItem('ea_session_only', '1')
  sessionStorage.setItem('ea_active', '1')
}
export async function enforceRemember() {
  if (localStorage.getItem('ea_session_only') === '1' && !sessionStorage.getItem('ea_active')) {
    localStorage.removeItem('ea_session_only')
    await supabase.auth.signOut()
  }
}

export async function signOut() {
  localStorage.removeItem('ea_session_only')
  sessionStorage.removeItem('ea_active')
  await supabase.auth.signOut()
}

export const OAUTH = {
  google: import.meta.env.VITE_AUTH_GOOGLE === 'true',
  apple: import.meta.env.VITE_AUTH_APPLE === 'true',
}

export const EMAIL_RE = /^\S+@\S+\.\S+$/

export function friendlyAuthError(code = '', message = '') {
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message))
    return 'That email and password don’t match an account. Double-check both and try again.'
  if (code === 'email_not_confirmed' || /email ?not ?confirmed/i.test(message))
    return 'Please verify your email first — look for the EverAfter confirmation link in your inbox.'
  if (code === 'email_provider_disabled' || /(signups|logins|sign-ins) are disabled/i.test(message))
    return 'Email sign-in is switched off on the server. The site owner can re-enable it in Supabase → Authentication → Providers.'
  if (code === 'captcha_failed' || /captcha/i.test(message))
    return 'The security check did not pass. Please complete it again and retry.'
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || /rate limit|too many/i.test(message))
    return 'Too many attempts in a short while. Give it a minute and try again.'
  if (code === 'user_already_exists' || /already registered|already exists/i.test(message))
    return 'That email already has an EverAfter account — try signing in instead.'
  if (/weak/i.test(message)) return 'Choose a stronger password — make it longer or mix in more characters.'
  return 'Something went wrong. Please try again in a moment.'
}
