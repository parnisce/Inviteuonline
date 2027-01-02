import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import { Badge, Btn, Card, Confirm, ErrorBox, Loading, PageHeader, StatCard, useToast } from '../ui'
import { BarSeries, LineSeries } from '../Charts'
import { ago, dateTimeFmt } from '../fmt'

const TABS = [['overview', 'Overview'], ['agents', 'Agents'], ['usage', 'Usage'], ['jobs', 'Jobs'], ['security', 'Security']]
const PERIODS = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']]
const num = (n) => Number(n ?? 0).toLocaleString('en-US')
const usd = (n) => `$${Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
const ms = (n) => (n ? (n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${n} ms`) : '—')
const inputCls = 'mt-1 w-full rounded-md border border-line bg-warm px-3 py-2 text-sm text-forest focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30'

export default function AiAdmin() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'overview'
  const [days, setDays] = useState(30)
  const go = (k) => setParams(k === 'overview' ? {} : { tab: k })
  return (
    <>
      <PageHeader title="AI Management" subtitle="Monitor and control the AI Copilot. Reports show counts, tokens, costs and error codes only; private conversations are never shown to administrators."
        actions={['overview', 'usage', 'security'].includes(tab) && (
          <label className="text-sm text-forest/70"><span className="sr-only">Period</span>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-md border border-line bg-warm px-3 py-2 text-sm text-forest">{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>)} />
      <div role="tablist" aria-label="AI management sections" className="mb-5 flex flex-wrap gap-1 border-b border-line">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go(k)}
            className={`-mb-px rounded-t-md border-b-2 px-4 py-2 text-sm font-semibold transition ${tab === k ? 'border-gold text-forest' : 'border-transparent text-forest/60 hover:text-forest'}`}>{l}</button>))}
      </div>
      {tab === 'overview' && <OverviewTab days={days} />}
      {tab === 'agents' && <AgentsTab />}
      {tab === 'usage' && <UsageTab days={days} />}
      {tab === 'jobs' && <JobsTab />}
      {tab === 'security' && <SecurityTab days={days} />}
    </>
  )
}

