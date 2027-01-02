import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MIGRATIONS, allProbes, classify, needsRunning, explainDbError, friendlyFetch } from '../src/lib/dbSetup.js'
import { settingsChecks, probeFunction, BROWSER_FUNCTIONS } from '../src/admin/systemChecks.js'
import { migrationFiles } from '../scripts/build-sql.mjs'
import { titleFor, ITEMS } from '../src/admin/nav.js'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('the app lists every migration, in order, and nothing that does not exist', () => {
  assert.deepEqual(MIGRATIONS.map((m) => m.file), ['profiles.sql', ...migrationFiles()])
})

test('each object the app expects a migration to create really is created by that migration', () => {
  for (const m of MIGRATIONS) {
    const sql = read(m.file === 'profiles.sql' ? 'supabase/profiles.sql' : `supabase/migrations/${m.file}`).replace(/--.*$/gm, '')
    for (const p of m.probes) {
      const [kind, name] = p.split(':')
      const re = kind === 'table' ? new RegExp(`create\\s+table\\s+(if\\s+not\\s+exists\\s+)?public\\.${name}\\b`, 'i')
        : kind === 'fn' ? new RegExp(`create\\s+(or\\s+replace\\s+)?function\\s+public\\.${name}\\s*\\(`, 'i')
        : new RegExp(`create\\s+extension\\s+(if\\s+not\\s+exists\\s+)?"?${name}"?`, 'i')
      assert.match(sql, re, `${m.file} does not create ${p}`)
    }
  }
  assert.equal(new Set(allProbes()).size, allProbes().length)
})

test('a migration is applied, missing, partly applied or cannot be checked', () => {
  const all = classify(allProbes())
  assert.ok(all.every((r) => r.status === 'applied' || r.status === 'unchecked'))
  assert.equal(needsRunning(all).length, 0)
  const none = classify([])
  assert.ok(none.filter((r) => r.probes.length).every((r) => r.status === 'missing'))
  assert.ok(none.filter((r) => !r.probes.length).every((r) => r.status === 'unchecked'))
  const some = classify(allProbes().filter((p) => p !== 'fn:ai_status'))
  const r009 = some.find((r) => r.file === '009_ai_foundation.sql')
  assert.equal(r009.status, 'partial'); assert.deepEqual(r009.missing, ['fn:ai_status'])
  assert.deepEqual(needsRunning(some).map((r) => r.file), ['009_ai_foundation.sql'])
})

test('"could not find the function" reads as a missing update and names the file', () => {
  const fn = explainDbError('Could not find the function public.admin_wedding_detail(p_wedding) in the schema cache')
  assert.match(fn, /021_admin_wedding_detail\.sql/); assert.doesNotMatch(fn, /schema cache/)
  assert.match(explainDbError('Could not find the function public.ai_status(p_wedding) in the schema cache'), /009_ai_foundation\.sql/)
  assert.match(explainDbError('function public.admin_users() does not exist'), /016_admin_users_inquiries\.sql/)
  assert.match(explainDbError('Could not find the table \'public.contact_inquiries\' in the schema cache'), /016_admin_users_inquiries\.sql/)
  assert.match(explainDbError('relation "public.ai_jobs" does not exist'), /010_ai_automations\.sql/)
  assert.match(explainDbError('Could not find the function public.something_new(x) in the schema cache'), /UPGRADE_FROM_008\.sql/)
  for (const v of ['duplicate key value violates unique constraint', 'permission denied for table plans', '', null, undefined]) assert.equal(explainDbError(v), null)
})

const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...extra } })
const REST = 'https://x.supabase.co/rest/v1/rpc/admin_wedding_detail'

