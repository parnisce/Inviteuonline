import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import { Btn, Card, ErrorBox, Loading, PageHeader, StatCard, useToast } from '../ui'
import { BarSeries, LineSeries, PlanPie, RevenueChart, TrialChart } from '../Charts'
import { downloadCsv } from '../csv'
import { peso } from '../fmt'

export default function Analytics() {
  const toast = useToast()
  const { data: d, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_overview')), [])
  const exp = (name, rows) => { if (!downloadCsv(`${name}.csv`, rows)) toast('Nothing to export yet.', 'error') }
  const exportTable = async (table, name) => { try { exp(name, unwrap(await supabase.from(table).select('*'))) } catch (e) { toast(e.message, 'error') } }
  return (
    <>
      <PageHeader title="Reports & Analytics" subtitle="Last 12 months. Exports are CSV." />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-4"><StatCard label="MRR" value={peso(d.mrr)} /><StatCard label="ARR" value={peso(d.arr)} /><StatCard label="Conversion" value={d.conversion_rate == null ? '—' : `${d.conversion_rate}%`} /><StatCard label="New (30d)" value={d.new_registrations} /></div>
          <div className="grid gap-4 lg:grid-cols-2"><RevenueChart data={d.revenue} /><LineSeries title="Registrations" data={d.registrations} /><BarSeries title="New subscriptions" data={d.subscription_growth} /><TrialChart data={d.trial_conversion} /><PlanPie data={d.plan_distribution} /><BarSeries title="Cancellations" data={d.cancellations} color="#C5A15B" /></div>
          <Card title="Export data"><div className="flex flex-wrap gap-2">
            <Btn variant="ghost" onClick={async () => { try { exp('clients', unwrap(await supabase.rpc('admin_clients'))) } catch (e) { toast(e.message, 'error') } }}>Clients</Btn>
            <Btn variant="ghost" onClick={() => exportTable('subscriptions', 'subscriptions')}>Subscriptions</Btn><Btn variant="ghost" onClick={() => exportTable('payments', 'payments')}>Payments</Btn><Btn variant="ghost" onClick={() => exportTable('weddings', 'weddings')}>Weddings</Btn>
            <Btn variant="ghost" onClick={() => exp('revenue-by-month', d.revenue)}>Revenue by month</Btn><Btn variant="ghost" onClick={() => exp('registrations-by-month', d.registrations)}>Registrations by month</Btn></div></Card>
        </div>
      )}
    </>
  )
}