function OverviewTab({ days }) {
  const toast = useToast()
  const { data: d, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_ai_overview', { p_days: days })), [days])
  const [confirm, setConfirm] = useState(false)
  const toggle = async () => {
    const { error: e } = await supabase.from('platform_settings').update({ value: !d.enabled }).eq('key', 'ai_enabled')
    setConfirm(false)
    if (e) return toast('Could not change the AI switch.', 'error')
    toast(d.enabled ? 'AI Copilot switched off.' : 'AI Copilot switched on.'); reload()
  }
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const t = d.totals
  return (
    <div className="space-y-6">
      <Card title="Status" action={<Btn variant={d.enabled ? 'danger' : 'primary'} onClick={() => setConfirm(true)}>{d.enabled ? 'Switch off' : 'Switch on'}</Btn>}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-forest">
          <span>AI Copilot: <Badge tone={d.enabled ? 'green' : 'gray'}>{d.enabled ? 'on' : 'off'}</Badge></span>
          <span>Default model: <b>{d.default_model ?? '—'}</b></span>
          <span>Waiting for approval: <b>{num(d.pending_approvals)}</b></span>
          <span>Open suggestions: <b>{num(d.recommendations_open)}</b></span>
          <span>Jobs: <b>{num(d.jobs.queued)}</b> queued · <b>{num(d.jobs.running)}</b> running · <b>{num(d.jobs.failed)}</b> failed</span>
        </div>
        {!d.enabled && <p className="mt-3 text-sm text-forest/70">Before switching on, set the <code>OPENROUTER_API_KEY</code> secret (an OpenRouter key with a credit limit) and turn the AI on in Platform Settings.</p>}
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="AI requests" value={num(t.requests)} hint={`${num(t.ok)} answered`} />
        <StatCard label="Active users" value={num(t.active_users)} hint={`${num(t.active_weddings)} weddings`} />
        <StatCard label="Tokens used" value={num(Number(t.input_tokens) + Number(t.output_tokens))} hint={`${num(t.input_tokens)} in · ${num(t.output_tokens)} out`} />
        <StatCard label="Estimated cost" value={usd(t.est_cost_usd)} hint="Shows $0 until prices are set (see Deployment)" />
        <StatCard label="Average response" value={ms(t.avg_ms)} hint={`95th percentile ${ms(t.p95_ms)}`} />
        <StatCard label="Error rate" value={t.error_rate_percent == null ? '—' : `${t.error_rate_percent}%`} hint={`${num(t.errors)} errors`} />
        <StatCard label="Blocked requests" value={num(t.blocked)} hint="Plan, quota or permission" />
        <StatCard label="Rate limited" value={num(t.rate_limited)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <LineSeries title="Answered requests per day" data={d.daily} />
        <BarSeries title="Tokens per day" data={d.daily_tokens} color="#C5A15B" />
      </div>
      <Card title="Agent activity">
        <AgentTable rows={d.by_agent} />
      </Card>
      {confirm && <Confirm title={d.enabled ? 'Switch off the AI Copilot?' : 'Switch on the AI Copilot?'} danger={d.enabled} confirmLabel={d.enabled ? 'Switch off' : 'Switch on'}
        message={d.enabled ? 'Couples will no longer be able to chat with the assistants, and daily briefings stop. Nothing is deleted.' : 'Couples on Pro and Premium can start using the assistants. Each message uses your AI provider account and costs money, so check your spending limit first.'}
        onConfirm={toggle} onClose={() => setConfirm(false)} />}
    </div>
  )
}

function AgentTable({ rows }) {
  const columns = useMemo(() => [
    { header: 'Agent', accessorKey: 'name', cell: ({ row }) => <span><b>{row.original.name}</b> <span className="text-forest/60">· {row.original.title}</span></span> },
    { header: 'Status', accessorKey: 'enabled', cell: ({ getValue }) => <Badge tone={getValue() ? 'green' : 'gray'}>{getValue() ? 'on' : 'off'}</Badge> },
    { header: 'Requests', accessorKey: 'requests', cell: ({ getValue }) => num(getValue()) },
    { header: 'Errors', accessorKey: 'errors', cell: ({ getValue }) => num(getValue()) },
    { header: 'Tokens', accessorKey: 'tokens', cell: ({ getValue }) => num(getValue()) },
    { header: 'Est. cost', accessorKey: 'est_cost_usd', cell: ({ getValue }) => usd(getValue()) },
    { header: 'Avg response', accessorKey: 'avg_ms', cell: ({ getValue }) => ms(getValue()) },
    { header: 'Last used', accessorKey: 'last_used', cell: ({ getValue }) => (getValue() ? ago(getValue()) : '—') },
  ], [])
  return <DataTable data={rows} columns={columns} pageSize={10} empty="No agents." searchPlaceholder="Search agents…" />
}

function AgentsTab() {
  const { data, error, loading, reload } = useAsync(async () => unwrap(await supabase.from('ai_agents').select('id,name,title,description,instructions,model,enabled,monthly_cap_per_wedding,updated_at').order('sort')), [])
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  return (
    <div className="space-y-5">
      <p className="rounded-lg border border-line bg-warm px-4 py-3 text-sm text-forest/80">
        You can switch an assistant on or off, choose its model, cap how many messages one wedding can send it each month, and add extra instructions.
        Each assistant&rsquo;s role, safety rules and the tools it may use are fixed in the code and cannot be changed here. Every change is recorded in the Activity Logs.
      </p>
      {data.map((a) => <AgentCard key={a.id} agent={a} onSaved={reload} />)}
    </div>
  )
}

function AgentCard({ agent, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({ enabled: agent.enabled, model: agent.model ?? '', cap: agent.monthly_cap_per_wedding ?? '', instructions: agent.instructions ?? '' })
  const [busy, setBusy] = useState(false)
  const dirty = f.enabled !== agent.enabled || f.model !== (agent.model ?? '') || String(f.cap) !== String(agent.monthly_cap_per_wedding ?? '') || f.instructions !== (agent.instructions ?? '')
  const modelOk = f.model === '' || /^[A-Za-z0-9._:/-]{1,100}$/.test(f.model)
  const capOk = f.cap === '' || (Number.isInteger(Number(f.cap)) && Number(f.cap) >= 0 && Number(f.cap) <= 100000)
  const save = async () => {
    setBusy(true)
    const { error: e } = await supabase.from('ai_agents').update({ enabled: f.enabled, model: f.model.trim() || null, monthly_cap_per_wedding: f.cap === '' ? null : Number(f.cap), instructions: f.instructions, updated_at: new Date().toISOString() }).eq('id', agent.id)
    setBusy(false)
    if (e) return toast('Could not save. Check the model name and limits.', 'error')
    toast(`${agent.name} updated.`); onSaved()
  }
  return (
    <Card title={`${agent.name} · ${agent.title}`} action={<label className="flex items-center gap-2 text-sm text-forest"><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} className="h-4 w-4 accent-forest" />Enabled</label>}>
      <p className="mb-3 text-sm text-forest/70">{agent.description}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-forest">Model
          <input value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} placeholder="Platform default, e.g. anthropic/claude-sonnet-5.6" className={inputCls} aria-invalid={!modelOk} />
          <span className="mt-1 block text-xs font-normal text-forest/55">Leave empty to use the platform default. Letters, numbers and . _ : - only.</span></label>
        <label className="text-sm font-medium text-forest">Monthly messages per wedding
          <input type="number" min="0" max="100000" value={f.cap} onChange={(e) => setF({ ...f, cap: e.target.value })} placeholder="No extra limit" className={inputCls} aria-invalid={!capOk} />
          <span className="mt-1 block text-xs font-normal text-forest/55">On top of the plan&rsquo;s overall monthly allowance (set in Plans &amp; Pricing).</span></label>
      </div>
      <label className="mt-4 block text-sm font-medium text-forest">Extra instructions <span className="font-normal text-forest/55">({f.instructions.length}/4000)</span>
        <textarea rows={3} maxLength={4000} value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} placeholder="Optional. Added after the built-in safety rules; they cannot remove them." className={inputCls} /></label>
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-xs text-forest/55">Last changed {agent.updated_at ? ago(agent.updated_at) : '—'}</span>
        <Btn disabled={!dirty || busy || !modelOk || !capOk} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</Btn>
      </div>
    </Card>
  )
}

