import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import DataTable from '../DataTable'
import { Badge, Btn, ErrorBox, Loading, PageHeader, StatCard } from '../ui'
import { ago, dateFmt } from '../fmt'
import { downloadCsv } from '../csv'

const ROLE_LABEL = { super_admin: 'Super admin', couple_owner: 'Couple', couple_member: 'Partner', coordinator: 'Coordinator', checkin_staff: 'Check-in staff' }

/** Every account on the platform, whatever its role. (Clients / Couples shows couple owners only.) */
export default function Users() {
  const { data, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_users')), [])
  const [role, setRole] = useState('all')
  const [params] = useSearchParams()
  const rows = useMemo(() => (data ?? []).filter((r) => role === 'all' || r.roles.includes(role)), [data, role])
  const count = (r) => (data ?? []).filter((x) => x.roles.includes(r)).length
  const columns = useMemo(() => [
    { header: 'Name', accessorFn: (r) => r.full_name || '—', cell: ({ row, getValue }) => (row.original.roles.includes('couple_owner')
        ? <Link className="font-semibold underline-offset-2 hover:underline" to={`/admin/clients/${row.original.user_id}`}>{getValue()}</Link> : <b>{getValue()}</b>) },
    { header: 'Email', accessorKey: 'email' },
    { header: 'Roles', accessorFn: (r) => r.roles.join(', '), cell: ({ row }) => <div className="flex flex-wrap gap-1">{row.original.roles.length ? row.original.roles.map((x) => <Badge key={x} tone={x === 'super_admin' ? 'gold' : 'gray'}>{ROLE_LABEL[x] ?? x}</Badge>) : '—'}</div> },
    { header: 'Account', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> },
    { header: 'Plan', accessorFn: (r) => r.plan_id ?? '—', cell: ({ row }) => (row.original.plan_id ? <span className="capitalize">{row.original.plan_id} <span className="text-forest/50">· {row.original.sub_status}</span></span> : '—') },
    { header: 'Weddings', accessorKey: 'weddings' },
    { header: 'Email verified', accessorKey: 'email_confirmed', cell: ({ getValue }) => <Badge tone={getValue() ? 'green' : 'gold'}>{getValue() ? 'Yes' : 'Not yet'}</Badge> },
    { header: 'Registered', accessorKey: 'registered_at', cell: ({ getValue }) => dateFmt(getValue()) },
    { header: 'Last sign-in', accessorKey: 'last_sign_in_at', cell: ({ getValue }) => ago(getValue()) },
  ], [])
  return (
    <>
      <PageHeader title="All Users" subtitle="Every account on the platform: couples, partners, coordinators, staff and administrators." />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="All accounts" value={data.length} />
            <StatCard label="Couples" value={count('couple_owner')} />
            <StatCard label="Administrators" value={count('super_admin')} />
            <StatCard label="Email not verified" value={data.filter((r) => !r.email_confirmed).length} />
          </div>
          <DataTable data={rows} columns={columns} initialSearch={params.get('q') ?? ''} searchPlaceholder="Search name, email, plan…" empty="No accounts match."
            toolbar={<div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="role-filter">Filter by role</label>
              <select id="role-filter" value={role} onChange={(e) => setRole(e.target.value)} className="rounded-md border border-line bg-warm px-3 py-2 text-sm text-forest">
                <option value="all">All roles</option>{Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <Btn variant="ghost" onClick={() => downloadCsv('users.csv', rows.map((r) => ({ ...r, roles: r.roles.join(' ') })))}>Export CSV</Btn>
            </div>} />
        </>
      )}
    </>
  )
}
