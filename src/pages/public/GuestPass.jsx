import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { format } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { Qr } from '@/components/Mock'
import Brand from '@/components/Brand'
import { Page, Spin } from './PublicShell'

export default function GuestPass() {
  const { slug, token } = useParams()
  const [s, setS] = useState({ loading: true, pass: null })
  useEffect(() => { supabase.rpc('get_guest_pass', { p_slug: slug, p_token: token }).then(({ data }) => setS({ loading: false, pass: data })) }, [slug, token])
  if (s.loading) return <Spin />
  const p = s.pass
  return (
    <Page title="Your guest pass · EverAfter">
      <div className="mx-auto max-w-sm px-5 py-12 text-center">
        {!p ? <><h1 className="font-display text-3xl font-semibold text-forest">Pass not found</h1><p className="mt-2 text-forest/70">This pass link isn&rsquo;t valid, or QR passes aren&rsquo;t enabled for this wedding.</p></> : (
          <div className="rounded-2xl border border-gold/50 bg-warm p-7 shadow-xl">
            <div className="flex justify-center"><Brand /></div>
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-gold">Guest pass</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-forest">{p.guest_name}</h1>
            <p className="mt-1 text-sm text-forest/75">{p.couple_name}{p.wedding_date ? ` · ${format(new Date(`${p.wedding_date}T00:00:00`), 'MMM d, yyyy')}` : ''}</p>
            {p.venue && <p className="text-sm text-forest/60">{p.venue}</p>}
            <div className="mt-5 flex justify-center"><Qr value={`EA1:${p.token}`} className="h-52 w-52" /></div>
            <p className="mt-4 text-sm font-semibold text-forest">Admits {p.authorized_count} {p.authorized_count === 1 ? 'guest' : 'guests'}</p>
            <p className="mt-1 text-xs text-forest/55">Show this QR code at the entrance. Please don&rsquo;t share it.</p>
            <button type="button" onClick={() => window.print()} className="mt-5 rounded-md border border-line px-4 py-2 text-sm font-semibold text-forest hover:border-forest print:hidden">Print / save as PDF</button>
          </div>)}
      </div>
    </Page>
  )
}