function UsageTab({ days }) {
  const [group, setGroup] = useState('wedding')
  const { data, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_ai_usage', { p_days: days, p_group: group })), [days, group])
  const columns = useMemo(() => [
    { header: group === 'wedding' ? 'Wedding' : group === 'agent' ? 'Agent' : 'Model', accessorKey: 'label' },
    ...(group === 'wedding' ? [{ header: 'Plan', accessorKey: 'plan_id', cell: ({ getValue }) => (getValue() ? <Badge>{getValue()}</Badge> : '—') },
      { header: 'This month', accessorKey: 'month_used', cell: ({ row }) => { const r = row.original; const full = r.month_limit > 0 && r.month_used >= r.month_limit; return <span className={full ? 'font-semibold text-clay' : ''}>{r.month_used} / {r.month_limit}</span> } }] : []),
    { header: 'Requests', accessorKey: 'requests', cell: ({ getValue }) => num(getValue()) },
    { header: 'Errors', accessorKey: 'errors', cell: ({ getValue }) => num(getValue()) },
    { header: 'Tokens', accessorKey: 'tokens', cell: ({ getValue }) => num(getValue()) },
    { header: 'Est. cost', accessorKey: 'est_cost_usd', cell: ({ getValue }) => usd(getValue()) },
    ...(group !== 'wedding' ? [{ header: 'Avg response', accessorKey: 'avg_ms', cell: ({ getValue }) => ms(getValue()) }] : []),
    { header: 'Last used', accessorKey: 'last_used', cell: ({ getValue }) => (getValue() ? ago(getValue()) : '—') },
  ], [group])
  return (
    <Card title="Usage">
      <div role="tablist" aria-label="Group usage by" className="mb-4 flex gap-1">
        {[['wedding', 'By wedding'], ['agent', 'By agent'], ['model', 'By model']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={group === k} onClick={() => setGroup(k)} className={`rounded-full border px-3 py-1 text-sm ${group === k ? 'border-forest bg-forest text-warm' : 'border-line bg-warm text-forest hover:border-forest'}`}>{l}</button>))}
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : <DataTable data={data} columns={columns} empty="No AI usage in this period yet." searchPlaceholder="Search…" />}
      <p className="mt-3 text-xs text-forest/55">&ldquo;This month&rdquo; compares messages answered this calendar month with the plan&rsquo;s allowance. Costs are estimates and show $0 until your provider&rsquo;s prices are set in the function settings.</p>
    </Card>
  )
}

