import { useCallback, useMemo, useState } from 'react'
import { addDays, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { supabase } from '@/lib/supabase'
import ResourcePage from '@/admin/ResourcePage'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn, Card, PageHeader, useToast } from '@/admin/ui'
import { dateFmt } from '@/admin/fmt'
import { useWedding } from '../WeddingContext'
import { friendlyDbError } from '../lib'

const CATS = ['Planning', 'Guests', 'Venue', 'Ceremony', 'Reception', 'Vendors', 'Attire', 'Beauty', 'Invitations', 'Logistics', 'Legal', 'Honeymoon', 'Wedding day', 'After the wedding', 'General']

const FILTERS = [['all', 'All'], ['todo', 'To do'], ['in_progress', 'In progress'], ['overdue', 'Overdue'], ['done', 'Done']]
// `today` is a yyyy-MM-dd string taken once per visit, so the page renders the same way every time until it is reloaded.
const isOverdue = (t, today) => t.status !== 'done' && !!t.due_date && t.due_date < today
const matches = (t, f, today) => (f === 'all' ? true : f === 'overdue' ? isOverdue(t, today) : t.status === f)

/** "in 3 days", "2 weeks ago", "in 5 months": how far a deadline is from today. */
function when(d, today) {
  const n = differenceInCalendarDays(parseISO(d), parseISO(today)), a = Math.abs(n)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  const span = a < 14 ? `${a} days` : a < 60 ? `${Math.round(a / 7)} weeks` : `${Math.round(a / 30)} months`
  return n > 0 ? `in ${span}` : `${span} ago`
}

