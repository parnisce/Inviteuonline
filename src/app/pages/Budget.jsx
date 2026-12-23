import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '@/lib/supabase'
import ResourcePage from '@/admin/ResourcePage'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Btn, Card, Empty, FormField, PageHeader, StatCard, useToast } from '@/admin/ui'
import { dateFmt, peso } from '@/admin/fmt'
import { C } from '@/admin/Charts'
import { useWedding } from '../WeddingContext'
import { friendlyDbError, openPrivate } from '../lib'

const CATS = ['Venue', 'Catering', 'Photo & Video', 'Attire', 'Flowers & Decor', 'Entertainment', 'Stationery', 'Transport', 'Honeymoon', 'Other']

const STATUS_TONE = { inquiry: 'bg-sage text-forest', quoted: 'bg-gold/25 text-forest', booked: 'bg-forest text-warm', confirmed: 'bg-forest text-warm', declined: 'bg-clay/20 text-forest' }
/** Shows the chosen vendor's quotation inside the expense form, plus how much of it other expenses already use. */
function VendorQuote({ vendor, items, editingId, estimated, onUse }) {
  if (!vendor) return null
  const quote = Number(vendor.quotation) || 0
  const other = items.filter((i) => i.vendor_id === vendor.id && i.id !== editingId).reduce((a, i) => a + Number(i.estimated_cost || 0), 0)
  const left = quote - other
  return (
    <div className="mt-2 rounded-lg border border-gold/50 bg-sage/40 p-3 text-sm" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-forest">{vendor.name} · {vendor.category}</p>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_TONE[vendor.booking_status] ?? 'bg-sage'}`}>{vendor.booking_status}</span>
      </div>
      {quote > 0 ? (
        <>
          <p className="mt-1 text-forest">Quotation: <b>{peso(quote)}</b>{other > 0 && <span className="text-forest/70"> · already in other expenses: {peso(other)} · remaining: <b>{peso(left)}</b></span>}</p>
          {Number(estimated) !== (other > 0 ? left : quote) && <button type="button" className="mt-1.5 rounded-md border border-forest px-2.5 py-1 text-xs font-semibold text-forest hover:bg-forest hover:text-warm" onClick={() => onUse(other > 0 && left > 0 ? left : quote)}>Use {peso(other > 0 && left > 0 ? left : quote)} as estimated cost</button>}
        </>
      ) : <p className="mt-1 text-forest/70">No quotation recorded yet — add one under Vendors.</p>}
      {(vendor.deadline || vendor.phone || vendor.email) && <p className="mt-1 text-xs text-forest/65">{[vendor.deadline && `Deadline ${dateFmt(vendor.deadline)}`, vendor.contact_name, vendor.phone, vendor.email].filter(Boolean).join(' · ')}</p>}
    </div>
  )
}

