import { useMemo } from 'react'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import { Card, ErrorBox, Loading, PageHeader, StatCard } from '../ui'
import { bytes } from '../fmt'

export default function Storage() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [w, s, p] = await Promise.all([supabase.from('weddings').select('id,couple_name,owner_id,storage_bytes'), supabase.from('subscriptions').select('user_id,plan_id'), supabase.from('plans').select('id,storage_limit_mb')])
    const sub = Object.fromEntries(unwrap(s).map((x) => [x.user_id, x.plan_id])); const lim = Object.fromEntries(unwrap(p).map((x) => [x.id, x.storage_limit_mb]))
    return unwrap(w).map((x) => { const plan = sub[x.owner_id]; const limit = plan ? lim[plan] : null; return { ...x, plan, limit_bytes: limit == null ? null : limit * 1048576, pct: limit ? Math.round((100 * x.storage_bytes) / (limit * 1048576)) : null } })
  }, [])
  const columns = useMemo(() => [
    { header: 'Wedding', accessorKey: 'couple_name', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Plan', accessorKey: 'plan', cell: ({ getValue }) => <span className="capitalize">{getValue() ?? '—'}</span> },
    { header: 'Used', accessorKey: 'storage_bytes', cell: ({ getValue }) => bytes(getValue()) }, { header: 'Limit', accessorKey: 'limit_bytes', cell: ({ getValue }) => (getValue() == null ? 'Unlimited' : bytes(getValue())) },
    { header: 'Usage', accessorKey: 'pct', cell: ({ getValue }) => (getValue() == null ? '—' : <div className="flex items-center gap-2"><div className="h-2 w-24 rounded-full bg-line"><div className={`h-full rounded-full ${getValue() > 90 ? 'bg-clay' : 'bg-forest'}`} style={{ width: `${Math.min(getValue(), 100)}%` }} /></div><span className="text-xs">{getValue()}%</span></div>) },
  ], [])
  const total = (data ?? []).reduce((a, r) => a + Number(r.storage_bytes), 0)
  return (
    <>
      <PageHeader title="Storage Management" subtitle="Usage per wedding against the plan's storage limit. Upload tracking begins with the media features in Phase 4/5." />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <div className="space-y-5"><div className="grid gap-4 sm:grid-cols-3"><StatCard label="Total used" value={bytes(total)} /><StatCard label="Wedding workspaces" value={data.length} /><StatCard label="Over 90% of limit" value={data.filter((r) => r.pct > 90).length} /></div>
          <Card><DataTable data={data} columns={columns} searchPlaceholder="Search wedding…" empty="No wedding workspaces yet." /></Card></div>
      )}
    </>
  )
}