function Calendar({ tasks }) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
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
  const toast = useToast()
  const [view, setView] = useState('list')
  const [tick, setTick] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)   // remounts the table after the recommended tasks are added
  const [filter, setFilter] = useState('all')
  const [cat, setCat] = useState('all')
  const [adding, setAdding] = useState(false)
  const [today] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const { data: tasks } = useAsync(async () => unwrap(await supabase.from('tasks').select('*').eq('wedding_id', wedding.id)), [wedding.id, tick])
  const { data: members } = useAsync(async () => unwrap(await supabase.rpc('list_wedding_members', { p_wedding: wedding.id })), [wedding.id])
  const done = (tasks ?? []).filter((t) => t.status === 'done').length, total = tasks?.length ?? 0
  const who = Object.fromEntries((members ?? []).map((m) => [m.user_id, m.full_name || m.email]))
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([k]) => [k, (tasks ?? []).filter((t) => matches(t, k, today)).length])), [tasks, today])
  const presentCats = useMemo(() => { const have = new Set((tasks ?? []).map((t) => t.category)); return [...CATS.filter((c) => have.has(c)), ...[...have].filter((c) => !CATS.includes(c)).sort()] }, [tasks])
  const filterRows = useCallback((rows) => rows.filter((t) => matches(t, filter, today) && (cat === 'all' || t.category === cat)), [filter, cat, today])
  const addRecommended = async () => {
    setAdding(true)
    const { data, error } = await supabase.rpc('add_recommended_tasks', { p_wedding: wedding.id })
    setAdding(false)
    if (error) return toast(friendlyDbError(error), 'error')
    toast(data > 0 ? `Added ${data} recommended task${data === 1 ? '' : 's'}.` : 'You already have every recommended task.')
    setReloadKey((k) => k + 1); setTick((t) => t + 1)
  }
  const fields = useMemo(() => [
    { name: 'title', label: 'Task', required: true }, { name: 'category', label: 'Category', type: 'select', options: CATS },
    { name: 'due_date', label: 'Deadline', type: 'date' }, { name: 'priority', label: 'Priority', type: 'select', options: ['low', 'medium', 'high'] },
    { name: 'status', label: 'Status', type: 'select', options: [{ value: 'todo', label: 'To do' }, { value: 'in_progress', label: 'In progress' }, { value: 'done', label: 'Done' }] },
    { name: 'assigned_to', label: 'Assigned to', type: 'select', allowEmpty: true, options: (members ?? []).map((m) => ({ value: m.user_id, label: m.full_name || m.email })) },
    { name: 'notes', label: 'Notes', type: 'textarea', rows: 3 }], [members])
  return (
    <>
      <PageHeader title="Wedding Checklist" subtitle={`${done} of ${total} tasks done`} actions={<div className="flex flex-wrap items-center gap-2">{writable && <Btn variant="ghost" onClick={addRecommended} disabled={adding}>{adding ? 'Adding…' : 'Add recommended tasks'}</Btn>}<div className="flex rounded-full border border-line bg-warm p-1 text-sm font-semibold">{['list', 'calendar'].map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-full px-4 py-1 capitalize ${view === v ? 'bg-forest text-warm' : 'text-forest'}`}>{v}</button>)}</div></div>} />
      <div className="mb-5 h-2 rounded-full bg-line"><div className="h-full rounded-full bg-forest transition-all" style={{ width: `${total ? (100 * done) / total : 0}%` }} /></div>
      {view === 'calendar' ? <Calendar tasks={tasks ?? []} /> : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter tasks">
            {FILTERS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
                className={`rounded-full border px-3 py-1 text-sm font-semibold transition ${filter === k ? 'border-forest bg-forest text-warm' : `border-line bg-warm hover:bg-sage/40 ${k === 'overdue' && counts.overdue > 0 ? 'text-clay' : 'text-forest'}`}`}>
                {label} <span className={filter === k ? 'opacity-80' : 'opacity-60'}>{counts[k]}</span>
              </button>))}
            <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="ml-auto rounded-md border border-line bg-warm px-3 py-1.5 text-sm text-forest">
              <option value="all">All categories</option>{presentCats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {writable && <p className="mb-3 text-xs text-forest/60">Tasks are dated from your wedding day. &ldquo;Add recommended tasks&rdquo; adds any you don&rsquo;t have yet; a recommended task you deleted will come back.</p>}
          <ResourcePageInline key={reloadKey} today={today} wedding={wedding} writable={writable} fields={fields} who={who} filterRows={filterRows}
            empty={filter !== 'all' || cat !== 'all' ? 'No tasks match this filter.' : 'No tasks yet. Use “Add recommended tasks” or add your own.'} onChange={() => setTick((t) => t + 1)} />
        </>
      )}
    </>
  )
}

// Finished tasks sink to the bottom; each group keeps its deadline order (Array.sort is stable).
const doneLast = (rows) => [...rows].sort((a, b) => (a.status === 'done') - (b.status === 'done'))

function ResourcePageInline({ wedding, writable, fields, who, onChange, filterRows, empty, today }) {
  return (
    <ResourcePage table="tasks" title="Tasks" order="due_date" ascending sortRows={doneLast} filterRows={filterRows} paginate={false} scope={{ wedding_id: wedding.id }} canWrite={writable} canDelete createLabel="Add task" onChange={onChange} defaults={{ category: 'General', priority: 'medium', status: 'todo' }}
      rowActions={(row, refresh, toast) => row.status !== 'done' && (
        <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={async () => { const { error } = await supabase.from('tasks').update({ status: 'done' }).eq('id', row.id); if (error) toast(friendlyDbError(error), 'error'); else refresh() }}>Mark done</Btn>)}
      columns={[{ header: 'Task', accessorKey: 'title', cell: ({ row, getValue }) => (
          <div className="min-w-[15rem]">
            <span className={row.original.status === 'done' ? 'text-forest/50 line-through' : 'font-medium'}>{getValue()}</span>
            {row.original.notes && <p title={row.original.notes} className={`mt-0.5 line-clamp-2 max-w-xl text-xs ${row.original.status === 'done' ? 'text-forest/35' : 'text-forest/60'}`}>{row.original.notes}</p>}
          </div>) }, { header: 'Category', accessorKey: 'category' },
        { header: 'Deadline', accessorKey: 'due_date', cell: ({ row, getValue }) => { const d = getValue(); if (!d) return '—'; const late = isOverdue(row.original, today); return (
          <div className="whitespace-nowrap"><span className={late ? 'font-semibold text-clay' : ''}>{dateFmt(d)}</span>{row.original.status !== 'done' && <p className={`text-xs ${late ? 'text-clay' : 'text-forest/55'}`}>{late ? `Overdue · ${when(d, today)}` : when(d, today)}</p>}</div>) } }, { header: 'Priority', accessorKey: 'priority', cell: ({ getValue }) => <Badge>{getValue()}</Badge> },
        { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge tone={getValue() === 'done' ? 'green' : getValue() === 'in_progress' ? 'gold' : 'gray'}>{getValue().replace('_', ' ')}</Badge> },
        { header: 'Assigned', accessorKey: 'assigned_to', cell: ({ getValue }) => who[getValue()] ?? '—' }]}
      fields={fields} empty={empty} />
  )
}
