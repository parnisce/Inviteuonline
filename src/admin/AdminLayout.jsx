import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { Heart } from '@/components/Brand'
import useRole from '@/lib/useRole'
import { signOut } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { ToastProvider } from './ui'
import AdminIcon from './AdminIcons'
import { GROUPS, titleFor } from './nav'
import { useSeo } from '@/lib/useSeo'

const initials = (email = '') => (email.split('@')[0].split(/[._-]/).filter(Boolean).slice(0, 2).map((s) => s[0]).join('') || 'A').toUpperCase()

/** Counts for the sidebar badges and the dashboard; refreshed every minute and on every page change. */
function useAttention(pathname) {
  const [attention, setAttention] = useState(null)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_attention')
    if (!error && data) setAttention(data)
  }, [])
  useEffect(() => { load() }, [load, pathname])
  useEffect(() => { const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  return [attention, load]
}

function Sidebar({ attention, onNavigate, pathname }) {
  const activeGroup = (g) => g.items.some(([to]) => (to === '' ? pathname === '/admin' || pathname === '/admin/' : pathname.startsWith(`/admin/${to}`)))
  const [closed, setClosed] = useState(() => Object.fromEntries(GROUPS.filter((g) => g.collapsed && !activeGroup(g)).map((g) => [g.label, true])))
  return (
    <nav aria-label="Admin" className="space-y-5">
      {GROUPS.map((g, gi) => {
        const shut = g.label && closed[g.label] && !activeGroup(g)
        return (
          <div key={g.label ?? gi}>
            {g.label && (
              <button type="button" onClick={() => setClosed((c) => ({ ...c, [g.label]: !c[g.label] }))} aria-expanded={!shut}
                className="mb-1 flex w-full items-center justify-between px-3 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-forest/45 hover:text-forest/70">
                {g.label}<AdminIcon name="chevron" className={`h-3.5 w-3.5 transition ${shut ? '-rotate-90' : ''}`} />
              </button>)}
            {!shut && <ul className="space-y-0.5">{g.items.map(([to, label, icon, key]) => {
              const n = key && attention ? Number(attention[key] ?? 0) : 0
              return (
                <li key={to}>
                  <NavLink to={`/admin/${to}`} end={to === ''} onClick={onNavigate}
                    className={({ isActive }) => `relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${isActive ? 'bg-sage font-semibold text-forest before:absolute before:-left-1 before:top-2 before:h-[calc(100%-1rem)] before:w-1 before:rounded-full before:bg-gold' : 'text-forest/75 hover:bg-sage/50 hover:text-forest'}`}>
                    <AdminIcon name={icon} /><span className="flex-1 truncate">{label}</span>
                    {n > 0 && <span className={`min-w-[1.4rem] rounded-full px-1.5 py-0.5 text-center text-[0.7rem] font-semibold ${key === 'past_due' ? 'bg-clay text-warm' : 'bg-forest text-warm'}`} aria-label={`${n} need attention`}>{n > 99 ? '99+' : n}</span>}
                  </NavLink>
                </li>)
            })}</ul>}
          </div>)
      })}
    </nav>
  )
}

export default function AdminLayout() {
  useSeo({ title: 'Admin · Nuptera', noindex: true })
  const { user } = useRole()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false)
  const [menu, setMenu] = useState(false)
  const [q, setQ] = useState('')
  const searchRef = useRef(null)
  const menuRef = useRef(null)
  const [attention, reloadAttention] = useAttention(pathname)
  const total = attention ? Object.values(attention).reduce((a, b) => a + Number(b || 0), 0) : 0

  useEffect(() => {
    const key = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus() } if (e.key === 'Escape') { setMenu(false); setDrawer(false) } }
    const click = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false) }
    window.addEventListener('keydown', key); document.addEventListener('mousedown', click)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('mousedown', click) }
  }, [])

  const search = (e) => { e.preventDefault(); const t = q.trim(); if (t) { setDrawer(false); navigate(`/admin/users?q=${encodeURIComponent(t)}`); searchRef.current?.blur() } }
  const logOut = async () => { await signOut(); navigate('/admin/login', { replace: true }) }

  return (
    <ToastProvider>
      <div className="min-h-screen bg-ivory lg:grid lg:grid-cols-[17rem_1fr]">
        <aside className={`fixed inset-y-0 left-0 z-40 flex w-[17rem] flex-col border-r border-line bg-warm transition lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${drawer ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="flex h-16 shrink-0 items-center justify-between px-5"><Link to="/admin" aria-label="Nuptera admin home" className="flex items-center gap-2"><Heart className="h-7 w-7" /><span className="font-display text-[1.7rem] font-semibold leading-none tracking-tight text-forest">Nuptera</span></Link><span className="rounded-full bg-gold/15 px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-widest text-golddeep">Admin</span></div>
          <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3"><Sidebar attention={attention} pathname={pathname} onNavigate={() => setDrawer(false)} /></div>
          <div className="shrink-0 border-t border-line p-4"><Link to="/" className="flex items-center justify-between rounded-xl px-3 py-2 text-sm text-forest/70 hover:bg-sage/50 hover:text-forest">View public site<AdminIcon name="arrow" className="h-4 w-4" /></Link></div>
        </aside>
        {drawer && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-deep/40 lg:hidden" onClick={() => setDrawer(false)} />}
        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-ivory/90 px-4 backdrop-blur lg:px-8">
            <button type="button" onClick={() => setDrawer(true)} className="rounded-lg p-2 text-forest hover:bg-sage/50 lg:hidden" aria-label="Open menu"><AdminIcon name="menu" className="h-5 w-5" /></button>
            <h2 className="min-w-0 truncate font-display text-2xl font-semibold text-forest">{titleFor(pathname)}</h2>
            <form onSubmit={search} role="search" className="relative ml-auto hidden w-full max-w-sm md:block">
              <AdminIcon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-forest/45" />
              <input ref={searchRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" placeholder="Search users by name or email"
                className="w-full rounded-xl border border-line bg-warm py-2 pl-10 pr-14 text-sm text-forest placeholder:text-forest/45 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30" />
              <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-line bg-ivory px-1.5 py-0.5 text-[0.65rem] font-semibold text-forest/50">⌘K</kbd>
            </form>
            <Link to="/admin" onClick={reloadAttention} aria-label={total ? `${total} things need attention` : 'Nothing needs attention'} className="relative ml-auto rounded-xl border border-line bg-warm p-2.5 text-forest hover:border-forest md:ml-0">
              <AdminIcon name="bell" className="h-[1.15rem] w-[1.15rem]" />
              {total > 0 && <span className="absolute -right-1 -top-1 min-w-[1.15rem] rounded-full bg-clay px-1 text-center text-[0.65rem] font-semibold leading-[1.15rem] text-warm">{total > 99 ? '99+' : total}</span>}
            </Link>
            <div className="relative" ref={menuRef}>
              <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label="Account menu" className="flex items-center gap-2 rounded-xl border border-line bg-warm py-1.5 pl-1.5 pr-2.5 hover:border-forest">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-forest text-xs font-semibold text-warm">{initials(user?.email)}</span><AdminIcon name="chevron" className="h-3.5 w-3.5 text-forest/55" />
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 mt-2 w-64 rounded-2xl border border-line bg-warm p-2 shadow-lg">
                  <div className="px-3 py-2"><p className="text-xs text-forest/55">Signed in as</p><p className="truncate text-sm font-semibold text-forest">{user?.email}</p></div>
                  <Link role="menuitem" to="/" className="block rounded-lg px-3 py-2 text-sm text-forest hover:bg-sage/50">View public site</Link>
                  <button role="menuitem" type="button" onClick={logOut} className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-clay hover:bg-clay/10">Log out</button>
                </div>)}
            </div>
          </header>
          <main className="mx-auto max-w-[88rem] p-4 lg:p-8"><Outlet context={{ attention, reloadAttention }} /></main>
        </div>
      </div>
    </ToastProvider>
  )
}
