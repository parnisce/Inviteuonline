import { createClient } from 'npm:@supabase/supabase-js@2'

export const env = (k: string, required = true): string => { const v = Deno.env.get(k) ?? ''; if (!v && required) throw new Error(`Missing env ${k}`); return v }
export const appUrl = () => env('APP_URL').replace(/\/$/, '')
/** Service-role client: ONLY created inside edge functions, never shipped to the browser. */
export const admin = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

const allowed = () => (Deno.env.get('ALLOWED_ORIGINS') ?? Deno.env.get('APP_URL') ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean)
export function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') ?? ''
  return { 'Access-Control-Allow-Origin': allowed().includes(o) ? o : 'null', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
}
export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...extra } })

/** Resolves the signed-in user from the request's Authorization header (verified by Supabase Auth). */
export async function requireUser(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await admin().auth.getUser(token)
  return error || !data.user ? null : data.user
}
