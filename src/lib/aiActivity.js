// One readable "Recent activity" list for the AI Copilot, built from what really happened in this wedding:
// chats, suggestions and decisions, memory notes and briefings. Pure, so it is unit-tested.
export const KIND_LABEL = { briefing: 'Daily briefing', weekly_report: 'Weekly report', budget_alert: 'Budget', rsvp_followup: 'Guests', vendor_followup: 'Vendors', schedule_alert: 'Timeline' }
const SEVERITY_TONE = { urgent: 'red', attention: 'gold', info: 'green' }
const STATUS_TONE = { executed: 'green', approved: 'green', executing: 'gold', rejected: 'gray', expired: 'gray', failed: 'red' }
const clip = (s, n = 70) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
const time = (d) => { const t = new Date(d).getTime(); return Number.isFinite(t) ? t : 0 }

/** @returns {{ id: string, at: string, text: string, tag: string, tone: string }[]} newest first */
export function buildActivity({ convs = [], actions = [], memory = [], recs = [], agents = [], now = Date.now(), limit = 10 } = {}) {
  const who = (id) => agents.find((a) => a.id === id)?.name ?? 'An assistant'
  const items = []
  for (const c of convs) items.push({ id: `c-${c.id}`, at: c.updated_at, text: `Chat with ${who(c.agent_id)}${c.title ? `: ${clip(c.title)}` : ''}`, tag: 'chat', tone: 'gray' })
  for (const a of actions) {
    const waiting = a.status === 'pending' && time(a.expires_at) > now
    if (waiting) items.push({ id: `a-${a.id}`, at: a.created_at, text: `${who(a.agent_id)} suggested: ${clip(a.title)}`, tag: 'waiting', tone: 'gold' })
    else { const status = a.status === 'pending' ? 'expired' : a.status; items.push({ id: `a-${a.id}`, at: a.created_at, text: clip(a.title), tag: status, tone: STATUS_TONE[status] ?? 'gray' }) }
  }
  for (const m of memory) items.push({ id: `m-${m.id}`, at: m.created_at, text: `Saved to memory: ${clip(m.content)}`, tag: m.source === 'ai' ? 'AI suggestion' : 'you', tone: 'green' })
  for (const r of recs) items.push({ id: `r-${r.id}`, at: r.created_at, text: `${KIND_LABEL[r.kind] ?? 'Suggestion'}: ${clip(r.title)}`, tag: 'new', tone: SEVERITY_TONE[r.severity] ?? 'gray' })
  return items.filter((i) => time(i.at) > 0).sort((a, b) => time(b.at) - time(a.at)).slice(0, limit)
}
