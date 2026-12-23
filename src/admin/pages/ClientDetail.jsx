import { Link, useParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import ClientActions from '../ClientActions'
import { Badge, Card, ErrorBox, Loading, PageHeader } from '../ui'
import { dateFmt, dateTimeFmt, peso } from '../fmt'

export default function ClientDetail() {
  const { id } = useParams()
  const { data, error, loading, reload } = useAsync(async () => {
    const all = unwrap(await supabase.rpc('admin_clients'))
    const client = all.find((c) => c.user_id === id)
    if (!client) throw new Error('Client not found.')
    const [weddings, payments, events, logs, sub] = await Promise.all([
      supabase.from('weddings').select('*').eq('owner_id', id),
      supabase.from('payments').select('*').eq('user_id', id).order('created_at', { ascending: false }),
      supabase.from('subscription_events').select('*').eq('user_id', id).order('created_at', { ascending: false }),
      supabase.from('admin_logs').select('*').eq('record_id', id).order('created_at', { ascending: false }).limit(20),
      supabase.from('subscriptions').select('*').eq('user_id', id).maybeSingle(),
    ])
    return { client, weddings: unwrap(weddings), payments: unwrap(payments), events: unwrap(events), logs: unwrap(logs), sub: unwrap(sub) }
  }, [id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const { client: c, weddings, payments, events, logs, sub } = data
  const kv = (k, v) => <div><dt className="text-xs text-forest/60">{k}</dt><dd className="font-medium text-forest">{v ?? '—'}</dd></div>
  return (
    <>
      <Link to="/admin/clients" className="text-sm text-forest/70 hover:text-forest">← All clients</Link>
      <PageHeader title={c.couple_name || c.full_name || c.email} subtitle={c.email} actions={<Badge>{c.status}</Badge>} />
      <div className="space-y-5">
        <Card title="Account actions"><ClientActions client={c} onDone={reload} /></Card>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Account"><dl className="grid grid-cols-2 gap-4">{kv('Name', c.full_name)}{kv('Registered', dateFmt(c.registered_at))}{kv('Last sign-in', dateTimeFmt(c.last_sign_in_at))}{kv('User ID', <span className="break-all font-mono text-xs">{c.user_id}</span>)}</dl></Card>
          <Card title="Subscription">{sub ? <dl className="grid grid-cols-2 gap-4">{kv('Plan', <span className="capitalize">{sub.plan_id}</span>)}{kv('Status', <Badge>{sub.status}</Badge>)}{kv('Billing', sub.billing_period)}{kv('Discount', `${sub.discount_percent}%`)}{kv('Trial ends', dateFmt(sub.trial_ends_at))}{kv('Period ends', dateFmt(sub.current_period_end))}</dl> : <p className="text-sm text-forest/60">No subscription yet.</p>}</Card>
        </div>
        <Card title="Wedding workspaces"><DataTable data={weddings} pageSize={5} empty="No wedding workspace created yet." searchPlaceholder="Search…" columns={[
          { header: 'Couple', accessorKey: 'couple_name' }, { header: 'Date', accessorKey: 'wedding_date', cell: ({ getValue }) => dateFmt(getValue()) }, { header: 'Venue', accessorKey: 'venue' },
          { header: 'Guests', accessorKey: 'guest_count' }, { header: 'Published', accessorKey: 'is_published', cell: ({ getValue }) => (getValue() ? 'Yes' : 'No') }]} /></Card>
        <Card title="Payments"><div id="payments" /><DataTable data={payments} pageSize={5} empty="No payments recorded." searchPlaceholder="Search…" columns={[
          { header: 'Invoice', accessorKey: 'invoice_number' }, { header: 'Amount', accessorKey: 'amount', cell: ({ getValue }) => peso(getValue()) }, { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> },
          { header: 'Provider', accessorKey: 'provider' }, { header: 'Paid', accessorKey: 'paid_at', cell: ({ getValue }) => dateFmt(getValue()) }]} /></Card>
        <Card title="Subscription history"><DataTable data={events} pageSize={5} empty="No history." searchPlaceholder="Search…" columns={[
          { header: 'When', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }, { header: 'Event', accessorKey: 'event' },
          { header: 'Plan', id: 'plan', accessorFn: (r) => (r.from_plan && r.from_plan !== r.to_plan ? `${r.from_plan} → ${r.to_plan}` : r.to_plan) },
          { header: 'Status', id: 'st', accessorFn: (r) => (r.from_status && r.from_status !== r.to_status ? `${r.from_status} → ${r.to_status}` : r.to_status) }]} /></Card>
        <Card title="Recent admin actions on this account"><DataTable data={logs} pageSize={5} empty="No admin actions yet." searchPlaceholder="Search…" columns={[
          { header: 'When', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }, { header: 'Action', accessorKey: 'action' }, { header: 'Table', accessorKey: 'table_name' }]} /></Card>
      </div>
    </>
  )
}
