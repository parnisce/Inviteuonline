import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '../useAsync'
import { Badge, Btn, Card, Confirm, ErrorBox, Loading, PageHeader, StatCard, useToast } from '../ui'
import { ago, bytes, dateFmt, dateTimeFmt, peso } from '../fmt'
import { inviteLinks, percent, ratio } from '../weddingLinks'

// min-w-0 + overflow-wrap:anywhere let a long email or address wrap inside its cell instead of widening the card on phones.
const kv = (k, v) => <div className="min-w-0"><dt className="text-xs text-forest/60">{k}</dt><dd className="font-medium text-forest [overflow-wrap:anywhere]">{v ?? '—'}</dd></div>

function LinkRow({ label, url, live }) {
  const toast = useToast()
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copied.') } catch { toast('Could not copy. Select the link and copy it by hand.', 'error') }
  }
  return (
    <div className="rounded-xl border border-line bg-ivory/60 p-3">
      <p className="text-xs font-medium text-forest/60">{label}</p>
      <p className="mt-1 break-all font-mono text-sm text-forest">{url}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={copy}>Copy link</Btn>
        <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-md border border-line px-2.5 py-1 text-xs font-semibold text-forest hover:border-forest">Open in new tab</a>
        {!live && <span className="self-center text-xs text-forest/60">Guests see “not available” until the couple publishes.</span>}
      </div>
    </div>
  )
}

