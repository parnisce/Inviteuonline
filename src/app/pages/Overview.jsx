import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { differenceInCalendarDays } from 'date-fns'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Card, ErrorBox, Loading, StatCard, useToast } from '@/admin/ui'
import { Qr } from '@/components/Mock'
import { dateFmt, peso } from '@/admin/fmt'
import { useWedding } from '../WeddingContext'
import { publicUrl } from '../lib'

const bar = (pct, tone = 'bg-forest') => <div className="h-2 rounded-full bg-line"><div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} /></div>

export default function Overview() {
  const { wedding: w } = useWedding()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(async () => {
    const q = (t, cols = '*') => supabase.from(t).select(cols).eq('wedding_id', w.id)
    const [tasks, budget, guests, vendors, site] = await Promise.all([q('tasks'), q('budget_items'), q('guests', 'rsvp_status,attending_count'), q('vendors'), q('wedding_websites', 'is_published')])
    return { tasks: unwrap(tasks), budget: unwrap(budget), guests: unwrap(guests), vendors: unwrap(vendors), published: unwrap(site)[0]?.is_published }
  }, [w.id])

  const s = useMemo(() => {
    if (!data) return null
    const done = data.tasks.filter((t) => t.status === 'done').length, prog = data.tasks.filter((t) => t.status === 'in_progress').length
    const actual = data.budget.reduce((a, b) => a + Number(b.actual_cost), 0)
    const responded = data.guests.filter((g) => g.rsvp_status !== 'pending').length
    const vend = data.vendors.filter((v) => v.booking_status !== 'declined')
    const conf = vend.filter((v) => v.booking_status === 'confirmed').length
    return { done, prog, left: data.tasks.length - done - prog, total: data.tasks.length, actual, responded, attending: data.guests.filter((g) => g.rsvp_status === 'attending').reduce((a, g) => a + g.attending_count, 0), vend, conf,
      upcoming: data.tasks.filter((t) => t.status !== 'done').sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999')).slice(0, 5) }
  }, [data])

  const days = w.wedding_date ? differenceInCalendarDays(new Date(w.wedding_date), new Date()) : null
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const url = publicUrl(w.slug)
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const pct = s.total ? Math.round((100 * s.done) / s.total) : 0
  return (
    <div className="space-y-6">
      <div><h1 className="font-display text-4xl font-semibold text-forest">{greet}, {w.couple_name}</h1><p className="mt-1 text-forest/70">Here&rsquo;s the latest update on your wedding plans.</p></div>
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr_1fr]">
        <Card><p className="text-xs font-semibold uppercase tracking-widest text-forest/60">Your wedding date</p>
          {days == null ? <p className="mt-3 font-display text-2xl text-forest">Date not set</p> : <p className="mt-1 font-display text-6xl font-semibold text-forest">{days >= 0 ? days : 0}<span className="ml-2 text-lg font-normal text-forest/70">{days < 0 ? 'Congratulations!' : days === 1 ? 'day to go' : 'days to go'}</span></p>}
          <p className="mt-3 text-sm text-forest/75">{w.wedding_date ? dateFmt(w.wedding_date) : '—'}{w.venue ? ` · ${w.venue}` : ''}</p></Card>
        <Card title="Wedding planning" action={<span className="font-semibold text-gold">{pct}%</span>}>{bar(pct)}
          <ul className="mt-4 space-y-1.5 text-sm text-forest"><li>{s.done} tasks completed</li><li>{s.prog} in progress</li><li>{s.left} remaining</li></ul></Card>
        <Card title="Your invitation" action={<Badge tone={data.published ? 'green' : 'gray'}>{data.published ? 'Published' : 'Draft'}</Badge>}>
          <div className="flex items-center gap-4"><Qr value={url} className="h-24 w-24" /><div className="min-w-0 text-sm"><p className="break-all text-forest/70">{url.replace(/^https?:\/\//, '')}</p>
            <button type="button" className="mt-2 rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-forest hover:border-forest" onClick={() => navigator.clipboard.writeText(url).then(() => toast('Link copied.'), () => toast('Copy failed.', 'error'))}>Copy invitation link</button>
            <Link to="/app/invitations" className="mt-2 block text-xs font-semibold underline">Edit invitation</Link></div></div>
          {!data.published && <p className="mt-3 text-xs text-forest/60">Guests can open this link once you publish.</p>}</Card>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total budget" value={peso(w.total_budget)} hint={`${peso(s.actual)} spent`} />
        <StatCard label="Remaining budget" value={peso(Number(w.total_budget) - s.actual)} hint={w.total_budget > 0 ? `${Math.round((100 * s.actual) / w.total_budget)}% used` : 'Set a budget'} />
        <StatCard label="Guests responded" value={`${s.responded} / ${data.guests.length}`} hint={data.guests.length ? `${Math.round((100 * s.responded) / data.guests.length)}% RSVP rate · ${s.attending} attending` : 'Add guests'} />
        <StatCard label="Vendors confirmed" value={`${s.conf} / ${s.vend.length}`} hint={s.vend.length ? `${Math.round((100 * s.conf) / s.vend.length)}% booked` : 'Add vendors'} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Upcoming tasks" action={<Link to="/app/checklist" className="text-xs font-semibold underline">View all</Link>}>
          {s.upcoming.length === 0 ? <p className="text-sm text-forest/60">Nothing pending. 🎉</p> : <ul className="divide-y divide-line">{s.upcoming.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="text-forest">{t.title}</span><span className="shrink-0 text-xs text-forest/60">{dateFmt(t.due_date)}</span></li>)}</ul>}</Card>
        <Card title="Vendor status" action={<Link to="/app/vendors" className="text-xs font-semibold underline">View all</Link>}>
          {s.vend.length === 0 ? <p className="text-sm text-forest/60">No vendors yet.</p> : <ul className="divide-y divide-line">{s.vend.slice(0, 6).map((v) => <li key={v.id} className="flex items-center justify-between py-2 text-sm"><span className="text-forest">{v.category} · {v.name}</span><Badge tone={v.booking_status === 'confirmed' ? 'green' : v.booking_status === 'booked' ? 'gold' : 'gray'}>{v.booking_status}</Badge></li>)}</ul>}</Card>
      </div>
    </div>
  )
}
