import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import { Badge, Btn, Card, ErrorBox, Loading, PageHeader, StatCard } from '../ui'
import { dateFmt, peso } from '../fmt'
import { downloadCsv } from '../csv'

export default function Payments() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [pay, prof] = await Promise.all([supabase.from('payments').select('*').order('created_at', { ascending: false }), supabase.from('profiles').select('id,email')])
    const em = Object.fromEntries(unwrap(prof).map((x) => [x.id, x.email]))
    return unwrap(pay).map((x) => ({ ...x, email: em[x.user_id] }))
  }, [])
  const columns = useMemo(() => [
    { header: 'Invoice', accessorKey: 'invoice_number', cell: ({ getValue }) => getValue() ?? '—' },
    { header: 'Customer', accessorKey: 'email', cell: ({ row, getValue }) => <Link className="hover:underline" to={`/admin/clients/${row.original.user_id}`}>{getValue()}</Link> },
    { header: 'Amount', accessorKey: 'amount', cell: ({ getValue, row }) => (row.original.currency === 'PHP' ? peso(getValue()) : `${getValue()} ${row.original.currency}`) },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> }, { header: 'Provider', accessorKey: 'provider' },
    { header: 'Reference', accessorKey: 'provider_ref' }, { header: 'Paid', accessorKey: 'paid_at', cell: ({ getValue }) => dateFmt(getValue()) },
  ], [])
  const paid = (data ?? []).filter((p) => p.status === 'paid')
  return (
    <>
      <PageHeader title="Payments & Invoices" subtitle="Payment records are written by verified payment webhooks (Phase 5); admins can review but not edit them." />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3"><StatCard label="Paid total" value={peso(paid.reduce((a, p) => a + Number(p.amount), 0))} /><StatCard label="Failed" value={data.filter((p) => p.status === 'failed').length} /><StatCard label="Refunded" value={data.filter((p) => p.status === 'refunded').length} /></div>
          <Card><DataTable data={data} columns={columns} searchPlaceholder="Search invoice, customer, reference…" empty="No payments yet." toolbar={<Btn variant="ghost" onClick={() => downloadCsv('payments.csv', data)}>Export CSV</Btn>} /></Card>
        </div>
      )}
    </>
  )
}
