// Pure, dependency-free logic for the AI Copilot. Everything numeric that the AI reports is calculated HERE,
// from database rows, never by the language model. Imported by Edge Functions (Deno) and by the Node unit tests.

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const
export const MEMORY_KINDS = ['preference', 'decision', 'fact', 'style'] as const

/** Round to 2 decimals (money). Non-finite input becomes 0. */
export const money = (n: unknown): number => { const v = Number(n); return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0 }

/** Strip control characters and cap the length. */
export function safeText(s: unknown, max = 500): string {
  return String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max)
}

/**
 * Wrap text that came from outside the couple's own chat (vendor notes, guest messages, task notes, saved memory)
 * so the model is told it is DATA. A closing tag inside the text cannot end the block.
 */
export function fence(source: string, text: unknown, max = 600): string {
  const body = safeText(text, max).replace(/<\/?\s*untrusted_data[^>]*>/gi, '[tag removed]')
  return `<untrusted_data source="${source.replace(/[^a-z0-9_ -]/gi, '')}">${body}</untrusted_data>`
}

export const iso = (d: string | null | undefined) => (d ? String(d).slice(0, 10) : null)
export const dayDiff = (from: string, to: string) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000)

type Row = Record<string, any>

// ---------- tasks ----------
export function taskStats(tasks: Row[], today: string) {
  const open = tasks.filter((t) => t.status !== 'done')
  const overdue = open.filter((t) => t.due_date && iso(t.due_date)! < today)
  const dueSoon = open.filter((t) => t.due_date && iso(t.due_date)! >= today && dayDiff(today, iso(t.due_date)!) <= 14)
  const total = tasks.length, done = total - open.length
  return { total, done, open: open.length, overdue: overdue.length, due_in_14_days: dueSoon.length, percent_done: total ? Math.round((done / total) * 100) : 0 }
}
export const overdueTasks = (tasks: Row[], today: string) =>
  tasks.filter((t) => t.status !== 'done' && t.due_date && iso(t.due_date)! < today)
    .map((t) => ({ id: t.id, title: safeText(t.title, 200), category: t.category, priority: t.priority, due_date: iso(t.due_date), days_overdue: dayDiff(iso(t.due_date)!, today) }))
    .sort((a, b) => b.days_overdue - a.days_overdue)

// ---------- budget ----------
export function budgetSummary(wedding: Row, items: Row[], payments: Row[], today: string) {
  const sum = (k: string) => money(items.reduce((s, i) => s + Number(i[k] || 0), 0))
  const total = money(wedding.total_budget), estimated = sum('estimated_cost'), actual = sum('actual_cost'), paid = sum('paid_amount')
  const committed = actual > 0 ? actual : estimated
  const cats: Record<string, { category: string; estimated: number; actual: number; paid: number; items: number }> = {}
  for (const i of items) {
    const c = (cats[i.category || 'Other'] ??= { category: i.category || 'Other', estimated: 0, actual: 0, paid: 0, items: 0 })
    c.estimated = money(c.estimated + Number(i.estimated_cost || 0)); c.actual = money(c.actual + Number(i.actual_cost || 0)); c.paid = money(c.paid + Number(i.paid_amount || 0)); c.items++
  }
  const upcoming = items.filter((i) => i.payment_deadline && money(i.actual_cost || i.estimated_cost) > money(i.paid_amount) && iso(i.payment_deadline)! >= today && dayDiff(today, iso(i.payment_deadline)!) <= 30)
    .map((i) => ({ name: safeText(i.name, 100), category: i.category, due: iso(i.payment_deadline), outstanding: money(money(i.actual_cost || i.estimated_cost) - money(i.paid_amount)) }))
    .sort((a, b) => String(a.due).localeCompare(String(b.due)))
  const unpaidPayments = payments.filter((p) => !p.paid_on && p.due_date && iso(p.due_date)! >= today && dayDiff(today, iso(p.due_date)!) <= 30)
    .map((p) => ({ vendor_id: p.vendor_id, amount: money(p.amount), due: iso(p.due_date) })).sort((a, b) => String(a.due).localeCompare(String(b.due)))
  return {
    total_budget: total, estimated_total: estimated, actual_total: actual, paid_total: paid,
    committed_total: money(committed), remaining_budget: money(total - committed), unpaid_balance: money(Math.max(0, committed - paid)),
    percent_of_budget_committed: total > 0 ? Math.round((committed / total) * 100) : null,
    has_total_budget: total > 0, categories: Object.values(cats).sort((a, b) => b.actual + b.estimated - (a.actual + a.estimated)),
    item_payments_due_in_30_days: upcoming, vendor_payments_due_in_30_days: unpaidPayments,
  }
}
export function budgetAlerts(s: ReturnType<typeof budgetSummary>) {
  const alerts: { level: 'high' | 'medium' | 'info'; message: string }[] = []
  if (!s.has_total_budget) alerts.push({ level: 'info', message: 'No total budget is set, so remaining funds cannot be calculated.' })
  else if (s.remaining_budget < 0) alerts.push({ level: 'high', message: `Committed costs exceed the total budget by ${Math.abs(s.remaining_budget)}.` })
  else if ((s.percent_of_budget_committed ?? 0) >= 90) alerts.push({ level: 'medium', message: `${s.percent_of_budget_committed}% of the total budget is already committed.` })
  for (const c of s.categories) if (c.estimated > 0 && c.actual > c.estimated) alerts.push({ level: 'medium', message: `${c.category}: actual cost ${c.actual} is above the estimate ${c.estimated}.` })
  if (s.item_payments_due_in_30_days.length + s.vendor_payments_due_in_30_days.length) alerts.push({ level: 'info', message: `${s.item_payments_due_in_30_days.length + s.vendor_payments_due_in_30_days.length} payment(s) are due in the next 30 days.` })
  return alerts
}

