import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import { Badge, Btn, Confirm, ErrorBox, Loading, PageHeader, useToast } from '../ui'
import { ago, bytes, dateFmt } from '../fmt'

export default function Weddings() {
  const [params] = useSearchParams()
  const owner = params.get('owner')
  const toast = useToast()
  const navigate = useNavigate()
  const [target, setTarget] = useState(null)
  const { data, error, loading, reload } = useAsync(async () => {
    const [w, p, s] = await Promise.all([supabase.from('weddings').select('*').order('created_at', { ascending: false }), supabase.from('profiles').select('id,email'), supabase.from('subscriptions').select('user_id,plan_id,status')])
    const emails = Object.fromEntries(unwrap(p).map((x) => [x.id, x.email])); const subs = Object.fromEntries(unwrap(s).map((x) => [x.user_id, x]))
    return unwrap(w).filter((x) => !owner || x.owner_id === owner).map((x) => ({ ...x, owner_email: emails[x.owner_id], plan: subs[x.owner_id]?.plan_id ?? null, sub_status: subs[x.owner_id]?.status ?? null }))
  }, [owner])
  const columns = useMemo(() => [
    { header: 'Couple', accessorKey: 'couple_name', cell: ({ row, getValue }) => <Link className="font-semibold underline-offset-2 hover:underline" to={`/admin/weddings/${row.original.id}`}>{getValue()}</Link> },
    { header: 'Owner', accessorKey: 'owner_email' }, { header: 'Date', accessorKey: 'wedding_date', cell: ({ getValue }) => dateFmt(getValue()) }, { header: 'Venue', accessorKey: 'venue' },
    { header: 'Website', accessorKey: 'is_published', cell: ({ row }) => (row.original.is_published ? <a className="underline" target="_blank" rel="noopener noreferrer" href={`/w/${row.original.slug}`}>/w/{row.original.slug}</a> : <span className="text-forest/50">Unpublished</span>) },
    { header: 'Guests', accessorKey: 'guest_count' }, { header: 'Plan', accessorKey: 'plan', cell: ({ getValue }) => <span className="capitalize">{getValue() ?? '—'}</span> },
    { header: 'Storage', accessorKey: 'storage_bytes', cell: ({ getValue }) => bytes(getValue()) }, { header: 'Last activity', accessorKey: 'last_activity_at', cell: ({ getValue }) => ago(getValue()) },
    { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> },
    { id: 'a', header: '', enableSorting: false, cell: ({ row }) => <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => setTarget(row.original)}>{row.original.status === 'suspended' ? 'Reactivate' : 'Suspend'}</Btn> },
  ], [])
  return (
    <>
      <PageHeader title="Weddings" subtitle={owner ? 'Filtered to one owner.' : 'Monitor every wedding workspace.'} />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : <DataTable data={data} columns={columns} onRowClick={(r) => navigate(`/admin/weddings/${r.id}`)} searchPlaceholder="Search couple, owner, venue…" empty="No wedding workspaces yet — they are created during couple onboarding (Phase 4)." />}
      {target && <Confirm danger={target.status !== 'suspended'} title={`${target.status === 'suspended' ? 'Reactivate' : 'Suspend'} wedding?`} message={`${target.couple_name} — data is never deleted.`} onClose={() => setTarget(null)} onConfirm={async () => {
        try { unwrap(await supabase.from('weddings').update({ status: target.status === 'suspended' ? 'active' : 'suspended' }).eq('id', target.id).select()); toast('Updated.') } catch (e) { toast(e.message, 'error') }
        setTarget(null); reload() }} />}
    </>
  )
}
