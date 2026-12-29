// Tool registry. The model can only call tools from its agent's allow-list; each tool reads ONE wedding, whose id was
// verified on the server (ai_authorize) and is fixed in `ctx`. The model can never choose or change the wedding id,
// and nothing here runs arbitrary SQL. Write tools only create an approval request; they never change wedding data.
import { AGENT_TOOLS, type AgentId } from './agents.ts'
import { budgetAlerts, budgetSummary, compareQuotations, fence, guestSummary, idempotencyKey, overdueTasks, pendingGuests, safeText, scheduleIssues, taskStats, validateAction, vendorOverview } from './logic.ts'
import type { Tool } from './loop.ts'
import { relevantMemories, type Embedder } from './embeddings.ts'

// deno-lint-ignore no-explicit-any
type Db = any
export type ToolCtx = { db: Db; weddingId: string; userId: string; conversationId: string; agentId: AgentId; today: string; embedder?: Embedder | null }

const LIMIT = 60
const obj = (properties: Record<string, unknown> = {}, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })
async function rows(q: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const { data, error } = await q; if (error) throw new Error('database_error'); return (data ?? []) as Record<string, any>[]
}
const cap = <T,>(list: T[]) => ({ items: list.slice(0, LIMIT), total: list.length, truncated: list.length > LIMIT })