// ---------- guests ----------
export function guestSummary(guests: Row[]) {
  const by = (s: string) => guests.filter((g) => g.rsvp_status === s)
  const attending = by('attending')
  const dietary: Record<string, number> = {}
  for (const g of attending) { const d = safeText(g.dietary, 60).toLowerCase(); if (d) dietary[d] = (dietary[d] || 0) + 1 }
  const side = (s: string) => guests.filter((g) => g.side === s).length
  return {
    invited_records: guests.length, invitations_sent: guests.filter((g) => g.invitation_status === 'sent').length,
    attending_records: attending.length, expected_headcount: attending.reduce((n, g) => n + Math.max(1, Number(g.attending_count || 1)), 0),
    declined: by('declined').length, pending: by('pending').length,
    response_rate_percent: guests.length ? Math.round(((guests.length - by('pending').length) / guests.length) * 100) : null,
    by_side: { bride: side('bride'), groom: side('groom'), both: side('both') }, dietary_requirements_among_attending: dietary,
  }
}
export const pendingGuests = (guests: Row[]) => guests.filter((g) => g.rsvp_status === 'pending')
  .map((g) => ({ id: g.id, name: safeText(`${g.first_name} ${g.last_name || ''}`, 100), side: g.side, invitation_status: g.invitation_status, has_email: !!g.email, has_phone: !!g.phone }))

// ---------- vendors ----------
export function vendorOverview(vendors: Row[], payments: Row[]) {
  return vendors.map((v) => {
    const paid = money(payments.filter((p) => p.vendor_id === v.id && p.paid_on).reduce((s, p) => s + Number(p.amount || 0), 0))
    return { id: v.id, name: safeText(v.name, 100), category: v.category, booking_status: v.booking_status, quotation: money(v.quotation), paid, outstanding: money(Math.max(0, Number(v.quotation || 0) - paid)),
      deadline: iso(v.deadline), has_contract: !!v.contract_path, missing: [!v.email && !v.phone ? 'contact details' : '', !(Number(v.quotation) > 0) ? 'quotation amount' : '', !v.contract_path && ['booked', 'confirmed'].includes(v.booking_status) ? 'contract' : ''].filter(Boolean) }
  })
}
export function compareQuotations(vendors: Row[]) {
  const groups: Record<string, Row[]> = {}
  for (const v of vendors) (groups[v.category || 'Other'] ??= []).push(v)
  return Object.entries(groups).map(([category, list]) => {
    const priced = list.filter((v) => Number(v.quotation) > 0).sort((a, b) => Number(a.quotation) - Number(b.quotation))
    const lo = priced[0] ? money(priced[0].quotation) : null, hi = priced.length ? money(priced[priced.length - 1].quotation) : null
    return { category, vendors: list.map((v) => ({ name: safeText(v.name, 100), quotation: Number(v.quotation) > 0 ? money(v.quotation) : null, booking_status: v.booking_status })),
      lowest: lo, highest: hi, spread: lo !== null && hi !== null ? money(hi - lo) : null, comparable: priced.length >= 2,
      note: priced.length < 2 ? 'Fewer than two priced quotations, so there is nothing to compare yet.' : 'Quotation amounts are single totals; inclusions are not recorded, so compare scope before price.' }
  })
}

