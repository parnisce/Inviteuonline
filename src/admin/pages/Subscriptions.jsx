import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import ClientActions from '../ClientActions'
import { Badge, ErrorBox, Loading, PageHeader } from '../ui'
import { dateFmt } from '../fmt'

const TABS = ['all', 'active', 'trialing', 'past_due', 'expired', 'cancelled']

export default function Subscriptions() {
  const [tab, setTab] = useState('all')
  const { data, error, loading, reload } = useAsync(async () => {
    const [s, p] = await Promise.all([supabase.from('subscriptions').select('*').order('created_at', { ascending: false }), supabase.from('profiles').select('id,email,full_name,status')])
    const prof = Object.fromEntries(unwrap(p).map((x) => [x.id, x]))
    return unwrap(s).map((x) => ({ ...x, email: prof[x.user_id]?.email, full_name: prof[x.user_id]?.full_name, acct: prof[x.user_id]?.status }))
  }, [])
  const rows = useMemo(() => (data ?? []).filter((r) => tab === 'all' || r.status === tab), [data, tab])
  const columns = useMemo(() => [
    { header: 'Customer', accessorKey: 'email', cell: ({ row, getValue }) => <Link className="font-semibold hover:underline" to={`/admin/clients/${row.original.user_id}`}>{getValue()}</Link> },
    { header: 'Plan', accessorKey: 'plan_id', cell: ({ getValue }) => <span className="capitalize">{getValue()}</span> },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> }, { header: 'Billing', accessorKey: 'billing_period' },
    { header: 'Discount', accessorKey: 'discount_percent', cell: ({ getValue }) => `${getValue()}%` },
    { header: 'Trial ends', accessorKey: 'trial_ends_at', cell: ({ getValue }) => dateFmt(getValue()) }, { header: 'Started', accessorKey: 'created_at', cell: ({ getValue }) => dateFmt(getValue()) },
    { id: 'a', header: 'Actions', enableSorting: false, cell: ({ row }) => <ClientActions compact client={{ user_id: row.original.user_id, email: row.original.email, full_name: row.original.full_name, status: row.original.acct, plan_id: row.original.plan_id }} onDone={reload} /> },
  ], [reload])
  return (
    <>
      <PageHeader title="Subscriptions" subtitle="Plan changes, trial extensions, discounts and cancellations. Billing history is on each client's page." />
      <div role="tablist" className="mb-4 flex flex-wrap gap-2">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize ${tab === t ? 'bg-forest text-warm' : 'border border-line bg-warm text-forest'}`}>{t.replace('_', ' ')}{data ? ` (${t === 'all' ? data.length : data.filter((r) => r.status === t).length})` : ''}</button>)}</div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : <DataTable data={rows} columns={columns} searchPlaceholder="Search customer or plan…" empty="No subscriptions in this view." />}
    </>
  )
}
