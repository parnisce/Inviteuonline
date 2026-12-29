import { useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import { Badge, Btn, Card, Empty, ErrorBox, Loading, PageHeader } from '../ui'
import { AreaTrend, PlanPie, Spark, TrialChart } from '../Charts'
import AdminIcon from '../AdminIcons'
import { ago, peso } from '../fmt'
import { downloadCsv } from '../csv'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

/** Last month versus the one before, as a percentage; null when there is nothing to compare. */
function change(series) {
  const v = (series ?? []).map((r) => Number(r.value) || 0)
  if (v.length < 2 || v[v.length - 2] === 0) return null
  return Math.round(((v[v.length - 1] - v[v.length - 2]) / v[v.length - 2]) * 100)
}

function Delta({ pct }) {
  if (pct == null) return null
  const up = pct >= 0
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${up ? 'bg-sage text-forest' : 'bg-clay/15 text-clay'}`} title="This month compared with last month">{up ? '▲' : '▼'} {Math.abs(pct)}%</span>
}

function Kpi({ label, value, hint, pct, series, color }) {
  return (
    <div className="rounded-2xl border border-line bg-warm p-4 shadow-[0_1px_2px_rgba(16,47,38,0.04)]">
      <div className="flex items-start justify-between gap-2"><p className="text-sm font-medium text-forest/70">{label}</p><Delta pct={pct} /></div>
      <p className="mt-1.5 font-display text-3xl font-semibold text-forest">{value}</p>
      <p className="mt-0.5 min-h-[1rem] text-xs text-forest/55">{hint}</p>
      <div className="mt-2"><Spark data={series} color={color} /></div>
    </div>
  )
}

const ATTENTION = [
  ['new_inquiries', 'New inquiries', 'Messages from the Contact page waiting for a reply', '/admin/inquiries'],
  ['open_tickets', 'Open support tickets', 'Open or pending customer requests', '/admin/support'],
  ['past_due', 'Past-due subscriptions', 'Payment failed; they are in the grace period', '/admin/subscriptions'],
  ['trials_ending', 'Trials ending within 7 days', 'A good moment to reach out', '/admin/subscriptions'],
  ['unverified', 'Accounts with an unverified email', 'Registered over two days ago', '/admin/users'],
]

function Attention({ attention }) {
  const rows = attention ? ATTENTION.filter(([k]) => Number(attention[k]) > 0) : []
  return (
    <Card title="Needs your attention">
      {!attention ? <Loading /> : rows.length === 0 ? <Empty>All clear. Nothing needs your attention right now.</Empty> : (
        <ul className="divide-y divide-line">
          {rows.map(([k, label, hint, to]) => (
            <li key={k} className="first:pt-0 last:pb-0 py-3"><Link to={to} className="group flex items-center gap-3">
              <span className={`grid h-9 min-w-[2.25rem] place-items-center rounded-xl px-2 text-sm font-semibold ${k === 'past_due' ? 'bg-clay/15 text-clay' : 'bg-gold/20 text-golddeep'}`}>{attention[k]}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-forest">{label}</span><span className="block truncate text-xs text-forest/60">{hint}</span></span>
              <AdminIcon name="arrow" className="h-4 w-4 text-forest/35 transition group-hover:translate-x-0.5 group-hover:text-forest" />
            </Link></li>))}
        </ul>)}
    </Card>
  )
}

const RANGES = [['3M', 3], ['6M', 6], ['1Y', 12]]

export default function Overview() {
  const { attention } = useOutletContext() ?? {}
  const { data: d, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_overview')), [])
  const users = useAsync(async () => unwrap(await supabase.rpc('admin_users')), [])
  const inquiries = useAsync(async () => unwrap(await supabase.from('contact_inquiries').select('*').order('created_at', { ascending: false }).limit(5)), [])
  const [range, setRange] = useState(12)
  const [hello] = useState(greeting)
  const [today] = useState(() => new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))
  const revenue = useMemo(() => (d?.revenue ?? []).slice(-range), [d, range])
  const rangeTotal = revenue.reduce((a, r) => a + Number(r.value || 0), 0)
  const recent = (users.data ?? []).slice(0, 6)

  return (
    <>
      <PageHeader title={hello} subtitle={today}
        actions={<>
          <Btn variant="ghost" onClick={() => { reload(); users.reload(); inquiries.reload() }}>Refresh</Btn>
          <Btn variant="ghost" disabled={!users.data} onClick={() => downloadCsv('users.csv', (users.data ?? []).map((r) => ({ ...r, roles: r.roles.join(' ') })))}><span className="inline-flex items-center gap-1.5"><AdminIcon name="download" className="h-4 w-4" />Export users</span></Btn>
        </>} />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Total users" value={d.total_users} hint={`${d.new_registrations} joined in the last 30 days`} pct={change(d.registrations)} series={d.registrations} />
            <Kpi label="Active subscriptions" value={d.active_subs} hint={`${d.trials} on a free trial`} pct={change(d.subscription_growth)} series={d.subscription_growth} color="#8FAE88" />
            <Kpi label="Monthly revenue" value={peso(d.mrr)} hint={`Recurring (MRR) · ${peso(d.arr)} a year`} pct={change(d.revenue)} series={d.revenue} color="#C5A15B" />
            <Kpi label="Subscription conversion" value={d.conversion_rate == null ? '—' : `${d.conversion_rate}%`} hint={`${d.expired} expired, ${d.past_due ?? 0} past due`} series={d.trial_conversion?.map((r) => ({ value: r.converted }))} />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <Card title="Revenue" action={
              <div role="tablist" aria-label="Range" className="inline-flex rounded-xl border border-line bg-ivory p-0.5">
                {RANGES.map(([l, n]) => <button key={l} role="tab" type="button" aria-selected={range === n} onClick={() => setRange(n)} className={`rounded-lg px-3 py-1 text-xs font-semibold ${range === n ? 'bg-warm text-forest shadow-sm' : 'text-forest/55 hover:text-forest'}`}>{l}</button>)}
              </div>}>
              <p className="-mt-2 mb-3 text-sm text-forest/65"><span className="font-display text-2xl font-semibold text-forest">{peso(rangeTotal)}</span> paid in the last {range} months</p>
              <AreaTrend data={revenue} />
            </Card>
            <Attention attention={attention} />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
            <Card title="Recent sign-ups" action={<Link to="/admin/users" className="text-sm font-semibold text-forest underline-offset-4 hover:underline">View all</Link>}>
              {users.loading ? <Loading /> : users.error ? <ErrorBox error={users.error} onRetry={users.reload} /> : recent.length === 0 ? <Empty>No accounts yet.</Empty> : (
                <ul className="divide-y divide-line">{recent.map((u) => (
                  <li key={u.user_id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sage text-xs font-semibold text-forest">{(u.full_name || u.email || '?').slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-forest">{u.full_name || u.email}</span><span className="block truncate text-xs text-forest/60">{u.email}</span></span>
                    <span className="shrink-0 text-right"><span className="block text-xs text-forest/55">{ago(u.registered_at)}</span>{u.plan_id && <span className="text-xs capitalize text-forest/70">{u.plan_id}</span>}</span>
                  </li>))}</ul>)}
            </Card>
            <Card title="Latest inquiries" action={<Link to="/admin/inquiries" className="text-sm font-semibold text-forest underline-offset-4 hover:underline">View all</Link>}>
              {inquiries.loading ? <Loading /> : inquiries.error ? <ErrorBox error={inquiries.error} onRetry={inquiries.reload} /> : (inquiries.data ?? []).length === 0 ? <Empty>No inquiries yet. Messages from the Contact page appear here.</Empty> : (
                <ul className="divide-y divide-line">{inquiries.data.map((q) => (
                  <li key={q.id} className="py-2.5 first:pt-0 last:pb-0"><Link to="/admin/inquiries" className="flex items-start gap-3">
                    <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate text-sm font-semibold text-forest">{q.name}</span><span className="text-xs capitalize text-forest/50">{q.topic}</span></span><span className="line-clamp-1 text-xs text-forest/65">{q.message}</span></span>
                    <span className="shrink-0 text-right"><Badge>{q.status}</Badge><span className="mt-1 block text-xs text-forest/55">{ago(q.created_at)}</span></span>
                  </Link></li>))}</ul>)}
            </Card>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2"><PlanPie data={d.plan_distribution} /><TrialChart data={d.trial_conversion} /></div>
          <p className="text-center text-xs text-forest/55">More charts (subscription growth, cancellations, registrations) are under <Link to="/admin/analytics" className="font-semibold underline underline-offset-4">Reports &amp; analytics</Link>.</p>
        </div>
      )}
    </>
  )
}
