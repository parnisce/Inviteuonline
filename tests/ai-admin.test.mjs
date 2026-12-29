// Static checks on the admin AI migration and page. They cannot replace running the SQL, but they stop easy regressions:
// an admin function without the super-admin check, an anonymous grant, or a report that starts reading private conversation text.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sql = readFileSync(new URL('../supabase/migrations/011_ai_admin.sql', import.meta.url), 'utf8')
const page = readFileSync(new URL('../src/admin/pages/AiAdmin.jsx', import.meta.url), 'utf8')
const chat = readFileSync(new URL('../supabase/functions/ai-chat/index.ts', import.meta.url), 'utf8')
const all = readFileSync(new URL('../supabase/ALL_IN_ORDER.sql', import.meta.url), 'utf8')

/** Splits the migration into "create or replace function" blocks. */
const fns = sql.split(/(?=create or replace function )/).filter((b) => b.startsWith('create or replace function'))
const name = (b) => b.match(/function public\.(\w+)/)[1]

test('every admin_ai_* function checks is_super_admin() inside the database', () => {
  const admin = fns.filter((b) => name(b).startsWith('admin_ai_'))
  assert.ok(admin.length >= 5)
  for (const b of admin) assert.match(b, /if not public\.is_super_admin\(\) then raise exception 'forbidden'/, name(b))
})
test('admin functions are security definer with an empty search_path and are not callable by anon', () => {
  for (const b of fns) {
    assert.match(b, /security definer set search_path = ''|security definer stable set search_path = ''/, name(b))
    assert.match(sql, new RegExp(`revoke all on function public\\.${name(b)}\\([^)]*\\) from public, anon`), `${name(b)} must revoke from anon`)
  }
})
test('the service-role-only quota function is not granted to signed-in users', () => {
  assert.match(sql, /revoke all on function public\.ai_agent_quota_ok\(uuid, text\) from public, anon, authenticated;/)
  assert.match(sql, /grant execute on function public\.ai_agent_quota_ok\(uuid, text\) to service_role;/)
})
test('reports never read private conversation, memory or message content', () => {
  const code = sql.replace(/--.*$/gm, '')
  for (const t of ['ai_messages', 'ai_conversations', 'ai_memory']) assert.ok(!code.includes(t), `${t} must not be used by admin reports`)
  assert.ok(!/\b(title|payload|content|body)\b/.test(code.split('create or replace function public.admin_ai_security')[1]), 'security report must not return titles, payloads or bodies')
})
test('retrying a job only works on failed jobs and is written to admin_logs; viewing security is logged too', () => {
  const retry = fns.find((b) => name(b) === 'admin_ai_retry_job'); assert.match(retry, /j\.status <> 'failed' then raise exception 'not_failed'/); assert.match(retry, /insert into public\.admin_logs/)
  assert.match(fns.find((b) => name(b) === 'admin_ai_security'), /insert into public\.admin_logs[^;]*'view', 'ai_security'/)
})
test('agent changes are audited, the model name is validated and the cap is bounded', () => {
  assert.match(sql, /create trigger admin_audit after insert or update or delete on public\.ai_agents/)
  assert.match(sql, /model ~ '\^\[A-Za-z0-9\._:-\]\{1,80\}\$'/); assert.match(sql, /between 0 and 100000/)
})
test('the periods and groups are clamped or whitelisted', () => {
  assert.equal((sql.match(/greatest\(1, least\(coalesce\(p_days, 30\), 365\)\)/g) ?? []).length, 3)
  assert.match(sql, /p_group not in \('wedding', 'agent', 'model'\)/)
})
test('ai-chat enforces the per-agent cap before creating a conversation or calling the model', () => {
  const capAt = chat.indexOf('ai_agent_quota_ok'), insertAt = chat.indexOf("from('ai_conversations').insert"), modelAt = chat.indexOf('anthropicProvider(')
  assert.ok(capAt > 0 && capAt < insertAt && insertAt < modelAt); assert.match(chat, /agent_quota_exceeded/)
})
test('the admin page never queries private AI tables', () => {
  for (const t of ['ai_messages', 'ai_conversations', 'ai_memory', 'ai_action_requests', 'ai_execution_logs']) assert.ok(!page.includes(`from('${t}')`), t)
  assert.match(page, /rpc\('admin_ai_overview'/); assert.match(page, /rpc\('admin_ai_security'/)
})
test('the migration is part of the combined SQL file', () => { assert.ok(all.includes('-- ===== supabase/migrations/011_ai_admin.sql =====')) })

const series = readFileSync(new URL('../supabase/migrations/013_ai_admin_series.sql', import.meta.url), 'utf8')
test('013: the overview charts have one point per day and keep the super-admin guard and grants', () => {
  assert.equal((series.match(/generate_series\(first_day/g) ?? []).length, 2)
  assert.match(series, /if not public\.is_super_admin\(\) then raise exception 'forbidden'/)
  assert.match(series, /revoke all on function public\.admin_ai_overview\(integer\) from public, anon;/)
  assert.match(series, /grant execute on function public\.admin_ai_overview\(integer\) to authenticated;/)
  assert.ok(all.includes('-- ===== supabase/migrations/013_ai_admin_series.sql ====='))
})
