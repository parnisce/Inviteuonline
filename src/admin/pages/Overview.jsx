import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import { ErrorBox, Loading, PageHeader, StatCard } from '../ui'
import { BarSeries, LineSeries, PlanPie, RevenueChart, TrialChart } from '../Charts'
import { peso } from '../fmt'

export default function Overview() {
  const { data: d, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_overview')), [])
  return (
    <>
      <PageHeader title="Platform Overview" subtitle="Live numbers from the database." />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Total users" value={d.total_users} />
            <StatCard label="Total couples" value={d.total_couples} />
            <StatCard label="Wedding accounts" value={d.wedding_accounts} />
            <StatCard label="Active subscriptions" value={d.active_subs} />
            <StatCard label="Trial accounts" value={d.trials} />
            <StatCard label="Expired subscriptions" value={d.expired} />
            <StatCard label="Monthly recurring revenue" value={peso(d.mrr)} hint="Active + past-due, after discounts" />
            <StatCard label="Annual recurring revenue" value={peso(d.arr)} hint="MRR × 12" />
            <StatCard label="New registrations" value={d.new_registrations} hint="Last 30 days" />
            <StatCard label="Subscription conversion" value={d.conversion_rate == null ? '—' : `${d.conversion_rate}%`} hint="Active ÷ all subscriptions" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <RevenueChart data={d.revenue} />
            <BarSeries title="Subscription growth (new per month)" data={d.subscription_growth} />
            <LineSeries title="Registration growth" data={d.registrations} />
            <PlanPie data={d.plan_distribution} />
            <TrialChart data={d.trial_conversion} />
            <BarSeries title="Cancellations" data={d.cancellations} color="#C5A15B" />
          </div>
        </div>
      )}
    </>
  )
}
