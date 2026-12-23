import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import ClientActions from '../ClientActions'
import { Badge, Btn, ErrorBox, Loading, PageHeader } from '../ui'
import { ago, dateFmt } from '../fmt'
import { downloadCsv } from '../csv'

export default function Clients() {
  const { data, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_clients')), [])
  const columns = useMemo(() => [
    { header: 'Couple name', accessorFn: (r) => r.couple_name || r.full_name || '—', cell: ({ row, getValue }) => <Link className="font-semibold underline-offset-2 hover:underline" to={`/admin/clients/${row.original.user_id}`}>{getValue()}</Link> },
    { header: 'Owner email', accessorKey: 'email' },
    { header: 'Wedding date', accessorKey: 'wedding_date', cell: ({ getValue }) => dateFmt(getValue()) },
    { header: 'Plan', accessorKey: 'plan_id', cell: ({ getValue }) => <span className="capitalize">{getValue() ?? '—'}</span> },
    { header: 'Account', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> },
    { header: 'Subscription', accessorKey: 'sub_status', cell: ({ getValue }) => (getValue() ? <Badge>{getValue()}</Badge> : '—') },
    { header: 'Registered', accessorKey: 'registered_at', cell: ({ getValue }) => dateFmt(getValue()) },
    { header: 'Last activity', accessorKey: 'last_sign_in_at', cell: ({ getValue }) => ago(getValue()) },
    { id: 'actions', header: 'Actions', enableSorting: false, cell: ({ row }) => (
      <div className="space-y-1.5">
        <div className="flex gap-1.5">
          <Link to={`/admin/clients/${row.original.user_id}`} className="rounded-md border border-line px-2.5 py-1 text-xs font-semibold hover:border-forest">View account</Link>
          <Link to={`/admin/weddings?owner=${row.original.user_id}`} className="rounded-md border border-line px-2.5 py-1 text-xs font-semibold hover:border-forest">View wedding</Link>
          <Link to={`/admin/clients/${row.original.user_id}#payments`} className="rounded-md border border-line px-2.5 py-1 text-xs font-semibold hover:border-forest">View payments</Link>
        </div>
        <ClientActions compact client={row.original} onDone={reload} />
      </div>) },
  ], [reload])
  return (
    <>
      <PageHeader title="Clients / Couples" subtitle="Every couple account on the platform." />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <DataTable data={data} columns={columns} searchPlaceholder="Search name, email, plan…" empty="No couple accounts yet — they appear here when people register."
          toolbar={<Btn variant="ghost" onClick={() => downloadCsv('clients.csv', data)}>Export CSV</Btn>} />
      )}
    </>
  )
}
