import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('contact-inquiry function: honeypot, then CAPTCHA, then the database; no way to skip the CAPTCHA', () => {
  const fn = read('supabase/functions/contact-inquiry/index.ts')
  assert.ok(fn.indexOf('body.website') < fn.indexOf('verifyTurnstile('), 'honeypot is checked first')
  assert.ok(fn.indexOf('verifyTurnstile(') < fn.indexOf("rpc('submit_inquiry'"), 'CAPTCHA is checked before the database call')
  assert.match(fn, /captcha_required/); assert.match(fn, /captcha_failed/); assert.match(fn, /rate_limited/)
  assert.match(read('supabase/config.toml'), /\[functions\.contact-inquiry\]\nverify_jwt = false/)
})

test('migration 016: inquiry submission is service-role only, reads are super-admin only, reports are guarded', () => {
  const sql = read('supabase/migrations/016_admin_users_inquiries.sql')
  assert.match(sql, /revoke all on function public\.submit_inquiry\(text, text, text, text, text\) from public, anon, authenticated;/)
  assert.match(sql, /grant execute on function public\.submit_inquiry\(text, text, text, text, text\) to service_role;/)
  assert.match(sql, /create policy "inquiries_admin_all" on public\.contact_inquiries for all using \(public\.is_super_admin\(\)\)/)
  assert.match(sql, /revoke all on public\.contact_inquiries from public, anon;/)
  assert.match(sql, /if not public\.is_super_admin\(\) then raise exception 'forbidden'/)
  assert.match(sql, /revoke all on function public\.admin_users\(\) from public, anon;/)
  assert.doesNotMatch(sql, /grant [^;]*\banon\b/)
  assert.ok(read('supabase/ALL_IN_ORDER.sql').includes('-- ===== supabase/migrations/016_admin_users_inquiries.sql ====='))
})

test('admin area: All Users and Inquiries are in the sidebar and routes; admin sign-in is separate and signs non-admins out', () => {
  const nav = read('src/admin/AdminLayout.jsx'), app = read('src/App.jsx'), login = read('src/pages/AdminLogin.jsx'), guard = read('src/components/RequireRole.jsx')
  assert.match(nav, /\['users', 'All Users'\]/); assert.match(nav, /\['inquiries', 'Inquiries'\]/)
  assert.match(app, /path="users"/); assert.match(app, /path="inquiries"/); assert.match(app, /path="\/admin\/login"/); assert.match(app, /path="\/contact"/)
  assert.match(login, /roles\.includes\('super_admin'\)/); assert.match(login, /auth\.signOut\(\)/)
  assert.match(guard, /'\/admin\/login'/)
})
