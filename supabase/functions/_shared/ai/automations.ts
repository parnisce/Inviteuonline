// Pure logic for the scheduled automations. No database, no network, no AI model.
// Everything here is computed from the couple's own records, so a briefing can never contain an invented number.
// Prepared messages ("drafts") are plain templates for the couple to copy; Nuptera never sends them.
import { budgetAlerts, budgetSummary, dayDiff, guestSummary, iso, money, pendingGuests, safeText, scheduleIssues, taskStats, overdueTasks, vendorOverview } from './logic.ts'

type Row = Record<string, any> // deno-lint-ignore no-explicit-any
export type Severity = 'info' | 'attention' | 'urgent'
export type RecKind = 'briefing' | 'budget_alert' | 'rsvp_followup' | 'vendor_followup' | 'schedule_alert' | 'weekly_report'
export type Rec = { kind: RecKind; severity: Severity; title: string; body: string; draft: string | null; data: Record<string, unknown>; dedupe_key: string }
export type Input = {
  today: string                       // YYYY-MM-DD in Manila time
  appUrl: string
  wedding: Row                        // couple_name, wedding_date, slug, total_budget
  tasks: Row[]; items: Row[]; payments: Row[]; guests: Row[]; vendors: Row[]; events: Row[]
  rsvpDeadline?: string | null
}

export const MAX_RECS_PER_RUN = 12

