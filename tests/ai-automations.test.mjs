import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDailyRecommendations, buildWeeklyReport, isoWeek, rsvpReminderDraft, MAX_RECS_PER_RUN } from '../supabase/functions/_shared/ai/automations.ts'
import { manilaDate, manilaHour, processJob, runAutomations } from '../supabase/functions/_shared/ai/runner.ts'

const TODAY = '2027-01-10'
const base = () => ({
  today: TODAY, appUrl: 'https://example.test', rsvpDeadline: '2027-01-20',
  wedding: { couple_name: 'Ana & Ben', wedding_date: '2027-05-01', slug: 'ana-and-ben', total_budget: 100000 },
  tasks: [{ id: 1, title: 'Book florist', status: 'todo', due_date: '2027-01-01' }, { id: 2, title: 'Cake tasting', status: 'todo', due_date: '2027-01-15' }, { id: 3, title: 'Venue', status: 'done', due_date: '2026-12-01' }],
  items: [{ category: 'Venue', name: 'Hall', estimated_cost: 60000, actual_cost: 70000, paid_amount: 20000, payment_deadline: '2027-01-14' }, { category: 'Food', name: 'Catering', estimated_cost: 50000, actual_cost: 0, paid_amount: 0 }],
  payments: [], events: [{ start_time: '15:00:00', title: 'Photos', responsible: 'Dina' }, { start_time: '15:00:00', title: 'Cocktails', responsible: 'dina' }],
  guests: [{ id: 'g1', first_name: 'Cara', last_name: 'Lim', rsvp_status: 'pending', invitation_status: 'sent', email: 'cara@example.com', phone: '0917' }, { id: 'g2', first_name: 'Dan', last_name: 'Ong', rsvp_status: 'attending', attending_count: 2, invitation_status: 'sent' }],
  vendors: [{ id: 'v1', name: 'Bloom Co', category: 'Florist', booking_status: 'quoted', quotation: 0, deadline: '2027-01-12', contact_name: 'Mia' }, { id: 'v2', name: 'Lens', category: 'Photo', booking_status: 'booked', quotation: 30000, contract_path: null }],
})