export default function Budget() {
  const { wedding, writable, reload: reloadWedding } = useWedding()
  const toast = useToast()
  const [tick, setTick] = useState(0)
  const [total, setTotal] = useState(String(wedding.total_budget))
  const { data } = useAsync(async () => {
    const [items, pays, vendors] = await Promise.all([supabase.from('budget_items').select('*').eq('wedding_id', wedding.id), supabase.from('vendor_payments').select('*, vendor:vendors(name)').eq('wedding_id', wedding.id).is('paid_on', null).order('due_date'), supabase.from('vendors').select('id,name,category,quotation,booking_status,deadline,contact_name,phone,email').eq('wedding_id', wedding.id)])
    return { items: unwrap(items), pays: unwrap(pays), vendors: unwrap(vendors) }
  }, [wedding.id, tick])
  const sum = (k) => (data?.items ?? []).reduce((a, i) => a + Number(i[k]), 0)
  const byCat = useMemo(() => Object.values((data?.items ?? []).reduce((m, i) => { const c = (m[i.category] ??= { category: i.category, Estimated: 0, Actual: 0 }); c.Estimated += Number(i.estimated_cost); c.Actual += Number(i.actual_cost); return m }, {})), [data])
  const saveTotal = async () => {
    const n = Number(total); if (!(n >= 0)) return toast('Enter a valid amount.', 'error')
    const { error } = await supabase.from('weddings').update({ total_budget: n }).eq('id', wedding.id)
    if (error) toast(friendlyDbError(error), 'error'); else { toast('Budget saved.'); reloadWedding() }
  }
  const fields = useMemo(() => [{ name: 'name', label: 'Item', required: true }, { name: 'category', label: 'Category', type: 'select', options: CATS },
    { name: 'estimated_cost', label: 'Estimated cost', type: 'number', step: '0.01' }, { name: 'actual_cost', label: 'Actual cost', type: 'number', step: '0.01' }, { name: 'paid_amount', label: 'Paid so far', type: 'number', step: '0.01' },
    { name: 'vendor_id', label: 'Vendor', type: 'select', allowEmpty: true, options: (data?.vendors ?? []).map((v) => ({ value: v.id, label: v.name })),
      below: (form, setOther, row) => <VendorQuote vendor={(data?.vendors ?? []).find((v) => v.id === form.vendor_id)} items={data?.items ?? []} editingId={row?.id} estimated={form.estimated_cost} onUse={(q) => setOther('estimated_cost', q)} /> },
    { name: 'payment_deadline', label: 'Payment deadline', type: 'date' }, { name: 'receipt_path', label: 'Receipt (image or PDF, max 10 MB)', type: 'file', bucket: 'wedding-private', folder: 'receipts' }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 }], [data])
  return (
    <>
      <PageHeader title="Budget Manager" subtitle="Track estimates, actual costs and payments." />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-line bg-warm p-4"><FormField f={{ name: 'total', label: 'Total budget (PHP)', type: 'number' }} value={total} onChange={setTotal} />{writable && <Btn className="mt-2 !py-1.5 text-xs" onClick={saveTotal}>Save</Btn>}</div>
        <StatCard label="Estimated" value={peso(sum('estimated_cost'))} /><StatCard label="Actual spend" value={peso(sum('actual_cost'))} /><StatCard label="Paid so far" value={peso(sum('paid_amount'))} /><StatCard label="Remaining budget" value={peso(Number(wedding.total_budget) - sum('actual_cost'))} hint="Total budget − actual" />
      </div>
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Estimated vs actual by category"><div className="h-60">{byCat.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={byCat}><CartesianGrid stroke={C.line} vertical={false} /><XAxis dataKey="category" tick={{ fontSize: 11 }} interval={0} angle={-20} height={50} /><YAxis tick={{ fontSize: 11 }} width={56} /><Tooltip formatter={(v) => peso(v)} /><Legend /><Bar dataKey="Estimated" fill={C.sage} radius={[4, 4, 0, 0]} /><Bar dataKey="Actual" fill={C.forest} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer> : <Empty>No budget items yet.</Empty>}</div></Card>
        <Card title="Upcoming vendor payments">{(data?.pays ?? []).length === 0 ? <p className="text-sm text-forest/60">No outstanding payments.</p> : <ul className="divide-y divide-line text-sm">{data.pays.slice(0, 6).map((p) => <li key={p.id} className="flex justify-between py-2"><span>{p.vendor?.name}</span><span className="text-forest/70">{peso(p.amount)} · {dateFmt(p.due_date)}</span></li>)}</ul>}</Card>
      </div>
      <ResourcePage table="budget_items" title="Expenses" order="created_at" ascending scope={{ wedding_id: wedding.id }} canWrite={writable} canDelete createLabel="Add expense" onChange={() => setTick((t) => t + 1)} defaults={{ category: 'Other', estimated_cost: 0, actual_cost: 0, paid_amount: 0 }}
        rowActions={(row, _r, t) => row.receipt_path && <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => openPrivate(row.receipt_path, t)}>Receipt</Btn>}
        columns={[{ header: 'Item', accessorKey: 'name', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Category', accessorKey: 'category' }, { header: 'Estimated', accessorKey: 'estimated_cost', cell: ({ getValue }) => peso(getValue()) },
          { header: 'Actual', accessorKey: 'actual_cost', cell: ({ getValue }) => peso(getValue()) }, { header: 'Paid', accessorKey: 'paid_amount', cell: ({ getValue }) => peso(getValue()) }, { header: 'Deadline', accessorKey: 'payment_deadline', cell: ({ getValue }) => dateFmt(getValue()) }]}
        fields={fields} empty="No expenses yet." />
    </>
  )
}