export default function WeddingDetail() {
  const { id } = useParams()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const { data, error, loading, reload } = useAsync(async () => unwrap(await supabase.rpc('admin_wedding_detail', { p_wedding: id })), [id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const { wedding: w, owner, subscription: sub, website, team, guests, tasks, budget, vendors } = data
  const links = inviteLinks(window.location.origin, w.slug)
  const live = Boolean(website?.is_published)
  const suspended = w.status === 'suspended'
  const toggle = async () => {
    try { unwrap(await supabase.from('weddings').update({ status: suspended ? 'active' : 'suspended' }).eq('id', w.id).select()); toast('Updated.') } catch (e) { toast(e.message, 'error') }
    setConfirm(false); reload()
  }
  const remaining = Number(budget.total_budget) - Number(budget.actual)

  return (
    <>
      <Link to="/admin/weddings" className="text-sm text-forest/70 hover:text-forest">← All weddings</Link>
      <PageHeader title={w.couple_name} subtitle={[dateFmt(w.wedding_date), w.venue].filter((x) => x && x !== '—').join(' · ') || 'No date or venue yet'}
        actions={<><Badge>{w.status}</Badge><Badge tone={live ? 'green' : 'gray'}>{live ? 'Published' : 'Unpublished'}</Badge>
          <Btn variant={suspended ? 'primary' : 'ghost'} onClick={() => setConfirm(true)}>{suspended ? 'Reactivate' : 'Suspend'}</Btn></>} />

      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Guests" value={guests.total} hint={`${guests.attending} attending · ${guests.pending} waiting`} />
          <StatCard label="Checklist" value={`${percent(tasks.done, tasks.total)}%`} hint={`${ratio(tasks.done, tasks.total)} done${tasks.overdue ? ` · ${tasks.overdue} overdue` : ''}`} />
          <StatCard label="Budget set" value={peso(budget.total_budget)} hint={`${peso(budget.actual)} committed`} />
          <StatCard label="Storage" value={bytes(w.storage_bytes)} hint={`Active ${ago(w.last_activity_at)}`} />
        </div>

        <Card title="Invitation link">
          {links ? (
            <div className="grid gap-3 md:grid-cols-2">
              <LinkRow label="Wedding website" url={links.invitation} live={live} />
              <LinkRow label="RSVP page" url={links.rsvp} live={live} />
            </div>
          ) : <p className="text-sm text-forest/70">This wedding has no web address yet.</p>}
          <dl className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            {kv('Template', <span className="capitalize">{website?.template ?? '—'}</span>)}
            {kv('RSVP', website ? (website.rsvp_enabled ? 'Open' : 'Closed') : '—')}
            {kv('RSVP deadline', dateTimeFmt(website?.rsvp_deadline))}
            {kv('Website last edited', ago(website?.updated_at))}
          </dl>
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Wedding">
            <dl className="grid grid-cols-2 gap-4">
              {kv('Partners', [w.partner_one, w.partner_two].filter(Boolean).join(' & ') || w.couple_name)}
              {kv('Date', dateFmt(w.wedding_date))}
              {kv('Venue', w.venue)}
              {kv('Style', w.wedding_style)}
              {kv('Estimated guests', w.estimated_guests)}
              {kv('Created', dateFmt(w.created_at))}
              {kv('Workspace ID', <span className="break-all font-mono text-xs">{w.id}</span>)}
            </dl>
          </Card>
          <Card title="Owner and subscription" action={owner && <Link to={`/admin/clients/${owner.id}`} className="text-sm font-semibold text-forest underline-offset-2 hover:underline">View account</Link>}>
            <dl className="grid grid-cols-2 gap-4">
              {kv('Owner', owner?.name || '—')}
              {kv('Email', owner?.email)}
              {kv('Plan', <span className="capitalize">{sub?.plan_id ?? '—'}</span>)}
              {kv('Status', sub ? <Badge>{sub.status}</Badge> : '—')}
              {kv('Billing', sub?.billing_period)}
              {kv('Renews / ends', dateFmt(sub?.current_period_end))}
              {kv('Trial ends', dateFmt(sub?.trial_ends_at))}
              {kv('Discount', sub?.discount_percent ? `${sub.discount_percent}%` : 'None')}
            </dl>
          </Card>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Guests and RSVP">
            <dl className="grid grid-cols-3 gap-4">
              {kv('Guests', guests.total)}{kv('Invited', guests.invited)}{kv('Expected headcount', guests.headcount)}
              {kv('Attending', guests.attending)}{kv('Declined', guests.declined)}{kv('No reply yet', guests.pending)}
            </dl>
          </Card>
          <Card title="Planning progress">
            <dl className="grid grid-cols-3 gap-4">
              {kv('Tasks done', ratio(tasks.done, tasks.total))}{kv('In progress', tasks.in_progress)}{kv('Overdue', tasks.overdue)}
              {kv('Vendors', vendors.total)}{kv('Booked', vendors.booked)}{kv('Timeline events', data.timeline_events)}
              {kv('Seating tables', data.seating_tables)}{kv('Guestbook messages', data.guestbook_messages)}{kv('Budget lines', budget.items)}
            </dl>
          </Card>
        </div>

        <Card title="Budget">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-5">
            {kv('Total budget', peso(budget.total_budget))}{kv('Estimated', peso(budget.estimated))}{kv('Actual', peso(budget.actual))}
            {kv('Paid so far', peso(budget.paid))}{kv('Left to spend', Number(budget.total_budget) > 0 ? peso(remaining) : '—')}
          </dl>
        </Card>

        <Card title="Team">
          {team.length === 0 ? <p className="text-sm text-forest/70">No team members.</p> : (
            <ul className="divide-y divide-line text-sm">
              {team.map((m, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-medium text-forest">{m.name || m.email || 'Unknown'}</span>{m.name && m.email && <span className="text-forest/60"> · {m.email}</span>}</span><span className="flex items-center gap-2"><Badge tone="gray">{m.role}</Badge><span className="text-xs text-forest/60">Joined {dateFmt(m.joined)}</span></span></li>)}
            </ul>
          )}
        </Card>

        <p className="text-xs text-forest/60">Totals only: guest names, contact details, RSVP messages and vendor names stay private to the couple.</p>
      </div>

      {confirm && <Confirm danger={!suspended} title={`${suspended ? 'Reactivate' : 'Suspend'} wedding?`} message={`${w.couple_name} — data is never deleted.`} onClose={() => setConfirm(false)} onConfirm={toggle} />}
    </>
  )
}
