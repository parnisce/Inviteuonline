import ResourcePage from '@/admin/ResourcePage'
import { Btn } from '@/admin/ui'
import { FeatureGate, useWedding } from '../WeddingContext'

export default function Timeline() {
  const { wedding, can, writable } = useWedding()
  return (
    <FeatureGate feature="timeline" title="The wedding-day timeline">
      <ResourcePage table="timeline_events" title="Wedding Day Timeline" subtitle="Build your schedule. Add your coordinator under Team Members so they can see and edit it." order="start_time" ascending scope={{ wedding_id: wedding.id }} canWrite={writable && can('timeline')} canDelete createLabel="Add event"
        toolbar={<Btn variant="ghost" onClick={() => window.print()}>Print</Btn>} defaults={{ start_time: '10:00' }}
        columns={[{ header: 'Time', accessorKey: 'start_time', cell: ({ getValue }) => <b>{String(getValue()).slice(0, 5)}</b> }, { header: 'Event', accessorKey: 'title' }, { header: 'Where', accessorKey: 'location', cell: ({ getValue }) => getValue() || '—' }, { header: 'Responsible', accessorKey: 'responsible', cell: ({ getValue }) => getValue() || '—' }, { header: 'Details', accessorKey: 'description' }]}
        fields={[{ name: 'start_time', label: 'Start time', type: 'time', required: true }, { name: 'title', label: 'Event', required: true }, { name: 'location', label: 'Location' }, { name: 'responsible', label: 'Who is responsible' }, { name: 'description', label: 'Details', type: 'textarea', rows: 3 }]} empty="No events yet." />
    </FeatureGate>
  )
}
