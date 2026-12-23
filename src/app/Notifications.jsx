import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import useSession from '@/lib/useSession'
import { dateTimeFmt } from '@/admin/fmt'

/** In-app notifications (new RSVPs etc.). Rows are written by the database; users can only read/mark their own. */
export default function Notifications() {
  const { user } = useSession()
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const load = async () => { const { data } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(20); setItems(data ?? []) }
  useEffect(() => { if (!user) return; load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const h = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [])
  const unread = items.filter((n) => !n.read_at).length
  const markAll = async () => { await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null); load() }
  return (
    <div className="relative" ref={box}>
      <button type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="relative rounded-full border border-line bg-warm p-2 text-forest hover:border-forest">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
        {unread > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-clay px-1 text-[10px] font-bold text-warm">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[85vw] rounded-xl border border-line bg-warm shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5"><p className="text-sm font-semibold text-forest">Notifications</p>{unread > 0 && <button type="button" onClick={markAll} className="text-xs underline">Mark all read</button>}</div>
          <ul className="max-h-80 overflow-y-auto">{items.length ? items.map((n) => (
            <li key={n.id} className={`border-b border-line/60 px-4 py-2.5 text-sm ${n.read_at ? 'text-forest/60' : 'bg-sage/30 text-forest'}`}><p className="font-medium">{n.title}</p>{n.body && <p className="line-clamp-2 text-xs">{n.body}</p>}<p className="mt-0.5 text-[11px] text-forest/50">{dateTimeFmt(n.created_at)}</p></li>)) : <li className="px-4 py-6 text-center text-sm text-forest/60">Nothing new yet. RSVPs will show up here.</li>}</ul>
        </div>)}
    </div>
  )
}
