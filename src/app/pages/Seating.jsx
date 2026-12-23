import { useMemo, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Btn, Confirm, ErrorBox, FormField, Loading, Modal, PageHeader, useToast } from '@/admin/ui'
import { FeatureGate, useWedding } from '../WeddingContext'
import { friendlyDbError } from '../lib'

const seats = (g) => Math.max(1, g.attending_count || 1)
const name = (g) => `${g.first_name} ${g.last_name}`.trim()

function Chip({ g, tables, onAssign, disabled }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: g.id, disabled })
  return (
    <li ref={setNodeRef} style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 50 } : undefined} className={`flex items-center justify-between gap-2 rounded-md border border-line bg-warm px-2 py-1.5 text-sm ${isDragging ? 'shadow-lg' : ''}`}>
      <span {...listeners} {...attributes} className="min-w-0 flex-1 cursor-grab truncate text-forest" aria-label={`Drag ${name(g)}`}>{name(g)}{seats(g) > 1 ? ` (+${seats(g) - 1})` : ''}</span>
      <select aria-label={`Assign ${name(g)} to a table`} disabled={disabled} value={g.table_id ?? ''} onChange={(e) => onAssign(g.id, e.target.value || null)} className="w-20 shrink-0 rounded border border-line bg-ivory text-xs print:hidden"><option value="">—</option>{tables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
    </li>
  )
}
function Zone({ id, title, subtitle, over, children }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return <section ref={setNodeRef} className={`rounded-xl border p-3 ${over ? 'border-clay bg-clay/5' : isOver ? 'border-gold bg-gold/10' : 'border-line bg-ivory'} print:break-inside-avoid`}><div className="mb-2 flex items-baseline justify-between"><h3 className="font-display text-lg font-semibold text-forest">{title}</h3><span className={`text-xs ${over ? 'font-semibold text-clay' : 'text-forest/60'}`}>{subtitle}</span></div><ul className="min-h-12 space-y-1.5">{children}</ul></section>
}

export default function Seating() {
  const { wedding: w, writable } = useWedding()
  const toast = useToast()
  const [tick, setTick] = useState(0)
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const { data, error, loading, reload } = useAsync(async () => {
    const [t, g] = await Promise.all([supabase.from('seating_tables').select('*').eq('wedding_id', w.id).order('sort').order('created_at'), supabase.from('guests').select('id,first_name,last_name,table_id,attending_count,rsvp_status').eq('wedding_id', w.id).neq('rsvp_status', 'declined').order('first_name')])
    return { tables: unwrap(t), guests: unwrap(g) }
  }, [w.id, tick])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor))
  const used = useMemo(() => (data?.guests ?? []).reduce((m, g) => (g.table_id ? ((m[g.table_id] = (m[g.table_id] ?? 0) + seats(g)), m) : m), {}), [data])
  const assign = async (guestId, tableId) => {
    const g = data.guests.find((x) => x.id === guestId); if (!g || g.table_id === tableId) return
    const t = data.tables.find((x) => x.id === tableId)
    if (t && (used[t.id] ?? 0) + seats(g) > t.capacity) return toast(`${t.name} only has ${t.capacity - (used[t.id] ?? 0)} free seat(s).`, 'error')
    const { error: e } = await supabase.from('guests').update({ table_id: tableId }).eq('id', guestId)
    if (e) toast(friendlyDbError(e), 'error'); setTick((x) => x + 1)
  }
  const saveTable = async (e) => {
    e.preventDefault()
    const cap = Number(form.capacity); if (!form.name.trim() || !(cap >= 1 && cap <= 50)) return toast('Enter a name and a capacity from 1 to 50.', 'error')
    const q = form.id ? supabase.from('seating_tables').update({ name: form.name.trim(), capacity: cap }).eq('id', form.id) : supabase.from('seating_tables').insert({ wedding_id: w.id, name: form.name.trim(), capacity: cap, sort: data.tables.length })
    const { error: er } = await q; if (er) toast(friendlyDbError(er), 'error'); else { setForm(null); setTick((x) => x + 1) }
  }
  const unassigned = (data?.guests ?? []).filter((g) => !g.table_id)
  return (
    <FeatureGate feature="seating" title="The seating planner">
      <PageHeader title="Seating Plan" subtitle="Drag guests onto tables (or use the dropdown). Capacity counts attending headcount."
        actions={<><Btn variant="ghost" onClick={() => window.print()}>Print seating chart</Btn>{writable && <Btn onClick={() => setForm({ name: `Table ${(data?.tables.length ?? 0) + 1}`, capacity: 8 })}>+ Add table</Btn>}</>} />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <DndContext sensors={sensors} onDragEnd={({ active, over }) => over && writable && assign(active.id, over.id === 'unassigned' ? null : over.id)}>
          <div className="grid gap-5 lg:grid-cols-[18rem_1fr]">
            <Zone id="unassigned" title="Unassigned" subtitle={`${unassigned.length} guests`}>{unassigned.map((g) => <Chip key={g.id} g={g} tables={data.tables} onAssign={assign} disabled={!writable} />)}{!unassigned.length && <li className="text-sm text-forest/60">Everyone has a seat. 🎉</li>}</Zone>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.tables.map((t) => (
                <div key={t.id}><Zone id={t.id} title={t.name} subtitle={`${used[t.id] ?? 0} / ${t.capacity} seats`} over={(used[t.id] ?? 0) > t.capacity}>{data.guests.filter((g) => g.table_id === t.id).map((g) => <Chip key={g.id} g={g} tables={data.tables} onAssign={assign} disabled={!writable} />)}</Zone>
                  {writable && <div className="mt-1 flex gap-2 text-xs print:hidden"><button type="button" className="underline" onClick={() => setForm({ id: t.id, name: t.name, capacity: t.capacity })}>Edit</button><button type="button" className="text-clay underline" onClick={() => setDel(t)}>Delete</button></div>}</div>))}
              {!data.tables.length && <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-forest/60 sm:col-span-2 xl:col-span-3">No tables yet. Add your first table to start seating guests.</p>}
            </div>
          </div>
        </DndContext>)}
      {form && <Modal title={form.id ? 'Edit table' : 'Add table'} onClose={() => setForm(null)}><form onSubmit={saveTable} className="space-y-4"><FormField f={{ name: 'tn', label: 'Table name', required: true }} value={form.name} onChange={(v) => setForm({ ...form, name: v })} /><FormField f={{ name: 'tc', label: 'Seats', type: 'number' }} value={form.capacity} onChange={(v) => setForm({ ...form, capacity: v })} /><div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setForm(null)}>Cancel</Btn><button className="rounded-md bg-forest px-3.5 py-2 text-sm font-semibold text-warm">Save</button></div></form></Modal>}
      {del && <Confirm danger title="Delete table?" message={`Guests at ${del.name} will become unassigned. No guests are deleted.`} confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={async () => { const { error: e } = await supabase.from('seating_tables').delete().eq('id', del.id); if (e) toast(friendlyDbError(e), 'error'); setDel(null); setTick((x) => x + 1) }} />}
    </FeatureGate>
  )
}
