import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Brand from '@/components/Brand'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Card, Empty, ErrorBox, Loading } from '@/admin/ui'
import { signOut } from '@/lib/auth'
import { dateFmt } from '@/admin/fmt'

/** Coordinator workspace: the weddings they've been invited to (read access enforced by RLS). */
export default function Coordinator() {
  const navigate = useNavigate()
  useEffect(() => { document.title = 'Coordinator · EverAfter' }, [])
  const { data, error, loading, reload } = useAsync(async () => {
    const m = unwrap(await supabase.from('wedding_members').select('wedding:weddings(id,couple_name,wedding_date,venue)').eq('role', 'coordinator'))
    return Promise.all(m.filter((x) => x.wedding).map(async ({ wedding }) => {
      const [ev, g] = await Promise.all([supabase.from('timeline_events').select('*').eq('wedding_id', wedding.id).order('start_time'), supabase.from('guests').select('id', { count: 'exact', head: true }).eq('wedding_id', wedding.id)])
      return { wedding, events: ev.data ?? [], guests: g.count ?? 0 }
    }))
  }, [])
  return (
    <main className="min-h-screen bg-ivory px-5 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between"><Brand /><div className="flex gap-3 text-sm"><Link to="/checkin" className="underline">Check-in</Link><button type="button" className="underline" onClick={async () => { await signOut(); navigate('/login', { replace: true }) }}>Log out</button></div></div>
        <h1 className="mt-8 font-display text-4xl font-semibold text-forest">Coordinator workspace</h1>
        <div className="mt-6 space-y-5">{loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : !data.length ? <Empty>You haven&rsquo;t been added to a wedding yet. Ask the couple to add you under Team Members.</Empty> : data.map(({ wedding, events, guests }) => (
          <Card key={wedding.id} title={`${wedding.couple_name} · ${dateFmt(wedding.wedding_date)}`}><p className="text-sm text-forest/70">{wedding.venue || 'Venue TBD'} · {guests} guest entries</p>
            {events.length ? <ol className="mt-3 divide-y divide-line text-sm">{events.map((e) => <li key={e.id} className="flex gap-4 py-2"><b className="w-14 shrink-0">{String(e.start_time).slice(0, 5)}</b><span>{e.title}{e.location ? ` — ${e.location}` : ''}</span></li>)}</ol> : <p className="mt-3 text-sm text-forest/60">No timeline events yet.</p>}</Card>))}</div>
      </div>
    </main>
  )
}
