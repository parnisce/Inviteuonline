import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '@/admin/useAsync'
import DataTable from '@/admin/DataTable'
import { Badge, Btn, Card, Confirm, ErrorBox, FormField, Loading, PageHeader, useToast } from '@/admin/ui'
import { useWedding } from '../WeddingContext'
import { friendlyDbError } from '../lib'

const ROLES = [{ value: 'partner', label: 'Partner (full access)' }, { value: 'coordinator', label: 'Wedding coordinator (Premium)' }, { value: 'checkin_staff', label: 'Check-in staff (Premium)' }]

export default function Team() {
  const { wedding: w, isOwner, ent, writable } = useWedding()
  const toast = useToast()
  const [f, setF] = useState({ email: '', role: 'partner' })
  const [del, setDel] = useState(null)
  const { data, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('list_wedding_members', { p_wedding: w.id })), [w.id])
  const add = async (e) => {
    e.preventDefault()
    const { error: er } = await supabase.rpc('add_wedding_member', { p_wedding: w.id, p_email: f.email.trim(), p_role: f.role })
    if (er) return toast(friendlyDbError(er), 'error')
    toast('Team member added.'); setF({ email: '', role: 'partner' }); reload()
  }
  return (
    <div className="space-y-6">
      <PageHeader title="Team Members" subtitle={`Invite your partner, coordinator or check-in staff.${ent?.collaborator_limit != null ? ` Your plan allows ${ent.collaborator_limit} team members besides you.` : ''}`} />
      {isOwner && writable && <Card title="Add a team member"><form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_16rem_auto] sm:items-end">
        <FormField f={{ name: 'em', label: 'Their EverAfter account email', type: 'email', required: true, help: 'They need to register first.' }} value={f.email} onChange={(v) => setF({ ...f, email: v })} />
        <FormField f={{ name: 'rl', label: 'Role', type: 'select', options: ROLES }} value={f.role} onChange={(v) => setF({ ...f, role: v })} /><Btn type="submit">Add</Btn></form></Card>}
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : <DataTable data={data} pageSize={20} searchPlaceholder="Search members…" columns={[{ header: 'Name', accessorKey: 'full_name', cell: ({ getValue }) => <b>{getValue() || '—'}</b> }, { header: 'Email', accessorKey: 'email' }, { header: 'Role', accessorKey: 'role', cell: ({ getValue }) => <Badge tone={getValue() === 'owner' ? 'green' : 'gold'}>{getValue().replace('_', ' ')}</Badge> },
        { id: 'a', header: '', enableSorting: false, cell: ({ row }) => isOwner && row.original.role !== 'owner' && <Btn variant="ghost" className="!px-2.5 !py-1 text-xs !text-clay" onClick={() => setDel(row.original)}>Remove</Btn> }]} />}
      {del && <Confirm danger title="Remove team member?" message={`${del.email} will lose access to this wedding.`} confirmLabel="Remove" onClose={() => setDel(null)} onConfirm={async () => { const { error: e } = await supabase.rpc('remove_wedding_member', { p_wedding: w.id, p_user: del.user_id }); if (e) toast(friendlyDbError(e), 'error'); else toast('Removed.'); setDel(null); reload() }} />}
    </div>
  )
}