test('the data-API wrapper rewrites only missing-update errors and leaves everything else alone', async () => {
  const bad = friendlyFetch(async () => json(404, { code: 'PGRST202', message: 'Could not find the function public.admin_wedding_detail(p_wedding) in the schema cache', hint: 'x' }))
  const r = await bad(REST, { method: 'POST' })
  const b = await r.json()
  assert.equal(r.status, 404); assert.equal(b.code, 'PGRST202'); assert.match(b.message, /021_admin_wedding_detail\.sql/); assert.match(b.details, /schema cache/)

  const pg = friendlyFetch(async () => json(400, { code: '42883', message: 'function public.ai_status(uuid) does not exist' }))
  assert.match((await (await pg(REST)).json()).message, /009_ai_foundation\.sql/)

  const other = friendlyFetch(async () => json(400, { code: '23505', message: 'duplicate key value' }))
  assert.equal((await (await other(REST)).json()).message, 'duplicate key value')

  const okRes = friendlyFetch(async () => json(200, { a: 1 }))
  assert.deepEqual(await (await okRes(REST)).json(), { a: 1 })

  const notRest = friendlyFetch(async () => json(404, { message: 'Could not find the function public.ai_status(x) in the schema cache' }))
  assert.match((await (await notRest('https://x.supabase.co/functions/v1/ai-chat')).json()).message, /Could not find/)

  const html = friendlyFetch(async () => new Response('<html>nope</html>', { status: 404, headers: { 'content-type': 'text/html' } }))
  assert.equal(await (await html(REST)).text(), '<html>nope</html>')

  const broken = friendlyFetch(async () => { throw new TypeError('network down') })
  await assert.rejects(() => broken(REST), /network down/)
})

test('the wrapper accepts a Request object as well as an address', async () => {
  const f = friendlyFetch(async () => json(404, { message: 'Could not find the function public.admin_users() in the schema cache' }))
  assert.match((await (await f(new Request(REST, { method: 'POST' }))).json()).message, /016_admin_users_inquiries\.sql/)
})

test('site settings checks say what is set, what needs attention and what is optional', () => {
  const none = settingsChecks({}, { contactEmail: '', company: 'Nuptera', url: 'https://d.test', analyticsToken: '' }, 'https://d.test')
  const by = (rows, l) => rows.find((r) => r.label === l).state
  assert.equal(by(none, 'Contact email'), 'warn'); assert.equal(by(none, 'CAPTCHA'), 'warn')
  for (const l of ['Company name', 'Site address', 'Visit counting', 'Search engines', 'Payments']) assert.equal(by(none, l), 'info')
  const set = settingsChecks({ VITE_TURNSTILE_SITE_KEY: 'k', VITE_GOOGLE_SITE_VERIFICATION: 'g', VITE_PAYMENT_PROVIDERS: 'xendit' }, { contactEmail: 'a@b.ph', company: 'Nuptera Inc.', url: 'https://nuptera.ph', analyticsToken: 'a'.repeat(32) }, 'https://d.test')
  assert.ok(set.every((r) => r.state === 'ok'))
})

test('a function check tells a function that answers from one that cannot be reached', async () => {
  assert.deepEqual(await probeFunction('u', async () => ({ status: 204 })), { reachable: true, status: 204 })
  assert.deepEqual(await probeFunction('u', async () => { throw new TypeError('Failed to fetch') }), { reachable: false })
  let sentMethod = null
  await probeFunction('u', async (_u, o) => { sentMethod = o.method; return { status: 204 } })
  assert.equal(sentMethod, 'OPTIONS') // a harmless preflight: it never runs the function's own work
  const slow = await probeFunction('u', (_u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(new Error('aborted')))), 20)
  assert.deepEqual(slow, { reachable: false })
  assert.ok(BROWSER_FUNCTIONS.every((f) => read(`supabase/functions/${f.name}/index.ts`).includes("req.method === 'OPTIONS'")), 'only functions that answer a preflight can be checked from a browser')
})

test('the System check page is routed, in the sidebar and titled, and the browser client uses the friendly wrapper', () => {
  assert.match(read('src/App.jsx'), /path="system" element=\{<SystemCheck \/>\}/)
  assert.ok(ITEMS.some(([to]) => to === 'system'))
  assert.equal(titleFor('/admin/system'), 'System check')
  assert.match(read('src/lib/supabase.js'), /global: \{ fetch: friendlyFetch\(\) \}/)
  assert.match(read('supabase/migrations/022_schema_check.sql'), /if not public\.is_super_admin\(\)/)
})