test('isoWeek matches the Postgres IYYY-"W"IW labels', () => {
  const cases = { '2027-01-04': '2027-W01', '2027-01-10': '2027-W01', '2027-01-11': '2027-W02', '2027-01-01': '2026-W53', '2026-12-29': '2026-W53', '2026-06-15': '2026-W25', '2025-12-29': '2026-W01' }
  for (const [d, w] of Object.entries(cases)) assert.equal(isoWeek(d), w, d)
})
test('manila date and hour', () => {
  assert.equal(manilaDate(new Date('2026-12-29T17:00:00Z')), '2026-12-30'); assert.equal(manilaHour(new Date('2026-12-29T17:00:00Z')), 1)
  assert.equal(manilaDate(new Date('2026-12-29T15:59:00Z')), '2026-12-29')
})
test('daily briefing states exact numbers from the records', () => {
  const r = buildDailyRecommendations(base(), TODAY)
  const b = r.find((x) => x.kind === 'briefing')
  assert.match(b.body, /111 days to go/); assert.match(b.body, /Checklist: 1 of 3 done \(33%\)\. 1 task overdue, 1 task due in the next 14 days/)
  assert.match(b.body, /₱70,000 committed of ₱100,000/); assert.match(b.body, /Guests: 1 of 2 have not replied; 2 expected/)
  assert.equal(b.severity, 'urgent'); assert.equal(b.dedupe_key, 'briefing:2027-01-10')
})
test('budget, rsvp, vendor and schedule recommendations appear for real problems', () => {
  const r = buildDailyRecommendations(base(), TODAY)
  assert.ok(r.some((x) => x.kind === 'budget_alert' && /Venue: actual cost 70000 is above the estimate 60000/.test(x.body)))
  assert.ok(r.some((x) => x.kind === 'budget_alert' && /payment\(s\)? due this week|1 payment due this week/.test(x.title + x.body)))
  const rs = r.find((x) => x.kind === 'rsvp_followup'); assert.ok(rs); assert.match(rs.body, /Cara Lim/); assert.equal(rs.severity, 'attention')
  assert.ok(rs.draft.includes('https://example.test/w/ana-and-ben') && rs.draft.includes('{name}') && rs.draft.includes('2027-01-20'))
  const vf = r.filter((x) => x.kind === 'vendor_followup'); assert.equal(vf.length, 2)
  assert.ok(vf.find((x) => /Bloom Co/.test(x.title)).draft.includes('Mia')); assert.ok(vf.some((x) => /no contract/.test(x.title)))
  assert.ok(r.some((x) => x.kind === 'schedule_alert' && /depend on/.test(x.body)))
})
test('no contact details ever leak into a recommendation', () => {
  const all = JSON.stringify([...buildDailyRecommendations(base(), TODAY), buildWeeklyReport(base())])
  assert.ok(!all.includes('cara@example.com') && !all.includes('0917'))
})
test('rsvp reminder: urgent after the deadline, absent when nothing was sent or nobody is pending', () => {
  const late = buildDailyRecommendations({ ...base(), rsvpDeadline: '2027-01-05' }, TODAY).find((x) => x.kind === 'rsvp_followup'); assert.equal(late.severity, 'urgent'); assert.match(late.body, /has passed/)
  const unsent = base(); unsent.guests = unsent.guests.map((g) => ({ ...g, invitation_status: 'not_sent' }))
  assert.equal(buildDailyRecommendations(unsent, TODAY).some((x) => x.kind === 'rsvp_followup'), false)
  const done = base(); done.guests = done.guests.map((g) => ({ ...g, rsvp_status: 'attending' }))
  assert.equal(buildDailyRecommendations(done, TODAY).some((x) => x.kind === 'rsvp_followup'), false)
  assert.ok(rsvpReminderDraft('A & B', 'https://x', null).includes('https://x'))
})
test('dedupe keys are stable within a week and change the next week', () => {
  const k = (day) => buildDailyRecommendations({ ...base(), today: day }, day).filter((x) => x.kind !== 'briefing').map((x) => x.dedupe_key).sort()
  assert.deepEqual(k('2027-01-11'), k('2027-01-14')); assert.notDeepEqual(k('2027-01-11'), k('2027-01-18'))
  assert.equal(new Set(k('2027-01-11')).size, k('2027-01-11').length, 'keys unique')
})
test('a busy wedding is capped', () => {
  const b = base(); b.vendors = Array.from({ length: 30 }, (_, n) => ({ id: 'x' + n, name: 'V' + n, category: 'C', booking_status: 'booked', quotation: 1, contract_path: null }))
  b.events = Array.from({ length: 10 }, (_, n) => ({ start_time: '10:00:00', title: 'E' + n }))
  assert.ok(buildDailyRecommendations(b, TODAY).length <= MAX_RECS_PER_RUN)
})
test('weekly report: exact numbers, honest wording, priorities from the data', () => {
  const w = buildWeeklyReport(base())
  assert.equal(w.dedupe_key, 'weekly:2027-W01'); assert.match(w.body, /33% of your checklist is done \(1 of 3\)/); assert.match(w.body, /Outstanding: 2 tasks open, 1 overdue, 1 due in the next 14 days/)
  assert.match(w.body, /₱70,000 committed, ₱20,000 paid, ₱30,000 left of ₱100,000/); assert.match(w.body, /1\. Clear the 1 overdue task, starting with "Book florist"/)
  assert.ok(!/this week/i.test(w.body.split('\n').slice(0, 2).join('\n')), 'must not claim what was completed this week (no completion dates are stored)')
})
test('empty wedding still produces a sensible briefing', () => {
  const r = buildDailyRecommendations({ today: TODAY, appUrl: 'https://x', wedding: { couple_name: 'A & B', slug: 'a-b', total_budget: 0 }, tasks: [], items: [], payments: [], guests: [], vendors: [], events: [] }, TODAY)
  assert.equal(r.length, 1); assert.match(r[0].body, /no total budget/i); assert.equal(r[0].severity, 'info')
})

// ---------- runner with a fake database ----------
function fakeDb({ tables = {}, existing = [], failTable = null, jobs = [], members = [{ user_id: 'u1' }, { user_id: 'u2' }] } = {}) {
  const log = []
  const from = (table) => {
    const q = { table, filters: [], op: 'select' }; let payload
    const b = { select: () => b, eq: (k, v) => { q.filters.push([k, v]); return b }, in: () => b, limit: () => b,
      upsert: (rows) => { q.op = 'upsert'; payload = rows; return b },
      insert: async (rows) => { log.push({ kind: 'insert', table, rows }); return { error: null } },
      maybeSingle: async () => { log.push({ kind: 'query', table, filters: q.filters }); return { data: failTable === table ? null : (tables[table] ?? [])[0] ?? null, error: failTable === table ? { message: 'boom' } : null } },
      then: (res, rej) => { log.push({ kind: q.op === 'upsert' ? 'upsert' : 'query', table, filters: q.filters, rows: payload })
        const data = q.op === 'upsert' ? payload.filter((r) => !existing.includes(r.dedupe_key)).map((r) => ({ dedupe_key: r.dedupe_key })) : table === 'wedding_members' ? members : (tables[table] ?? [])
        return Promise.resolve({ data: failTable === table ? null : data, error: failTable === table ? { message: 'boom' } : null }).then(res, rej) } }
    return b
  }
  const rpc = async (name, args) => { log.push({ kind: 'rpc', name, args }); return name === 'ai_enqueue_automations' ? { data: 2, error: null } : name === 'ai_claim_jobs' ? { data: jobs, error: null } : { data: null, error: null } }
  return { from, rpc, log }
}
const T = () => ({ weddings: [base().wedding], tasks: base().tasks, budget_items: base().items, vendor_payments: [], guests: base().guests, vendors: base().vendors, timeline_events: base().events, wedding_websites: [{ rsvp_deadline: '2027-01-20' }] })
const JOB = { id: 'j1', wedding_id: 'W-1', kind: 'daily_briefing', period_key: TODAY }