const REGISTRY: Record<string, { description: string; schema: Record<string, unknown>; run: (a: Record<string, unknown>, c: ToolCtx) => Promise<unknown> }> = {
  get_wedding_summary: {
    description: 'The wedding profile (couple, date, venue, style, estimated guests, total budget) with exact progress counts for tasks, guests and vendors.',
    schema: obj(),
    run: async (_a, c) => {
      const [[w], tasks, guests, vendors] = await Promise.all([
        rows(c.db.from('weddings').select('couple_name,partner_one,partner_two,wedding_date,venue,wedding_style,estimated_guests,total_budget').eq('id', c.weddingId).limit(1)),
        rows(c.db.from('tasks').select('status,due_date').eq('wedding_id', c.weddingId)),
        rows(c.db.from('guests').select('rsvp_status,attending_count,invitation_status,side,dietary').eq('wedding_id', c.weddingId)),
        rows(c.db.from('vendors').select('booking_status').eq('wedding_id', c.weddingId)),
      ])
      const days = w?.wedding_date ? Math.round((Date.parse(String(w.wedding_date) + 'T00:00:00Z') - Date.parse(c.today + 'T00:00:00Z')) / 86400000) : null
      const vs: Record<string, number> = {}; for (const v of vendors) vs[v.booking_status] = (vs[v.booking_status] || 0) + 1
      return { couple: safeText(w?.couple_name, 120), partner_one: safeText(w?.partner_one, 60), partner_two: safeText(w?.partner_two, 60), wedding_date: w?.wedding_date ?? null, days_until_wedding: days,
        venue: safeText(w?.venue, 160) || null, style: safeText(w?.wedding_style, 80) || null, estimated_guests: w?.estimated_guests ?? null, total_budget: Number(w?.total_budget ?? 0),
        tasks: taskStats(tasks, c.today), guests: guestSummary(guests), vendors_by_status: vs, vendor_count: vendors.length }
    },
  },
  get_tasks: {
    description: 'The wedding checklist: open tasks first with due dates, priorities and categories. Optional filter by status.',
    schema: obj({ status: { type: 'string', enum: ['todo', 'in_progress', 'done'] } }),
    run: async (a, c) => {
      let q = c.db.from('tasks').select('id,title,category,priority,status,due_date,notes').eq('wedding_id', c.weddingId).order('due_date', { ascending: true, nullsFirst: false }).limit(200)
      if (typeof a.status === 'string' && ['todo', 'in_progress', 'done'].includes(a.status)) q = q.eq('status', a.status)
      const list = (await rows(q)).sort((x, y) => Number(x.status === 'done') - Number(y.status === 'done'))
      return { stats: taskStats(await rows(c.db.from('tasks').select('status,due_date').eq('wedding_id', c.weddingId)), c.today), ...cap(list.map((t) => ({ id: t.id, title: safeText(t.title, 200), category: t.category, priority: t.priority, status: t.status, due_date: t.due_date, notes: t.notes ? fence('task_notes', t.notes, 300) : '' }))) }
    },
  },
  get_overdue_tasks: {
    description: 'Tasks that are not done and past their due date, most overdue first.',
    schema: obj(),
    run: async (_a, c) => cap(overdueTasks(await rows(c.db.from('tasks').select('id,title,category,priority,status,due_date').eq('wedding_id', c.weddingId)), c.today)),
  },
  get_wedding_budget: {
    description: 'Exact budget figures calculated by Nuptera: total budget, estimated, actual and paid totals, remaining budget, per-category breakdown and payments due in 30 days.',
    schema: obj(),
    run: async (_a, c) => {
      const [[w], items, pays] = await Promise.all([rows(c.db.from('weddings').select('total_budget').eq('id', c.weddingId).limit(1)),
        rows(c.db.from('budget_items').select('category,name,estimated_cost,actual_cost,paid_amount,payment_deadline').eq('wedding_id', c.weddingId)),
        rows(c.db.from('vendor_payments').select('vendor_id,amount,due_date,paid_on').eq('wedding_id', c.weddingId))])
      return budgetSummary(w ?? {}, items, pays, c.today)
    },
  },
  analyze_budget: {
    description: 'Budget alerts computed by Nuptera: overspending, categories above estimate, share of budget committed and upcoming payments.',
    schema: obj(),
    run: async (_a, c) => {
      const [[w], items, pays] = await Promise.all([rows(c.db.from('weddings').select('total_budget').eq('id', c.weddingId).limit(1)),
        rows(c.db.from('budget_items').select('category,name,estimated_cost,actual_cost,paid_amount,payment_deadline').eq('wedding_id', c.weddingId)),
        rows(c.db.from('vendor_payments').select('vendor_id,amount,due_date,paid_on').eq('wedding_id', c.weddingId))])
      const s = budgetSummary(w ?? {}, items, pays, c.today)
      return { alerts: budgetAlerts(s), remaining_budget: s.remaining_budget, percent_of_budget_committed: s.percent_of_budget_committed }
    },
  },
  get_expenses: {
    description: 'The individual budget line items (name, category, estimated, actual, paid, payment deadline).',
    schema: obj({ category: { type: 'string' } }),
    run: async (a, c) => {
      let q = c.db.from('budget_items').select('name,category,estimated_cost,actual_cost,paid_amount,payment_deadline').eq('wedding_id', c.weddingId).limit(300)
      if (typeof a.category === 'string' && a.category) q = q.eq('category', a.category.slice(0, 60))
      return cap((await rows(q)).map((i) => ({ name: safeText(i.name, 100), category: i.category, estimated: Number(i.estimated_cost), actual: Number(i.actual_cost), paid: Number(i.paid_amount), payment_deadline: i.payment_deadline })))
    },
  },
  get_guest_summary: {
    description: 'Exact RSVP and guest statistics calculated by Nuptera: records, invitations sent, attending, declined, pending, expected headcount, response rate, sides, dietary needs.',
    schema: obj(),
    run: async (_a, c) => guestSummary(await rows(c.db.from('guests').select('rsvp_status,attending_count,invitation_status,side,dietary').eq('wedding_id', c.weddingId))),
  },
  find_pending_guests: {
    description: 'Guests who have not replied yet (names, side, whether an invitation was sent, whether an email or phone is on file). Contact details themselves are never returned.',
    schema: obj(),
    run: async (_a, c) => cap(pendingGuests(await rows(c.db.from('guests').select('id,first_name,last_name,side,invitation_status,email,phone,rsvp_status').eq('wedding_id', c.weddingId)))),
  },
  get_vendors: {
    description: 'Vendors with category, booking status, quotation, amount paid, outstanding balance, deadline and what is missing. Amounts are calculated by Nuptera.',
    schema: obj(),
    run: async (_a, c) => {
      const [v, p] = await Promise.all([rows(c.db.from('vendors').select('id,name,category,booking_status,quotation,deadline,email,phone,contract_path').eq('wedding_id', c.weddingId)),
        rows(c.db.from('vendor_payments').select('vendor_id,amount,paid_on').eq('wedding_id', c.weddingId))])
      return cap(vendorOverview(v, p))
    },
  },
  compare_quotations: {
    description: 'Vendor quotations grouped by category with lowest, highest and spread. Only recorded totals; inclusions are not recorded.',
    schema: obj(),
    run: async (_a, c) => compareQuotations(await rows(c.db.from('vendors').select('name,category,quotation,booking_status').eq('wedding_id', c.weddingId))),
  },
  get_wedding_timeline: {
    description: 'The wedding-day schedule in time order (start time, title, location, who is responsible).',
    schema: obj(),
    run: async (_a, c) => scheduleIssues(await rows(c.db.from('timeline_events').select('start_time,title,location,responsible').eq('wedding_id', c.weddingId))).events,
  },
  detect_schedule_conflicts: {
    description: 'Checks the timeline for events that start at the same time or depend on the same person at the same time. Events have no duration, so other overlaps cannot be detected.',
    schema: obj(),
    run: async (_a, c) => { const r = scheduleIssues(await rows(c.db.from('timeline_events').select('start_time,title,location,responsible').eq('wedding_id', c.weddingId))); return { issues: r.issues, limitations: r.limitations, events_without_location: r.events_without_location } },
  },
  get_memories: {
    description: 'Preferences and decisions the couple saved in their wedding memory.',
    schema: obj(),
    run: async (_a, c) => cap((await rows(c.db.from('ai_memory').select('kind,content,created_at').eq('wedding_id', c.weddingId).order('created_at', { ascending: false }).limit(100))).map((m) => ({ kind: m.kind, note: fence('saved_memory', m.content, 400) }))),
  },
  search_memories: {
    description: 'Search the couple\'s saved wedding memory for notes related to a topic (for example "colours" or "dietary"). Returns the closest matches by meaning.',
    schema: obj({ query: { type: 'string', maxLength: 300, description: 'What to look for, in a few words.' } }, ['query']),
    run: async (a, c) => {
      const q = safeText(a.query, 300); if (!q) return { error: 'query_required' }
      const r = await relevantMemories(c.db, c.embedder, c.weddingId, q, { k: 8, recent: 0 })
      return { search: r.mode === 'semantic' ? 'by meaning' : 'newest notes only (semantic search unavailable)', ...cap(r.rows.map((m) => ({ kind: m.kind, note: fence('saved_memory', m.content, 300), match: m.similarity ?? null }))) }
    },
  },
  propose_create_task: {
    description: 'Propose adding a checklist task. This only creates a request that the couple must approve; the task does not exist until they do.',
    schema: obj({ title: { type: 'string' }, category: { type: 'string' }, due_date: { type: 'string', description: 'YYYY-MM-DD' }, priority: { type: 'string', enum: ['low', 'medium', 'high'] }, notes: { type: 'string' } }, ['title']),
    run: (a, c) => propose('create_task', a, c),
  },
  propose_save_memory: {
    description: 'Propose remembering a lasting preference or decision (theme, colours, budget priorities). Needs the couple\'s approval. Do not use for chit-chat.',
    schema: obj({ kind: { type: 'string', enum: ['preference', 'decision', 'fact', 'style'] }, content: { type: 'string' } }, ['content']),
    run: (a, c) => propose('save_memory', a, c),
  },
}

