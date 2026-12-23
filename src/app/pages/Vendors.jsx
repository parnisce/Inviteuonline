import { useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import ResourcePage from '@/admin/ResourcePage'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn } from '@/admin/ui'
import { dateFmt, peso } from '@/admin/fmt'
import { useWedding } from '../WeddingContext'
import { openPrivate } from '../lib'

const CATS = ['Venue', 'Catering', 'Photographer', 'Videographer', 'Florist', 'Band / DJ', 'Hair & Makeup', 'Attire', 'Coordinator', 'Transport', 'Stationery', 'Other']

export default function Vendors() {
  const { wedding, writable } = useWedding()
  const [tick, setTick] = useState(0)
  const scope = { wedding_id: wedding.id }
  const { data } = useAsync(async () => {
    const [v, p] = await Promise.all([supabase.from('vendors').select('id,name,quotation').eq('wedding_id', wedding.id), supabase.from('vendor_payments').select('vendor_id,amount,paid_on').eq('wedding_id', wedding.id)])
    return { vendors: unwrap(v), pays: unwrap(p) }
  }, [wedding.id, tick])
  const paid = useMemo(() => (data?.pays ?? []).filter((p) => p.paid_on).reduce((m, p) => ((m[p.vendor_id] = (m[p.vendor_id] ?? 0) + Number(p.amount)), m), {}), [data])
  const names = Object.fromEntries((data?.vendors ?? []).map((v) => [v.id, v.name]))
  const refresh = () => setTick((t) => t + 1)
  return (
    <div className="space-y-10">
      <ResourcePage table="vendors" title="Vendor Management" subtitle="Contacts, quotations, contracts and booking status." order="created_at" ascending scope={scope} canWrite={writable} canDelete createLabel="Add vendor" onChange={refresh} defaults={{ category: 'Other', booking_status: 'inquiry', quotation: 0 }}
        rowActions={(row, _r, t) => row.contract_path && <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => openPrivate(row.contract_path, t)}>Contract</Btn>}
        columns={[{ header: 'Vendor', accessorKey: 'name', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Category', accessorKey: 'category' }, { header: 'Contact', id: 'c', accessorFn: (r) => [r.contact_name, r.phone || r.email].filter(Boolean).join(' · ') || '—' },
          { header: 'Quotation', accessorKey: 'quotation', cell: ({ getValue }) => peso(getValue()) }, { header: 'Outstanding', id: 'o', accessorFn: (r) => Math.max(0, Number(r.quotation) - (paid[r.id] ?? 0)), cell: ({ getValue }) => peso(getValue()) },
          { header: 'Deadline', accessorKey: 'deadline', cell: ({ getValue }) => dateFmt(getValue()) }, { header: 'Status', accessorKey: 'booking_status', cell: ({ getValue }) => <Badge tone={getValue() === 'confirmed' ? 'green' : getValue() === 'booked' ? 'gold' : getValue() === 'declined' ? 'red' : 'gray'}>{getValue()}</Badge> }]}
        fields={[{ name: 'name', label: 'Vendor name', required: true }, { name: 'category', label: 'Category', type: 'select', options: CATS }, { name: 'contact_name', label: 'Contact person' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Phone' },
          { name: 'quotation', label: 'Quotation (PHP)', type: 'number', step: '0.01' }, { name: 'booking_status', label: 'Booking status', type: 'select', options: ['inquiry', 'quoted', 'booked', 'confirmed', 'declined'] }, { name: 'deadline', label: 'Decision / booking deadline', type: 'date' },
          { name: 'contract_path', label: 'Contract (PDF or image, max 10 MB)', type: 'file', bucket: 'wedding-private', folder: 'contracts' }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 3 }]} empty="No vendors yet." />
      <ResourcePage table="vendor_payments" title="Vendor Payments" subtitle="Scheduled and completed payments. Leave 'Paid on' blank until paid." order="due_date" ascending scope={scope} canWrite={writable && (data?.vendors?.length ?? 0) > 0} canDelete createLabel="Add payment" onChange={refresh}
        columns={[{ header: 'Vendor', accessorKey: 'vendor_id', cell: ({ getValue }) => names[getValue()] ?? '—' }, { header: 'Amount', accessorKey: 'amount', cell: ({ getValue }) => peso(getValue()) }, { header: 'Due', accessorKey: 'due_date', cell: ({ getValue }) => dateFmt(getValue()) },
          { header: 'Status', accessorKey: 'paid_on', cell: ({ getValue }) => (getValue() ? <Badge tone="green">Paid {dateFmt(getValue())}</Badge> : <Badge tone="gold">Outstanding</Badge>) }, { header: 'Note', accessorKey: 'note' }]}
        fields={[{ name: 'vendor_id', label: 'Vendor', type: 'select', required: true, options: (data?.vendors ?? []).map((v) => ({ value: v.id, label: v.name })) }, { name: 'amount', label: 'Amount (PHP)', type: 'number', step: '0.01', required: true }, { name: 'due_date', label: 'Due date', type: 'date' }, { name: 'paid_on', label: 'Paid on', type: 'date' }, { name: 'note', label: 'Note' }]}
        empty={(data?.vendors?.length ?? 0) === 0 ? 'Add a vendor first.' : 'No payments scheduled.'} />
    </div>
  )
}