test('runner: job reads only its own wedding, stores recommendations and notifies once', async () => {
  const db = fakeDb({ tables: T() })
  const r = await processJob(db, JOB, TODAY, 'https://example.test')
  assert.ok(r.recommendations >= 4); assert.equal(r.new, r.recommendations); assert.equal(r.notified, 2)
  for (const e of db.log.filter((x) => x.kind === 'query')) assert.ok(e.filters.some(([k, v]) => (k === 'wedding_id' || k === 'id') && v === 'W-1'), `${e.table} not scoped`)
  const up = db.log.find((x) => x.kind === 'upsert'); assert.ok(up.rows.every((x) => x.wedding_id === 'W-1'))
  const ins = db.log.filter((x) => x.kind === 'insert' && x.table === 'notifications'); assert.equal(ins.length, 1); assert.equal(ins[0].rows.length, 2); assert.equal(ins[0].rows[0].type, 'ai_briefing')
})
test('runner: a retry after success creates no duplicate notification', async () => {
  const first = fakeDb({ tables: T() }); await processJob(first, JOB, TODAY, 'https://x')
  const keys = first.log.find((x) => x.kind === 'upsert').rows.map((r) => r.dedupe_key)
  const second = fakeDb({ tables: T(), existing: keys }); const r = await processJob(second, JOB, TODAY, 'https://x')
  assert.equal(r.new, 0); assert.equal(r.notified, 0); assert.equal(second.log.some((x) => x.kind === 'insert'), false)
})
test('runner: a database error fails the job, reports it and writes nothing', async () => {
  const db = fakeDb({ tables: T(), failTable: 'tasks', jobs: [JOB] })
  const out = await runAutomations(db, new Date('2027-01-10T01:00:00Z'), 'https://x')
  assert.equal(out.failed, 1); assert.equal(out.succeeded, 0)
  const fin = db.log.find((x) => x.kind === 'rpc' && x.name === 'ai_finish_job'); assert.equal(fin.args.p_ok, false); assert.match(fin.args.p_error, /tasks: boom/)
  assert.equal(db.log.some((x) => x.kind === 'upsert' || x.kind === 'insert'), false)
})
test('runner: a successful run finishes the job as succeeded', async () => {
  const db = fakeDb({ tables: T(), jobs: [JOB] })
  const out = await runAutomations(db, new Date('2027-01-10T01:00:00Z'), 'https://x')
  assert.equal(out.succeeded, 1); const fin = db.log.find((x) => x.kind === 'rpc' && x.name === 'ai_finish_job'); assert.equal(fin.args.p_ok, true); assert.equal(fin.args.p_id, 'j1')
})
test('runner: no new jobs are queued before 06:00 Manila time, but queued jobs still run', async () => {
  const night = fakeDb({ tables: T(), jobs: [JOB] }); await runAutomations(night, new Date('2027-01-09T19:00:00Z'), 'https://x')   // 03:00 Manila
  assert.equal(night.log.some((x) => x.name === 'ai_enqueue_automations'), false); assert.ok(night.log.some((x) => x.name === 'ai_claim_jobs'))
  const day = fakeDb({ tables: T() }); await runAutomations(day, new Date('2027-01-10T00:30:00Z'), 'https://x')                      // 08:30 Manila
  assert.equal(day.log.filter((x) => x.name === 'ai_enqueue_automations').length, 1)
})
test('runner: weekly job produces the weekly report', async () => {
  const db = fakeDb({ tables: T() }); const r = await processJob(db, { ...JOB, kind: 'weekly_report', period_key: '2027-W01' }, TODAY, 'https://x')
  assert.equal(r.recommendations, 1); assert.equal(db.log.find((x) => x.kind === 'upsert').rows[0].kind, 'weekly_report')
  assert.equal(db.log.find((x) => x.kind === 'insert').rows[0].type, 'ai_weekly_report')
})
