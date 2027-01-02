import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const sql = read('supabase/migrations/018_checklist.sql')
const page = read('src/app/pages/Checklist.jsx')

// ('key', 'title', 'Category', 'priority', days, 'note'),   with '' as an escaped quote inside a string
const str = "'((?:[^']|'')*)'"
const ROW = new RegExp(`^\\s+\\(${str}, ${str}, ${str}, ${str}, (-?\\d+), ${str}\\),?$`, 'gm')
const tasks = [...sql.matchAll(ROW)].map((m) => ({ key: m[1], title: m[2].replace(/''/g, "'"), category: m[3], priority: m[4], days: Number(m[5]), notes: m[6].replace(/''/g, "'") }))
const by = Object.fromEntries(tasks.map((t) => [t.key, t]))

test('the recommended list is long and every task is complete', () => {
  assert.ok(tasks.length >= 80, `only ${tasks.length} tasks parsed`)
  assert.equal(new Set(tasks.map((t) => t.key)).size, tasks.length, 'duplicate keys')
  assert.equal(new Set(tasks.map((t) => t.title)).size, tasks.length, 'two tasks share a title')
  for (const t of tasks) {
    assert.match(t.key, /^[a-z0-9-]+$/, t.key)
    assert.ok(['low', 'medium', 'high'].includes(t.priority), `${t.key}: priority`)
    assert.ok(t.title.length > 8 && t.notes.length > 20, `${t.key}: title or tip is too short`)
    assert.ok(Math.abs(t.days) <= 400, `${t.key}: date is out of range`)
  }
})

test('every category the list uses is offered in the Checklist page dropdown', () => {
  const cats = page.match(/const CATS = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((c) => c.slice(1, -1))
  for (const c of new Set(tasks.map((t) => t.category))) assert.ok(cats.includes(c), `${c} is missing from CATS`)
})

test('the order makes sense: dependencies come first', () => {
  const earlier = (a, b) => assert.ok(by[a].days > by[b].days, `${a} (${by[a].days}) should come before ${b} (${by[b].days})`)
  const chains = [
    ['set-budget', 'venue-book'], ['venue-shortlist', 'venue-book'], ['venue-book', 'invitation-create'],
    ['requirements', 'documents'], ['documents', 'seminars'], ['documents', 'licence'], ['seminars', 'licence'], ['licence', 'licence-collect'],
    ['guest-draft', 'guest-contacts'], ['invitation-create', 'invitation-send'], ['invitation-send', 'rsvp-reminders'], ['rsvp-reminders', 'rsvp-chase'],
    ['rsvp-chase', 'headcount'], ['headcount', 'seating'], ['seating', 'seating-print'],
    ['attire-shop', 'attire-order'], ['attire-order', 'fitting-1'], ['fitting-1', 'fitting-final'],
    ['hmu', 'hmu-trial'], ['caterer', 'menu-tasting'], ['menu-tasting', 'dietary'], ['timeline', 'share-timeline'], ['vendors-confirm', 'final-payments'],
    ['final-payments', 'rehearsal'], ['rehearsal', 'day-before'], ['save-dates', 'invitation-send'], ['honeymoon-plan', 'honeymoon-book'], ['honeymoon-book', 'honeymoon-pack'],
  ]
  for (const [a, b] of chains) earlier(a, b)
})

test('the wedding day sits between the before and after tasks', () => {
  for (const k of ['returns', 'balances', 'memories', 'thanks', 'preserve', 'certificate', 'name-change', 'review']) assert.ok(by[k].days < 0, `${k} should come after the wedding`)
  for (const k of ['rehearsal', 'day-bag', 'day-before', 'emergency-kit']) assert.ok(by[k].days > 0, `${k} should come before the wedding`)
  assert.ok(by.returns.days > by.balances.days && by.balances.days > by.thanks.days, 'after-wedding order')
})

test('tasks whose wording depends on the country are labelled as such', () => {
  for (const k of ['documents', 'seminars', 'licence', 'certificate']) assert.match(by[k].notes, /Philippines/, k)
  assert.match(by.requirements.notes, /differ by place/i)
})

test('the three functions that matter exist and are locked down', () => {
  assert.match(sql, /revoke all on function public\.seed_checklist\(uuid\) from public, anon, authenticated/)
  assert.match(sql, /revoke all on function public\.checklist_template\(\) from public, anon, authenticated/)
  assert.match(sql, /revoke all on function public\.checklist_backfill_keys\(\) from public, anon, authenticated/)
  assert.match(sql, /grant execute on function public\.add_recommended_tasks\(uuid\) to authenticated/)
  assert.match(sql, /if not public\.is_couple\(p_wedding\)/); assert.match(sql, /if not public\.wedding_writable\(p_wedding\)/)
  assert.match(sql, /create unique index if not exists tasks_wedding_source_key on public\.tasks \(wedding_id, source_key\) where source_key is not null/)
})

test('backfill maps only keys that exist in the list', () => {
  const block = sql.slice(sql.indexOf('orig(title, source_key)'), sql.indexOf('ranked as'))
  const keys = [...block.matchAll(/\('(?:[^']|'')*','([a-z0-9-]+)'\)/g)].map((m) => m[1])
  assert.equal(keys.length, 18)
  for (const k of keys) assert.ok(by[k], `${k} is not in the recommended list`)
})

test('create_wedding uses the shared list instead of its own copy', () => {
  const fn = sql.slice(sql.indexOf('create or replace function public.create_wedding'))
  assert.match(fn, /perform public\.seed_checklist\(wid\)/)
  assert.doesNotMatch(fn, /insert into public\.tasks/)
})

test('the combined SQL file includes this migration unchanged', () => {
  const all = read('supabase/ALL_IN_ORDER.sql')
  const marker = '-- ===== supabase/migrations/018_checklist.sql =====\n'
  assert.ok(all.includes(marker))
  const from = all.indexOf(marker) + marker.length, next = all.indexOf('\n-- ===== supabase/migrations/', from)   // up to the next migration, if any
  assert.equal(all.slice(from, next === -1 ? undefined : next).trim(), sql.trim())
})

test('the page shows every task on one page, with filters, overdue marking and the add button', () => {
  assert.match(page, /paginate=\{false\}/)
  assert.match(page, /add_recommended_tasks/)
  for (const f of ["'todo'", "'in_progress'", "'overdue'", "'done'"]) assert.ok(page.includes(f), `${f} filter`)
  assert.match(page, /Overdue ·/)
  assert.match(read('src/admin/DataTable.jsx'), /paginate && table\.getPageCount\(\) > 1/)
  assert.match(read('src/admin/ResourcePage.jsx'), /paginate = true/)   // other tables keep paging by default
})