function JobsTab() {
  const toast = useToast()
  const [status, setStatus] = useState('')
  const [retry, setRetry] = useState(null)
  const { data, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_ai_jobs', { p_status: status || null })), [status])
  const doRetry = async () => {
    const { error: e } = await supabase.rpc('admin_ai_retry_job', { p_id: retry.id })
    setRetry(null)
    if (e) return toast('Could not retry that job.', 'error')
    toast('Job queued again. It runs at the next scheduled check.'); reload()
  }
  const columns = useMemo(() => [
    { header: 'Wedding', accessorKey: 'couple_name' },
    { header: 'Job', accessorKey: 'kind', cell: ({ getValue }) => (getValue() === 'weekly_report' ? 'Weekly report' : 'Daily briefing') },
    { header: 'Period', accessorKey: 'period_key' },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge tone={{ succeeded: 'green', failed: 'red', running: 'gold', queued: 'gray' }[getValue()]}>{getValue()}</Badge> },
    { header: 'Attempts', accessorKey: 'attempts', cell: ({ row }) => `${row.original.attempts} / ${row.original.max_attempts}` },
    { header: 'Created', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) },
    { header: 'Last error', accessorKey: 'last_error', cell: ({ getValue }) => <span className="block max-w-[22rem] truncate text-forest/70" title={getValue() ?? ''}>{getValue() ?? '—'}</span> },
    { header: '', id: 'act', enableSorting: false, cell: ({ row }) => (row.original.status === 'failed' ? <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => setRetry(row.original)}>Retry</Btn> : null) },
  ], [])
  return (
    <Card title="Automation jobs">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="text-sm text-forest/70">Show <select value={status} onChange={(e) => setStatus(e.target.value)} className="ml-1 rounded-md border border-line bg-warm px-3 py-1.5 text-sm text-forest">
          <option value="">All</option><option value="queued">Queued</option><option value="running">Running</option><option value="succeeded">Completed</option><option value="failed">Failed</option></select></label>
        <Btn variant="ghost" onClick={reload}>Refresh</Btn>
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : <DataTable data={data} columns={columns} empty="No jobs yet. They appear once the AI Copilot is switched on." searchPlaceholder="Search jobs…" />}
      {retry && <Confirm title="Retry this job?" confirmLabel="Retry" message={`Run the ${retry.kind === 'weekly_report' ? 'weekly report' : 'daily briefing'} for ${retry.couple_name} (${retry.period_key}) again. This uses no AI credits and sends nothing outside Nuptera.`} onConfirm={doRetry} onClose={() => setRetry(null)} />}
    </Card>
  )
}

function SecurityTab({ days }) {
  const { data: d, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_ai_security', { p_days: days })), [days])
  const fail = useMemo(() => [
    { header: 'When', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }, { header: 'Result', accessorKey: 'status', cell: ({ getValue }) => <Badge tone={getValue() === 'error' ? 'red' : 'gold'}>{getValue()}</Badge> },
    { header: 'Reason', accessorKey: 'error', cell: ({ getValue }) => getValue() || '—' }, { header: 'Agent', accessorKey: 'agent_id', cell: ({ getValue }) => getValue() ?? '—' }, { header: 'Wedding', accessorKey: 'couple_name' },
  ], [])
  const appr = useMemo(() => [
    { header: 'When', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }, { header: 'Action', accessorKey: 'action_type', cell: ({ getValue }) => String(getValue()).replace('_', ' ') },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge tone={{ executed: 'green', failed: 'red', rejected: 'gray', expired: 'gray', pending: 'gold' }[getValue()]}>{getValue()}</Badge> },
    { header: 'Agent', accessorKey: 'agent_id', cell: ({ getValue }) => getValue() ?? '—' }, { header: 'Wedding', accessorKey: 'couple_name' },
  ], [])
  const ev = useMemo(() => [
    { header: 'When', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }, { header: 'Event', accessorKey: 'event', cell: ({ getValue }) => <Badge tone={{ failed: 'red', blocked: 'red', rejected: 'gray', expired: 'gray' }[getValue()]}>{getValue()}</Badge> },
    { header: 'Detail', accessorKey: 'detail', cell: ({ getValue }) => getValue() || '—' }, { header: 'Wedding', accessorKey: 'couple_name' },
  ], [])
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const st = d.approvals_by_status
  return (
    <div className="space-y-6">
      <p className="rounded-lg border border-line bg-warm px-4 py-3 text-sm text-forest/80">Opening this page is recorded in the Activity Logs. It shows codes, counts and times only. Message text, memory and task details are never shown.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Approved and done" value={num(st.executed)} /><StatCard label="Rejected" value={num(st.rejected)} />
        <StatCard label="Expired" value={num(st.expired)} /><StatCard label="Failed" value={num(st.failed)} hint="Approved but could not be applied" />
      </div>
      <Card title="Why requests were blocked">
        {!d.block_reasons.length ? <p className="text-sm text-forest/60">Nothing was blocked in this period.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2">{d.block_reasons.map((b) => <li key={b.reason} className="flex items-center justify-between rounded-md bg-ivory px-3 py-2 text-sm text-forest"><span>{String(b.reason).replaceAll('_', ' ')}</span><b>{num(b.count)}</b></li>)}</ul>)}
      </Card>
      <Card title="Failed and blocked requests"><DataTable data={d.failed_requests} columns={fail} pageSize={8} empty="None in this period." searchPlaceholder="Search…" /></Card>
      <Card title="Approval records"><DataTable data={d.approvals} columns={appr} pageSize={8} empty="No approval requests in this period." searchPlaceholder="Search…" /></Card>
      <Card title="Problems when applying approved changes"><DataTable data={d.events} columns={ev} pageSize={8} empty="None in this period." searchPlaceholder="Search…" /></Card>
    </div>
  )
}
