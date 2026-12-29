// Runs the queued AI automation jobs. Called from the cron Edge Function with a service-role client.
// Safety properties:
//  - eligibility (platform switch, plan, active subscription) is decided in SQL by ai_enqueue_automations;
//  - every query is scoped by job.wedding_id, which comes from the database row, never from user input;
//  - each job is idempotent: recommendations upsert on (wedding_id, dedupe_key) and notifications are sent only for rows
//    that were newly inserted, so a retry after a partial failure cannot duplicate them;
//  - failures are retried with back-off by ai_finish_job; nothing is ever sent outside Nuptera.
import { buildDailyRecommendations, buildWeeklyReport, type Input, type Rec } from './automations.ts'

// deno-lint-ignore no-explicit-any
type Db = any
export type Job = { id: string; wedding_id: string; kind: 'daily_briefing' | 'weekly_report'; period_key: string }

/** Today's date in Manila (UTC+8), as YYYY-MM-DD. */
export const manilaDate = (now: Date) => new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10)

export const manilaHour = (now: Date) => new Date(now.getTime() + 8 * 3600_000).getUTCHours()
export const ENQUEUE_FROM_HOUR = 6

// deno-lint-ignore no-explicit-any
const must = (r: { data: any; error: { message: string } | null }, what: string): any => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data }

export async function loadInput(db: Db, weddingId: string, today: string, appUrl: string): Promise<Input> {
  const [w, tasks, items, payments, guests, vendors, events, site] = await Promise.all([
    db.from('weddings').select('couple_name,wedding_date,venue,slug,total_budget').eq('id', weddingId).maybeSingle(),
    db.from('tasks').select('id,title,category,priority,status,due_date').eq('wedding_id', weddingId).limit(500),
    db.from('budget_items').select('category,name,estimated_cost,actual_cost,paid_amount,payment_deadline').eq('wedding_id', weddingId).limit(500),
    db.from('vendor_payments').select('vendor_id,amount,due_date,paid_on').eq('wedding_id', weddingId).limit(500),
    db.from('guests').select('id,first_name,last_name,side,invitation_status,rsvp_status,attending_count,dietary,email,phone').eq('wedding_id', weddingId).limit(2000),
    db.from('vendors').select('id,name,category,contact_name,booking_status,quotation,deadline,email,phone,contract_path').eq('wedding_id', weddingId).limit(200),
    db.from('timeline_events').select('start_time,title,location,responsible').eq('wedding_id', weddingId).limit(200),
    db.from('wedding_websites').select('rsvp_deadline').eq('wedding_id', weddingId).maybeSingle(),
  ])
  const wedding = must(w, 'wedding'); if (!wedding) throw new Error('wedding_not_found')
  return { today, appUrl, wedding, tasks: must(tasks, 'tasks') ?? [], items: must(items, 'budget_items') ?? [], payments: must(payments, 'vendor_payments') ?? [], guests: must(guests, 'guests') ?? [],
    vendors: must(vendors, 'vendors') ?? [], events: must(events, 'timeline_events') ?? [], rsvpDeadline: site?.data?.rsvp_deadline ?? null }
}

/** Store the recommendations; returns the ones that were new. Notifies the couple once per new briefing / weekly report. */
export async function storeRecommendations(db: Db, weddingId: string, recs: Rec[]): Promise<Rec[]> {
  if (!recs.length) return []
  const rows = recs.map((r) => ({ wedding_id: weddingId, kind: r.kind, severity: r.severity, title: r.title, body: r.body, draft: r.draft, data: r.data, dedupe_key: r.dedupe_key }))
  const inserted = must(await db.from('ai_recommendations').upsert(rows, { onConflict: 'wedding_id,dedupe_key', ignoreDuplicates: true }).select('dedupe_key'), 'ai_recommendations') ?? []
  const fresh = new Set(inserted.map((r: { dedupe_key: string }) => r.dedupe_key))
  return recs.filter((r) => fresh.has(r.dedupe_key))
}

async function notifyCouple(db: Db, weddingId: string, rec: Rec) {
  const members = must(await db.from('wedding_members').select('user_id').eq('wedding_id', weddingId).in('role', ['owner', 'partner']), 'wedding_members') ?? []
  if (!members.length) return 0
  const type = rec.kind === 'weekly_report' ? 'ai_weekly_report' : 'ai_briefing'
  const body = rec.body.split('\n')[0]?.slice(0, 300) ?? ''
  must(await db.from('notifications').insert(members.map((m: { user_id: string }) => ({ user_id: m.user_id, wedding_id: weddingId, type, title: rec.title, body }))), 'notifications')
  return members.length
}

export async function processJob(db: Db, job: Job, today: string, appUrl: string) {
  const input = await loadInput(db, job.wedding_id, today, appUrl)
  const recs = job.kind === 'weekly_report' ? [buildWeeklyReport(input)] : buildDailyRecommendations(input, job.period_key)
  const fresh = await storeRecommendations(db, job.wedding_id, recs)
  let notified = 0
  for (const r of fresh) if (r.kind === 'briefing' || r.kind === 'weekly_report') notified += await notifyCouple(db, job.wedding_id, r)
  return { recommendations: recs.length, new: fresh.length, notified }
}

export async function runAutomations(db: Db, now: Date, appUrl: string, limit = 10) {
  const today = manilaDate(now)
  const out: Record<string, unknown> = { today }
  // New daily jobs are queued only from 06:00 Manila time, so a briefing never lands in the middle of the night.
  if (manilaHour(now) >= ENQUEUE_FROM_HOUR) {
    const enq = await db.rpc('ai_enqueue_automations', { p_today: today }); if (enq.error) throw new Error(`enqueue: ${enq.error.message}`)
    out.enqueued = enq.data
  } else out.enqueued = 'waiting until 06:00 Manila time'
  const claimed = await db.rpc('ai_claim_jobs', { p_limit: limit }); if (claimed.error) throw new Error(`claim: ${claimed.error.message}`)
  let ok = 0, failed = 0
  for (const job of (claimed.data ?? []) as Job[]) {
    try {
      const result = await processJob(db, job, today, appUrl)
      await db.rpc('ai_finish_job', { p_id: job.id, p_ok: true, p_result: result }); ok++
    } catch (e) {
      console.error('ai job failed', job.id, (e as Error).message)
      await db.rpc('ai_finish_job', { p_id: job.id, p_ok: false, p_error: (e as Error).message?.slice(0, 400) ?? 'error' }); failed++
    }
  }
  out.processed = ok + failed; out.succeeded = ok; out.failed = failed
  await db.rpc('ai_prune_automations')
  return out
}
