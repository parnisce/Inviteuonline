import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom'
import Brand from '@/components/Brand'
import Icon from '@/components/Icon'
import useSession from '@/lib/useSession'
import { signOut } from '@/lib/auth'
import { ToastProvider } from '@/admin/ui'
import { supabase } from '@/lib/supabase'
import Notifications from './Notifications'
import { useWedding } from './WeddingContext'
import { dateFmt } from '@/admin/fmt'
import { useSeo } from '@/lib/useSeo'

const NAV = [['', 'Overview'], ['ai', 'AI Copilot'], ['checklist', 'Checklist'], ['budget', 'Budget'], ['guests', 'Guests & RSVP'], ['invitations', 'Invitations'], ['seating', 'Seating Plan'], ['vendors', 'Vendors'],
  ['timeline', 'Wedding Day Timeline'], ['memories', 'Memories'], ['website', 'Website Settings'], ['team', 'Team Members'], ['subscription', 'Subscription'], ['settings', 'Account Settings']]

export default function AppLayout() {
  useSeo({})
  const [open, setOpen] = useState(false)
  const { user } = useSession()
  const { wedding, ent, writable } = useWedding()
  const navigate = useNavigate()
  useEffect(() => { if (wedding?.id) supabase.rpc('refresh_my_storage', { p_wedding: wedding.id }).then(() => {}, () => {}) }, [wedding?.id])   // keeps storage usage current
  const initials = (user?.user_metadata?.full_name || user?.email || '?').split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase()
  const trialDays = ent?.status === 'trialing' && ent.trial_ends_at ? Math.max(0, Math.ceil((new Date(ent.trial_ends_at) - Date.now()) / 864e5)) : null
  return (
    <ToastProvider>
      <div className="min-h-screen bg-ivory lg:grid lg:grid-cols-[15rem_1fr]">
        <aside className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col overflow-y-auto bg-forest p-4 transition lg:static lg:translate-x-0 print:hidden ${open ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="mb-6 mt-2 flex justify-center"><Brand light to="/app" /></div>
          <nav aria-label="Wedding workspace" className="flex-1 space-y-0.5">
            {NAV.map(([to, label]) => (
              <NavLink key={to} to={`/app/${to}`} end={to === ''} onClick={() => setOpen(false)} className={({ isActive }) => `block rounded-md px-3 py-2 text-sm transition ${isActive ? 'bg-warm/15 font-semibold text-warm' : 'text-warm/70 hover:bg-warm/10 hover:text-warm'}`}>{label}</NavLink>
            ))}
          </nav>
          <div className="mt-4 rounded-lg border border-gold/40 p-3 text-center text-warm">
            <p className="font-display text-lg font-semibold text-gold">{ent?.plan_name ?? 'No'} Plan</p>
            <p className="text-xs text-warm/70 capitalize">{ent?.status?.replace('_', ' ') ?? 'inactive'}{trialDays != null ? ` · ${trialDays}d left` : ''}</p>
            <Link to="/app/subscription" onClick={() => setOpen(false)} className="mt-2 block rounded-md bg-gold px-3 py-1.5 text-xs font-semibold text-deep">Manage Plan</Link>
          </div>
        </aside>
        {open && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-deep/40 lg:hidden" onClick={() => setOpen(false)} />}
        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-ivory/90 px-5 backdrop-blur print:hidden">
            <div className="flex min-w-0 items-center gap-3"><button type="button" onClick={() => setOpen(true)} className="shrink-0 lg:hidden" aria-label="Open menu"><Icon name="menu" /></button>
              <p className="truncate text-sm font-semibold text-forest">{wedding.couple_name} Wedding{wedding.wedding_date ? ` · ${dateFmt(wedding.wedding_date)}` : ''}</p></div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <Notifications />
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest text-xs font-semibold text-warm" aria-hidden="true">{initials}</span>
              <button type="button" onClick={async () => { await signOut(); navigate('/login', { replace: true }) }} className="whitespace-nowrap rounded-md border border-line bg-warm px-3 py-1.5 text-sm font-semibold text-forest hover:border-forest">Log out</button>
            </div>
          </header>
          {ent?.status === 'past_due' && ent.grace_until && <div role="alert" className="border-b border-clay/40 bg-clay/10 px-5 py-2.5 text-sm text-forest">Your last payment failed. Everything keeps working until {dateFmt(ent.grace_until)}, then your workspace becomes read-only (data is never deleted). <Link to="/app/subscription" className="font-semibold underline">Update billing</Link></div>}
          {!writable && <div role="status" className="border-b border-gold/40 bg-gold/15 px-5 py-2.5 text-sm text-forest">Your subscription isn&rsquo;t active, so your workspace is read-only. Nothing has been deleted. <Link to="/app/subscription" className="font-semibold underline">View plans</Link></div>}
          <main className="p-5 lg:p-8"><Outlet /></main>
        </div>
      </div>
    </ToastProvider>
  )
}
