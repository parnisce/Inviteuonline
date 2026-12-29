import { useState } from 'react'
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom'
import Brand from '@/components/Brand'
import Icon from '@/components/Icon'
import useRole from '@/lib/useRole'
import { signOut } from '@/lib/auth'
import { ToastProvider } from './ui'
import { useSeo } from '@/lib/useSeo'

export const NAV = [
  ['', 'Overview'], ['users', 'All Users'], ['clients', 'Clients / Couples'], ['weddings', 'Weddings'], ['subscriptions', 'Subscriptions'],
  ['payments', 'Payments'], ['plans', 'Plans & Pricing'], ['templates', 'Invitation Templates'], ['features', 'Features & Limits'],
  ['promotions', 'Promo Codes'], ['announcements', 'Announcements'], ['inquiries', 'Inquiries'], ['support', 'Support Tickets'], ['analytics', 'Reports & Analytics'],
  ['ai', 'AI Management'], ['activity-logs', 'Activity Logs'], ['storage', 'Storage Management'], ['settings', 'Platform Settings'],
]

export default function AdminLayout() {
  useSeo({})
  const [open, setOpen] = useState(false)
  const { user } = useRole()
  const navigate = useNavigate()
  const links = NAV.map(([to, label]) => (
    <NavLink key={to} to={`/admin/${to}`} end={to === ''} onClick={() => setOpen(false)}
      className={({ isActive }) => `block rounded-md px-3 py-2 text-sm transition ${isActive ? 'bg-warm/15 font-semibold text-warm' : 'text-warm/70 hover:bg-warm/10 hover:text-warm'}`}>{label}</NavLink>
  ))
  return (
    <ToastProvider>
      <div className="min-h-screen bg-ivory lg:grid lg:grid-cols-[16rem_1fr]">
        <aside className={`fixed inset-y-0 left-0 z-40 w-64 overflow-y-auto bg-forest p-4 transition lg:static lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="mb-6 mt-2 flex justify-center"><Brand light to="/admin" /></div>
          <p className="mb-2 px-3 text-[0.6rem] font-semibold uppercase tracking-[0.3em] text-gold">Super Admin</p>
          <nav aria-label="Admin" className="space-y-0.5">{links}</nav>
        </aside>
        {open && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-deep/40 lg:hidden" onClick={() => setOpen(false)} />}
        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-ivory/90 px-5 backdrop-blur">
            <button type="button" onClick={() => setOpen(true)} className="lg:hidden" aria-label="Open menu"><Icon name="menu" /></button>
            <Link to="/" className="hidden text-sm text-forest/70 hover:text-forest lg:block">← View public site</Link>
            <div className="flex items-center gap-4 text-sm">
              <span className="hidden text-forest/70 sm:block">{user?.email}</span>
              <button type="button" onClick={async () => { await signOut(); navigate('/admin/login', { replace: true }) }} className="whitespace-nowrap rounded-md border border-line bg-warm px-3 py-1.5 font-semibold text-forest hover:border-forest">Log out</button>
            </div>
          </header>
          <main className="p-5 lg:p-8"><Outlet /></main>
        </div>
      </div>
    </ToastProvider>
  )
}