async function propose(type: string, args: Record<string, unknown>, c: ToolCtx) {
  const v = validateAction(type, args)
  if (!v.ok) return { error: 'invalid_proposal', detail: v.error }
  const { count } = await c.db.from('ai_action_requests').select('id', { count: 'exact', head: true }).eq('wedding_id', c.weddingId).eq('status', 'pending')
  if ((count ?? 0) >= 20) return { error: 'too_many_pending', detail: 'There are already 20 requests waiting for approval. Ask the couple to review them first.' }
  const key = idempotencyKey(c.conversationId, type, v.value)
  const { data, error } = await c.db.from('ai_action_requests').upsert({ wedding_id: c.weddingId, conversation_id: c.conversationId, agent_id: c.agentId, requested_by: c.userId, action_type: type, title: v.title, description: v.description, payload: v.value, idempotency_key: key },
    { onConflict: 'wedding_id,idempotency_key', ignoreDuplicates: true }).select('id,status').maybeSingle()
  if (error) throw new Error('database_error')
  if (data) await c.db.from('ai_execution_logs').insert({ action_request_id: data.id, wedding_id: c.weddingId, event: 'proposed', actor: c.userId, detail: { action_type: type, agent: c.agentId } })
  return { status: 'pending_approval', request_id: data?.id ?? null, note: data ? 'Waiting for the couple to approve it in the Approvals panel. It has NOT been done yet.' : 'An identical request already exists.' }
}

export const TOOL_NAMES = Object.keys(REGISTRY)
/** The tools one agent may use, bound to a verified context. Unknown names in the allow-list are ignored. */
export function toolsFor(agent: AgentId, ctx: ToolCtx): Tool[] {
  return (AGENT_TOOLS[agent] ?? []).filter((n) => REGISTRY[n]).map((n) => ({ def: { name: n, description: REGISTRY[n].description, input_schema: REGISTRY[n].schema }, run: (a) => REGISTRY[n].run(a, ctx) }))
}
