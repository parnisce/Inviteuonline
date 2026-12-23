import { useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import ResourcePage from '@/admin/ResourcePage'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn, Confirm, PageHeader, StatCard, useToast } from '@/admin/ui'
import { downloadCsv } from '@/admin/csv'
import { useWedding, } from '../WeddingContext'
import { parseCsv } from '../csvParse'
import { friendlyDbError } from '../lib'

const SIDES = [{ value: 'bride', label: "Bride's guest" }, { value: 'groom', label: "Groom's guest" }, { value: 'both', label: 'Both' }]
const MEALS = ['', 'Beef', 'Chicken', 'Fish', 'Pork', 'Vegetarian', 'Vegan', 'Kids meal']

export default function Guests() {
  const { wedding, writable } = useWedding()
  const toast = useToast()
  const fileRef = useRef(null)
  const [tab, setTab] = useState('guests')
  const [tick, setTick] = useState(0)
  const scope = { wedding_id: wedding.id }
  const { data } = useAsync(async () => {
    const [g, gr] = await Promise.all([supabase.from('guests').select('*').eq('wedding_id', wedding.id), supabase.from('guest_groups').select('*').eq('wedding_id', wedding.id).order('name')])
    return { guests: unwrap(g), groups: unwrap(gr) }
  }, [wedding.id, tick])
  const guests = data?.guests ?? [], groups = data?.groups ?? []
  const gname = Object.fromEntries(groups.map((g) => [g.id, g.name]))
  const refresh = () => setTick((t) => t + 1)
  const [confirmSend, setConfirmSend] = useState(false)
  const sendInvites = async () => {
    setConfirmSend(false)
    const { data, error } = await supabase.rpc('queue_invitations', { p_wedding: wedding.id, p_only_unsent: true })
    if (error) return toast(friendlyDbError(error), 'error')
    toast(data ? `${data} invitation email(s) queued — they send within a few minutes.` : 'No unsent guests with an email address.'); refresh()
  }
  const stat = (f) => guests.filter(f).length

  const fields = useMemo(() => [
    { name: 'first_name', label: 'First name', required: true }, { name: 'last_name', label: 'Last name' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Phone' },
    { name: 'side', label: 'Guest of', type: 'select', options: SIDES }, { name: 'group_id', label: 'Family / group', type: 'select', allowEmpty: true, options: groups.map((g) => ({ value: g.id, label: g.name })) },
    { name: 'plus_ones_allowed', label: 'Plus-ones allowed', type: 'number' }, { name: 'meal_preference', label: 'Meal preference', type: 'select', options: MEALS, allowEmpty: false },
    { name: 'dietary', label: 'Dietary restrictions' }, { name: 'invitation_status', label: 'Invitation', type: 'select', options: [{ value: 'not_sent', label: 'Not sent' }, { value: 'sent', label: 'Sent' }] },
    { name: 'rsvp_status', label: 'RSVP', type: 'select', options: ['pending', 'attending', 'declined'] }, { name: 'attending_count', label: 'Attending headcount', type: 'number' }], [groups])

  const importCsv = async (file) => {
    try {
      const rows = parseCsv(await file.text()).filter((r) => r.first_name || r.name)
      if (!rows.length) return toast('No guest rows found. Expected a header row with first_name.', 'error')
      if (rows.length > 1000) return toast('Import up to 1000 guests at a time.', 'error')
      const names = [...new Set(rows.map((r) => r.group || r.family).filter(Boolean))]
      const have = Object.fromEntries(groups.map((g) => [g.name.toLowerCase(), g.id]))
      const missing = names.filter((n) => !have[n.toLowerCase()])
      if (missing.length) for (const g of unwrap(await supabase.from('guest_groups').insert(missing.map((name) => ({ wedding_id: wedding.id, name }))).select())) have[g.name.toLowerCase()] = g.id
      const side = (s) => (/^b/i.test(s) ? 'bride' : /^g/i.test(s) ? 'groom' : 'both')
      const out = rows.map((r) => { const [fn, ...rest] = (r.first_name || r.name).split(/\s+/); return { wedding_id: wedding.id, first_name: r.first_name || fn, last_name: r.last_name || (r.first_name ? '' : rest.join(' ')), email: r.email || null, phone: r.phone || null, side: side(r.side), group_id: have[(r.group || r.family || '').toLowerCase()] ?? null, plus_ones_allowed: Math.min(10, Math.max(0, parseInt(r.plus_ones, 10) || 0)), meal_preference: r.meal || null, dietary: r.dietary || null } })
      unwrap(await supabase.from('guests').insert(out).select('id'))
      toast(`Imported ${out.length} guests.`); refresh()
    } catch (e) { toast(friendlyDbError(e), 'error') }
    if (fileRef.current) fileRef.current.value = ''
  }
  const exportCsv = () => downloadCsv('guests.csv', guests.map((g) => ({ first_name: g.first_name, last_name: g.last_name, email: g.email, phone: g.phone, side: g.side, group: gname[g.group_id] ?? '', plus_ones: g.plus_ones_allowed, meal: g.meal_preference, dietary: g.dietary, invitation: g.invitation_status, rsvp: g.rsvp_status, attending: g.attending_count, message: g.rsvp_message })))

  const toolbar = <>
    {writable && <><input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files[0] && importCsv(e.target.files[0])} aria-label="Import guests CSV" /><Btn variant="ghost" onClick={() => fileRef.current?.click()}>Import CSV</Btn></>}
    {writable && <Btn variant="ghost" onClick={() => setConfirmSend(true)}>Email invitations</Btn>}
    <Btn variant="ghost" onClick={() => (guests.length ? exportCsv() : toast('No guests to export yet.', 'error'))}>Export CSV</Btn></>

  return (
    <>
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Guest entries" value={guests.length} /><StatCard label="Attending (headcount)" value={guests.filter((g) => g.rsvp_status === 'attending').reduce((a, g) => a + g.attending_count, 0)} />
        <StatCard label="Declined" value={stat((g) => g.rsvp_status === 'declined')} /><StatCard label="Awaiting reply" value={stat((g) => g.rsvp_status === 'pending')} /><StatCard label="Invitations sent" value={stat((g) => g.invitation_status === 'sent')} />
      </div>
      <div role="tablist" className="mb-4 flex gap-2">{[['guests', 'Guests'], ['groups', 'Families & groups']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? 'bg-forest text-warm' : 'border border-line bg-warm text-forest'}`}>{l}</button>)}</div>
      {tab === 'groups' ? (
        <ResourcePage table="guest_groups" title="Families & Groups" order="name" ascending scope={scope} canWrite={writable} canDelete createLabel="Add group" onChange={refresh} defaults={{ side: 'both' }}
          columns={[{ header: 'Name', accessorKey: 'name', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Side', accessorKey: 'side', cell: ({ getValue }) => <span className="capitalize">{getValue()}</span> }, { header: 'Members', id: 'm', accessorFn: (r) => guests.filter((g) => g.group_id === r.id).length }]}
          fields={[{ name: 'name', label: 'Family / group name', required: true }, { name: 'side', label: 'Side', type: 'select', options: ['bride', 'groom', 'both'] }]} />
      ) : (
        <ResourcePage key={tick} table="guests" title="Guests & RSVP" subtitle="Add guests, send personal RSVP links, and track replies." order="created_at" scope={scope} canWrite={writable} canDelete createLabel="Add guest" toolbar={toolbar} onChange={refresh}
          defaults={{ side: 'both', plus_ones_allowed: 0, invitation_status: 'not_sent', rsvp_status: 'pending', attending_count: 0, meal_preference: '' }}
          rowActions={(row, reload, t) => (<>
            <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/w/${wedding.slug}/rsvp?g=${row.token}`).then(() => t('Personal RSVP link copied.'), () => t('Copy failed.', 'error'))}>Copy RSVP link</Btn>
            {row.invitation_status === 'not_sent' && <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={async () => { const { error } = await supabase.from('guests').update({ invitation_status: 'sent' }).eq('id', row.id); if (error) t(friendlyDbError(error), 'error'); else reload() }}>Mark sent</Btn>}</>)}
          columns={[{ header: 'Guest', id: 'n', accessorFn: (r) => `${r.first_name} ${r.last_name}`.trim(), cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Family', accessorKey: 'group_id', cell: ({ getValue }) => gname[getValue()] ?? '—' },
            { header: 'Of', accessorKey: 'side', cell: ({ getValue }) => <span className="capitalize">{getValue()}</span> }, { header: 'Contact', id: 'c', accessorFn: (r) => r.email || r.phone || '—' }, { header: '+1s', accessorKey: 'plus_ones_allowed' },
            { header: 'Meal', accessorKey: 'meal_preference', cell: ({ getValue }) => getValue() || '—' }, { header: 'Invitation', accessorKey: 'invitation_status', cell: ({ getValue }) => <Badge tone={getValue() === 'sent' ? 'green' : 'gray'}>{getValue().replace('_', ' ')}</Badge> },
            { header: 'RSVP', accessorKey: 'rsvp_status', cell: ({ row, getValue }) => <Badge tone={getValue() === 'attending' ? 'green' : getValue() === 'declined' ? 'red' : 'gold'}>{getValue()}{getValue() === 'attending' ? ` (${row.original.attending_count})` : ''}</Badge> }]}
          fields={fields} empty="No guests yet. Add one, or import a CSV (columns: first_name, last_name, email, phone, side, group, plus_ones, meal, dietary)." />
      )}
      {confirmSend && <Confirm title="Email invitations?" message="Every guest with an email address who hasn’t been invited yet will receive your invitation with their personal RSVP link. Your invitation must be published." confirmLabel="Send invitations" onClose={() => setConfirmSend(false)} onConfirm={sendInvites} />}
    </>
  )
}
