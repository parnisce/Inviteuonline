import { useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import { Badge, Btn, ErrorBox, Loading, Modal, PageHeader } from '../ui'
import { dateTimeFmt } from '../fmt'
import { downloadCsv } from '../csv'

export default function ActivityLogs() {
  const [open, setOpen] = useState(null)
  const { data, error, loading, reload } = useAsync(async () => {
    const [l, p] = await Promise.all([supabase.from('admin_logs').select('*').order('created_at', { ascending: false }).limit(1000), supabase.from('profiles').select('id,email')])
    const em = Object.fromEntries(unwrap(p).map((x) => [x.id, x.email]))
    return unwrap(l).map((x) => ({ ...x, actor: em[x.actor_id] ?? x.actor_id }))
  }, [])
  const columns = useMemo(() => [
    { header: 'When', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }, { header: 'Admin', accessorKey: 'actor' },
    { header: 'Action', accessorKey: 'action', cell: ({ getValue }) => <Badge tone={getValue() === 'delete' ? 'red' : getValue() === 'insert' ? 'green' : 'gold'}>{getValue()}</Badge> },
    { header: 'Table', accessorKey: 'table_name' }, { header: 'Record', accessorKey: 'record_id', cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue() ?? '').slice(0, 12)}</span> },
    { id: 'd', header: '', enableSorting: false, cell: ({ row }) => <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => setOpen(row.original)}>Details</Btn> },
  ], [])
  return (
    <>
      <PageHeader title="Activity Logs" subtitle="Every admin change, recorded by the database. Read-only." />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : <DataTable data={data} columns={columns} searchPlaceholder="Search admin, table, action…" empty="No admin activity recorded yet." toolbar={<Btn variant="ghost" onClick={() => downloadCsv('activity-logs.csv', data)}>Export CSV</Btn>} />}
      {open && <Modal wide title={`${open.action} · ${open.table_name}`} onClose={() => setOpen(null)}><div className="grid gap-3 sm:grid-cols-2">{[['Before', open.old_data], ['After', open.new_data]].map(([t, v]) => <div key={t}><p className="mb-1 text-xs font-semibold uppercase text-forest/60">{t}</p><pre className="max-h-72 overflow-auto rounded-md bg-sage/40 p-3 text-xs">{v ? JSON.stringify(v, null, 2) : '—'}</pre></div>)}</div></Modal>}
    </>
  )
}
