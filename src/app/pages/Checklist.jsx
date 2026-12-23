import { useMemo, useState } from 'react'
import { addDays, endOfMonth, format, startOfMonth, startOfWeek } from 'date-fns'
import { supabase } from '@/lib/supabase'
import ResourcePage from '@/admin/ResourcePage'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn, Card, PageHeader } from '@/admin/ui'
import { dateFmt } from '@/admin/fmt'
import { useWedding } from '../WeddingContext'
import { friendlyDbError } from '../lib'

const CATS = ['Planning', 'Venue', 'Vendors', 'Attire', 'Invitations', 'Logistics', 'Legal', 'General']

function Calendar({ tasks }) {
  const [month, setMonth] = useState(startOfMonth(new Date()))
  const start = startOfWeek(month), days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const byDay = useMemo(() => tasks.reduce((m, t) => (t.due_date ? ((m[t.due_date] ??= []).push(t), m) : m), {}), [tasks])
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between"><Btn variant="ghost" onClick={() => setMonth(addDays(startOfMonth(month), -1))}>‹</Btn><h2 className="font-display text-xl font-semibold text-forest">{format(month, 'MMMM yyyy')}</h2><Btn variant="ghost" onClick={() => setMonth(addDays(endOfMonth(month), 1))}>›</Btn></div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-line bg-line text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="bg-sage/50 p-1.5 text-center font-semibold text-forest/70">{d}</div>)}
        {days.map((d) => { const k = format(d, 'yyyy-MM-dd'); const items = byDay[k] ?? []; return (
          <div key={k} className={`min-h-20 bg-warm p-1.5 ${d.getMonth() !== month.getMonth() ? 'opacity-40' : ''}`}><p className="text-forest/60">{d.getDate()}</p>
            {items.slice(0, 3).map((t) => <p key={t.id} className={`mt-0.5 truncate rounded px-1 ${t.status === 'done' ? 'bg-sage text-forest/60 line-through' : 'bg-gold/25 text-forest'}`} title={t.title}>{t.title}</p>)}
            {items.length > 3 && <p className="text-forest/60">+{items.length - 3} more</p>}</div>) })}
      </div>
    </Card>
  )
}

export default function Checklist() {
  const { wedding, writable } = useWedding()
  const [view, setView] = useState('list')
  const [tick, setTick] = useState(0)
  const { data: tasks } = useAsync(async () => unwrap(await supabase.from('tasks').select('*').eq('wedding_id', wedding.id)), [wedding.id, tick])
  const { data: members } = useAsync(async () => unwrap(await supabase.rpc('list_wedding_members', { p_wedding: wedding.id })), [wedding.id])
  const done = (tasks ?? []).filter((t) => t.status === 'done').length, total = tasks?.length ?? 0
  const who = Object.fromEntries((members ?? []).map((m) => [m.user_id, m.full_name || m.email]))
  const fields = useMemo(() => [
    { name: 'title', label: 'Task', required: true }, { name: 'category', label: 'Category', type: 'select', options: CATS },
    { name: 'due_date', label: 'Deadline', type: 'date' }, { name: 'priority', label: 'Priority', type: 'select', options: ['low', 'medium', 'high'] },
    { name: 'status', label: 'Status', type: 'select', options: [{ value: 'todo', label: 'To do' }, { value: 'in_progress', label: 'In progress' }, { value: 'done', label: 'Done' }] },
    { name: 'assigned_to', label: 'Assigned to', type: 'select', allowEmpty: true, options: (members ?? []).map((m) => ({ value: m.user_id, label: m.full_name || m.email })) },
    { name: 'notes', label: 'Notes', type: 'textarea', rows: 3 }], [members])
  return (
    <>
      <PageHeader title="Wedding Checklist" subtitle={`${done} of ${total} tasks done`} actions={<div className="flex rounded-full border border-line bg-warm p-1 text-sm font-semibold">{['list', 'calendar'].map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-full px-4 py-1 capitalize ${view === v ? 'bg-forest text-warm' : 'text-forest'}`}>{v}</button>)}</div>} />
      <div className="mb-5 h-2 rounded-full bg-line"><div className="h-full rounded-full bg-forest transition-all" style={{ width: `${total ? (100 * done) / total : 0}%` }} /></div>
      {view === 'calendar' ? <Calendar tasks={tasks ?? []} /> : (
        <ResourcePageInline wedding={wedding} writable={writable} fields={fields} who={who} onChange={() => setTick((t) => t + 1)} />
      )}
    </>
  )
}

// Finished tasks sink to the bottom; each group keeps its deadline order (Array.sort is stable).
const doneLast = (rows) => [...rows].sort((a, b) => (a.status === 'done') - (b.status === 'done'))

function ResourcePageInline({ wedding, writable, fields, who, onChange }) {
  return (
    <ResourcePage table="tasks" title="Tasks" order="due_date" ascending sortRows={doneLast} scope={{ wedding_id: wedding.id }} canWrite={writable} canDelete createLabel="Add task" onChange={onChange} defaults={{ category: 'General', priority: 'medium', status: 'todo' }}
      rowActions={(row, refresh, toast) => row.status !== 'done' && (
        <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={async () => { const { error } = await supabase.from('tasks').update({ status: 'done' }).eq('id', row.id); if (error) toast(friendlyDbError(error), 'error'); else refresh() }}>Mark done</Btn>)}
      columns={[{ header: 'Task', accessorKey: 'title', cell: ({ row, getValue }) => <span className={row.original.status === 'done' ? 'text-forest/50 line-through' : 'font-medium'}>{getValue()}</span> }, { header: 'Category', accessorKey: 'category' },
        { header: 'Deadline', accessorKey: 'due_date', cell: ({ getValue }) => dateFmt(getValue()) }, { header: 'Priority', accessorKey: 'priority', cell: ({ getValue }) => <Badge>{getValue()}</Badge> },
        { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge tone={getValue() === 'done' ? 'green' : getValue() === 'in_progress' ? 'gold' : 'gray'}>{getValue().replace('_', ' ')}</Badge> },
        { header: 'Assigned', accessorKey: 'assigned_to', cell: ({ getValue }) => who[getValue()] ?? '—' }]}
      fields={fields} empty="No tasks yet — add your first one." />
  )
}