// ---------- timeline ----------
export function scheduleIssues(events: Row[]) {
  const sorted = [...events].sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)))
  const at = (e: Row) => String(e.start_time).slice(0, 5)
  const issues: { type: string; message: string }[] = []
  for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length; j++) {
    if (at(sorted[i]) !== at(sorted[j])) break
    const a = sorted[i], b = sorted[j]
    const same = a.responsible && b.responsible && String(a.responsible).toLowerCase() === String(b.responsible).toLowerCase()
    issues.push({ type: same ? 'same_person_same_time' : 'same_start_time', message: `"${safeText(a.title, 80)}" and "${safeText(b.title, 80)}" both start at ${at(a)}${same ? ` and both depend on ${safeText(a.responsible, 60)}` : ''}.` })
  }
  const missing = sorted.filter((e) => !e.location).length
  return { events: sorted.map((e) => ({ time: at(e), title: safeText(e.title, 120), location: e.location ?? null, responsible: e.responsible ?? null })), issues,
    limitations: ['Events only have a start time (no duration), so overlaps between events that start at different times cannot be detected.'], events_without_location: missing }
}

// ---------- proposals (validated again in SQL before execution) ----------
export type Validated = { ok: true; value: Row; title: string; description: string } | { ok: false; error: string }
export function validateAction(type: string, payload: unknown): Validated {
  const p = (payload && typeof payload === 'object' ? payload : {}) as Row
  if (type === 'create_task') {
    const title = safeText(p.title, 200); if (!title) return { ok: false, error: 'title is required' }
    const priority = p.priority === undefined ? 'medium' : String(p.priority); if (!(TASK_PRIORITIES as readonly string[]).includes(priority)) return { ok: false, error: 'priority must be low, medium or high' }
    let due: string | null = null
    if (p.due_date) { due = String(p.due_date).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(Date.parse(due + 'T00:00:00Z'))) return { ok: false, error: 'due_date must be YYYY-MM-DD' } }
    const value = { title, category: safeText(p.category, 60) || 'General', due_date: due, priority, notes: safeText(p.notes, 1000) }
    return { ok: true, value, title: `Add task: ${title}`, description: [value.category, due ? `due ${due}` : 'no due date', `${priority} priority`].join(' · ') }
  }
  if (type === 'save_memory') {
    const content = safeText(p.content, 1000); if (!content) return { ok: false, error: 'content is required' }
    const kind = p.kind === undefined ? 'fact' : String(p.kind); if (!(MEMORY_KINDS as readonly string[]).includes(kind)) return { ok: false, error: 'kind must be preference, decision, fact or style' }
    return { ok: true, value: { kind, content }, title: `Remember: ${content.slice(0, 80)}${content.length > 80 ? '…' : ''}`, description: `Saved to your wedding memory as a ${kind}.` }
  }
  return { ok: false, error: 'unsupported action' }
}

/** Deterministic key so the same proposal in the same conversation is stored only once. */
export function idempotencyKey(...parts: unknown[]): string {
  const s = parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join('|')
  let h1 = 0x811c9dc5, h2 = 0x01000193
  for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 0x01000193) >>> 0; h2 = Math.imul(h2 ^ s.charCodeAt(i), 0x85ebca6b) >>> 0 }
  return `k${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}${s.length.toString(16)}`
}

/** Cost estimate from per-million-token prices you configure; unknown prices give 0 (tokens are always logged). */
export const estimateCostUsd = (inTok: number, outTok: number, priceIn = 0, priceOut = 0) => Math.round(((inTok * priceIn + outTok * priceOut) / 1e6) * 1e6) / 1e6

/** Keep the most recent messages that fit in `maxChars`, always starting with a user message. */
export function trimHistory<T extends { role: string; content: string }>(msgs: T[], maxChars = 24000, maxCount = 24): T[] {
  const out: T[] = []; let n = 0
  for (let i = msgs.length - 1; i >= 0 && out.length < maxCount; i--) { n += msgs[i].content.length; if (n > maxChars && out.length) break; out.unshift(msgs[i]) }
  while (out.length && out[0].role !== 'user') out.shift()
  return out
}