export const peso = (n: number) => `₱${money(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** ISO week label such as 2027-W02 (same as Postgres IYYY-"W"IW). */
export function isoWeek(day: string): string {
  const d = new Date(day + 'T00:00:00Z')
  const dow = (d.getUTCDay() + 6) % 7                 // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow + 3)               // Thursday of this week decides the year
  const year = d.getUTCFullYear()
  const jan4 = new Date(Date.UTC(year, 0, 4))
  const week = 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7)
  return `${year}-W${String(week).padStart(2, '0')}`
}
export function shortHash(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) }
const sev = (urgent: boolean, attention: boolean): Severity => (urgent ? 'urgent' : attention ? 'attention' : 'info')
const daysToGo = (w: Row, today: string) => (w.wedding_date ? dayDiff(today, iso(w.wedding_date)!) : null)

function snapshot(i: Input) {
  const t = taskStats(i.tasks, i.today)
  const b = budgetSummary(i.wedding, i.items, i.payments, i.today)
  const g = guestSummary(i.guests)
  const v = vendorOverview(i.vendors, i.payments)
  return { t, b, g, v, overdue: overdueTasks(i.tasks, i.today), pending: pendingGuests(i.guests), days: daysToGo(i.wedding, i.today) }
}

/** The couple's own RSVP reminder text, as a template. Placeholder {name} is for them to replace. */
export function rsvpReminderDraft(couple: string, link: string, deadline: string | null): string {
  return `Hi {name}! ${couple} here. We would love to celebrate with you, and we have not received your RSVP yet. ` +
    `Could you let us know if you can make it${deadline ? ` by ${deadline}` : ''}? You can reply here: ${link}\nThank you!`
}
export function vendorInquiryDraft(vendor: Row, couple: string, date: string | null): string {
  return `Hello ${safeText(vendor.contact_name, 60) || 'there'}, this is ${couple}. We are planning our wedding${date ? ` on ${date}` : ''} and are interested in your ${safeText(vendor.category, 40).toLowerCase() || 'services'}. ` +
    `Could you please confirm whether that date is available and send us your quotation and what it includes? Thank you!`
}

// ---------- daily ----------
export function buildDailyRecommendations(i: Input, periodKey: string): Rec[] {
  const s = snapshot(i), week = isoWeek(i.today), couple = safeText(i.wedding.couple_name, 100) || 'Our wedding'
  const recs: Rec[] = []

  // 1. the briefing
  const lines: string[] = []
  if (s.days !== null) lines.push(s.days >= 0 ? `${plural(s.days, 'day')} to go${i.wedding.wedding_date ? ` (${iso(i.wedding.wedding_date)})` : ''}.` : `The wedding date was ${plural(-s.days, 'day')} ago.`)
  lines.push(`Checklist: ${s.t.done} of ${s.t.total} done (${s.t.percent_done}%). ${plural(s.t.overdue, 'task')} overdue, ${plural(s.t.due_in_14_days, 'task')} due in the next 14 days.`)
  if (s.b.has_total_budget) lines.push(`Budget: ${peso(s.b.committed_total)} committed of ${peso(s.b.total_budget)}; ${s.b.remaining_budget >= 0 ? peso(s.b.remaining_budget) + ' remaining' : peso(-s.b.remaining_budget) + ' over budget'}.`)
  else lines.push('Budget: no total budget is set yet.')
  lines.push(`Guests: ${s.g.pending} of ${s.g.invited_records} have not replied; ${s.g.expected_headcount} expected so far.`)
  const awaiting = s.v.filter((x) => ['inquiry', 'quoted'].includes(x.booking_status)).length
  lines.push(`Vendors: ${awaiting} still awaiting a decision, ${s.v.filter((x) => x.booking_status === 'confirmed').length} confirmed.`)
  const overBudget = s.b.has_total_budget && s.b.remaining_budget < 0
  recs.push({ kind: 'briefing', severity: sev(s.t.overdue > 0 || overBudget, s.t.due_in_14_days > 0 || s.pending.length > 0),
    title: s.days !== null && s.days >= 0 ? `Daily briefing · ${plural(s.days, 'day')} to go` : 'Daily briefing',
    body: lines.join('\n'), draft: null,
    data: { tasks: s.t, budget: { total: s.b.total_budget, committed: s.b.committed_total, remaining: s.b.remaining_budget }, guests: { pending: s.g.pending, headcount: s.g.expected_headcount }, top_overdue: s.overdue.slice(0, 3) },
    dedupe_key: `briefing:${periodKey}` })

  // 2. budget alerts (not the "info" ones; those are in the briefing)
  for (const a of budgetAlerts(s.b).filter((x) => x.level !== 'info')) {
    recs.push({ kind: 'budget_alert', severity: a.level === 'high' ? 'urgent' : 'attention', title: a.level === 'high' ? 'Budget needs attention' : 'Budget heads-up', body: a.message, draft: null,
      data: { remaining: s.b.remaining_budget, committed: s.b.committed_total }, dedupe_key: `budget:${shortHash(a.message)}:${week}` })
  }
  const soon = [...s.b.item_payments_due_in_30_days.filter((p) => dayDiff(i.today, p.due!) <= 7).map((p) => ({ what: p.name, due: p.due!, amount: p.outstanding })),
    ...s.b.vendor_payments_due_in_30_days.filter((p) => dayDiff(i.today, p.due!) <= 7).map((p) => ({ what: 'Vendor payment', due: p.due!, amount: p.amount }))]
  if (soon.length) recs.push({ kind: 'budget_alert', severity: 'attention', title: `${plural(soon.length, 'payment')} due this week`,
    body: soon.map((p) => `${p.what}: ${peso(p.amount)} due ${p.due}`).join('\n'), draft: null, data: { payments: soon }, dedupe_key: `pay7:${week}` })

  // 3. guests who have not replied (a template for the couple; nothing is sent)
  if (s.pending.length && s.g.invitations_sent > 0) {
    const dl = iso(i.rsvpDeadline), left = dl ? dayDiff(i.today, dl) : null
    const passed = left !== null && left < 0
    const names = s.pending.slice(0, 8).map((p) => p.name).join(', ')
    recs.push({ kind: 'rsvp_followup', severity: sev(passed, left !== null && left <= 14), title: `${plural(s.pending.length, 'guest')} ${s.pending.length === 1 ? 'has' : 'have'} not replied yet`,
      body: `${passed ? `The RSVP deadline (${dl}) has passed. ` : left !== null ? `The RSVP deadline is in ${plural(left, 'day')} (${dl}). ` : ''}Waiting on: ${names}${s.pending.length > 8 ? ` and ${s.pending.length - 8} more` : ''}.\nBelow is a message you can copy. Nuptera does not send it for you.`,
      draft: rsvpReminderDraft(couple, `${i.appUrl}/w/${safeText(i.wedding.slug, 80)}`, dl), data: { pending: s.pending.length, deadline: dl, guests: s.pending.slice(0, 25).map((p) => p.name) }, dedupe_key: `rsvp:${week}` })
  }

  // 4. vendors that need a nudge
  const vend: Rec[] = []
  for (const v of s.v) {
    const raw = i.vendors.find((r) => r.id === v.id) ?? {}
    const left = v.deadline ? dayDiff(i.today, v.deadline) : null
    if (['inquiry', 'quoted'].includes(v.booking_status) && left !== null && left <= 14) {
      const missingQuote = !(v.quotation > 0)
      vend.push({ kind: 'vendor_followup', severity: sev(left < 0, left <= 7), title: `${v.name}: decision ${left < 0 ? 'overdue' : 'due soon'}`,
        body: `${v.name} (${v.category}) is still "${v.booking_status}" and its deadline ${left < 0 ? `passed ${plural(-left, 'day')} ago` : `is in ${plural(left, 'day')}`} (${v.deadline}).${missingQuote ? ' No quotation amount is recorded yet.' : ''}`,
        draft: missingQuote ? vendorInquiryDraft(raw, couple, iso(i.wedding.wedding_date)) : null, data: { vendor_id: v.id, status: v.booking_status }, dedupe_key: `vendor:${v.id}:decision:${week}` })
    } else if (['booked', 'confirmed'].includes(v.booking_status) && !v.has_contract) {
      vend.push({ kind: 'vendor_followup', severity: 'attention', title: `${v.name}: no contract on file`, body: `${v.name} (${v.category}) is ${v.booking_status}, but no contract has been uploaded.`, draft: null,
        data: { vendor_id: v.id }, dedupe_key: `vendor:${v.id}:contract:${week}` })
    }
  }
  recs.push(...vend.sort((a, b) => (a.severity === 'urgent' ? 0 : 1) - (b.severity === 'urgent' ? 0 : 1)).slice(0, 5))

  // 5. schedule problems
  for (const x of scheduleIssues(i.events).issues.slice(0, 3)) recs.push({ kind: 'schedule_alert', severity: 'attention', title: 'Check your wedding-day timeline', body: x.message, draft: null, data: { type: x.type }, dedupe_key: `schedule:${shortHash(x.message)}:${week}` })

  return recs.slice(0, MAX_RECS_PER_RUN)
}

// ---------- weekly report ----------
export function buildWeeklyReport(i: Input): Rec {
  const s = snapshot(i), week = isoWeek(i.today)
  const lines: string[] = []
  lines.push(`Progress: ${s.t.percent_done}% of your checklist is done (${s.t.done} of ${s.t.total}).`)
  lines.push(`Outstanding: ${plural(s.t.open, 'task')} open, ${s.t.overdue} overdue, ${s.t.due_in_14_days} due in the next 14 days.`)
  lines.push(s.b.has_total_budget
    ? `Budget: ${peso(s.b.committed_total)} committed, ${peso(s.b.paid_total)} paid, ${s.b.remaining_budget >= 0 ? peso(s.b.remaining_budget) + ' left' : peso(-s.b.remaining_budget) + ' over'} of ${peso(s.b.total_budget)}.`
    : `Budget: ${peso(s.b.committed_total)} committed, ${peso(s.b.paid_total)} paid. No total budget is set.`)
  lines.push(`Guests: ${s.g.invited_records} on the list, ${s.g.attending_records} attending (${s.g.expected_headcount} people), ${s.g.declined} declined, ${s.g.pending} waiting. Response rate ${s.g.response_rate_percent ?? 0}%.`)
  const byStatus: Record<string, number> = {}; for (const v of s.v) byStatus[v.booking_status] = (byStatus[v.booking_status] || 0) + 1
  lines.push(`Vendors: ${s.v.length ? Object.entries(byStatus).map(([k, n]) => `${n} ${k}`).join(', ') : 'none added yet'}.`)
  const upcoming = [...s.overdue.map((t) => `Overdue: ${t.title} (${t.days_overdue}d)`),
    ...i.tasks.filter((t) => t.status !== 'done' && t.due_date && iso(t.due_date)! >= i.today && dayDiff(i.today, iso(t.due_date)!) <= 14).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))).map((t) => `Due ${iso(t.due_date)}: ${safeText(t.title, 80)}`)].slice(0, 6)
  if (upcoming.length) lines.push('Coming up:\n' + upcoming.map((u) => `• ${u}`).join('\n'))
  const priorities: string[] = []
  if (s.overdue.length) priorities.push(`Clear the ${plural(s.overdue.length, 'overdue task')}, starting with "${s.overdue[0].title}".`)
  if (s.b.has_total_budget && s.b.remaining_budget < 0) priorities.push(`Review the budget: you are ${peso(-s.b.remaining_budget)} over.`)
  const dueNow = s.b.item_payments_due_in_30_days.length + s.b.vendor_payments_due_in_30_days.length
  if (dueNow) priorities.push(`Plan for ${plural(dueNow, 'payment')} due in the next 30 days.`)
  if (s.pending.length && s.g.invitations_sent > 0) priorities.push(`Follow up with ${plural(s.pending.length, 'guest')} who have not replied.`)
  const undecided = s.v.filter((v) => ['inquiry', 'quoted'].includes(v.booking_status)).length
  if (undecided) priorities.push(`Decide on ${plural(undecided, 'vendor')} still awaiting a booking.`)
  if (priorities.length) lines.push('Suggested priorities:\n' + priorities.slice(0, 3).map((p, n) => `${n + 1}. ${p}`).join('\n'))
  return { kind: 'weekly_report', severity: sev(s.t.overdue > 0, s.t.due_in_14_days > 0), title: `Weekly report · ${week}`, body: lines.join('\n'), draft: null,
    data: { tasks: s.t, guests: { pending: s.g.pending, headcount: s.g.expected_headcount }, budget: { remaining: s.b.remaining_budget }, priorities }, dedupe_key: `weekly:${week}` }
}
