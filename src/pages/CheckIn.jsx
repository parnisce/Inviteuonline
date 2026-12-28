import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Brand from '@/components/Brand'
import { supabase } from '@/lib/supabase'
import { signOut } from '@/lib/auth'
import { useSeo } from '@/lib/useSeo'

const parseToken = (raw) => { const m = String(raw).trim().match(/^EA1:([a-f0-9]{32})$/i) ?? String(raw).trim().match(/^([a-f0-9]{32})$/i); return m ? m[1].toLowerCase() : null }

/** Mobile-first QR check-in. Authorization + duplicate prevention happen in lookup_pass / check_in_guest (database). */
export default function CheckIn() {
  useSeo({ title: 'Check-in · EverAfter' })
  const navigate = useNavigate()
  const [pass, setPass] = useState(null)
  const [token, setToken] = useState(null)
  const [count, setCount] = useState(1)
  const [msg, setMsg] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [manual, setManual] = useState('')
  const scanner = useRef(null)

  const stop = useCallback(async () => { try { if (scanner.current?.isScanning) await scanner.current.stop() } catch { /* already stopped */ } setScanning(false) }, [])
  useEffect(() => () => { stop() }, [stop])

  const lookup = useCallback(async (raw) => {
    const t = parseToken(raw)
    if (!t) return setMsg({ bad: true, t: 'That isn’t an EverAfter guest pass.' })
    const { data, error } = await supabase.rpc('lookup_pass', { p_token: t })
    if (error) return setMsg({ bad: true, t: /forbidden|42501/.test(error.message) ? 'You’re not authorised to check in guests for this wedding, or check-in isn’t in the plan.' : error.message })
    if (data.result !== 'found') return setMsg({ bad: true, t: 'Pass not recognised.' })
    setMsg(null); setToken(t); setPass(data); setCount(Math.max(1, Math.min(1, data.remaining)))
  }, [])

  const start = async () => {
    setMsg(null)
    try {
      const { Html5Qrcode } = await import('html5-qrcode')
      scanner.current = new Html5Qrcode('qr-reader')
      setScanning(true)
      await scanner.current.start({ facingMode: 'environment' }, { fps: 10, qrbox: 240 }, async (text) => { await stop(); lookup(text) }, () => {})
    } catch { setScanning(false); setMsg({ bad: true, t: 'Camera unavailable. Allow camera access, or enter the pass code below.' }) }
  }
  const confirm = async () => {
    const { data, error } = await supabase.rpc('check_in_guest', { p_token: token, p_count: count })
    if (error) return setMsg({ bad: true, t: error.message })
    if (data.result === 'ok') { setMsg({ t: `${data.guest_name} checked in. ${data.checked_in} of ${data.authorized} arrived.` }); setPass(null) }
    else setMsg({ bad: true, t: `Already checked in — ${data.checked_in} of ${data.authorized} have arrived; ${data.remaining} remaining.` })
  }
  return (
    <main className="min-h-screen bg-ivory px-4 py-6">
      <div className="mx-auto max-w-md">
        <div className="flex items-center justify-between"><Brand /><div className="flex gap-3 text-sm"><Link to="/go" className="text-forest/70 underline">Home</Link><button type="button" className="text-forest/70 underline" onClick={async () => { await signOut(); navigate('/login', { replace: true }) }}>Log out</button></div></div>
        <h1 className="mt-6 text-center font-display text-3xl font-semibold text-forest">Guest check-in</h1>
        {msg && <p role={msg.bad ? 'alert' : 'status'} className={`mt-4 rounded-lg border px-4 py-3 text-sm font-medium text-forest ${msg.bad ? 'border-clay/40 bg-clay/10' : 'border-forest/20 bg-sage'}`}>{msg.t}</p>}
        {pass ? (
          <div className="mt-5 rounded-2xl border border-line bg-warm p-6 text-center">
            <p className="font-display text-3xl font-semibold text-forest">{pass.guest_name}</p>
            {pass.group && <p className="text-sm text-forest/65">{pass.group}</p>}
            <dl className="mt-4 grid grid-cols-3 gap-2 text-sm"><div className="rounded-md bg-sage/50 p-2"><dt className="text-xs text-forest/60">Authorised</dt><dd className="text-xl font-semibold">{pass.authorized}</dd></div><div className="rounded-md bg-sage/50 p-2"><dt className="text-xs text-forest/60">Checked in</dt><dd className="text-xl font-semibold">{pass.checked_in}</dd></div><div className="rounded-md bg-sage/50 p-2"><dt className="text-xs text-forest/60">Remaining</dt><dd className="text-xl font-semibold">{pass.remaining}</dd></div></dl>
            {pass.remaining > 0 ? <>
              <div className="mt-4 flex items-center justify-center gap-4"><button type="button" aria-label="Fewer" onClick={() => setCount((c) => Math.max(1, c - 1))} className="h-11 w-11 rounded-full border border-line text-xl">−</button><span className="w-10 text-3xl font-semibold">{count}</span><button type="button" aria-label="More" onClick={() => setCount((c) => Math.min(pass.remaining, c + 1))} className="h-11 w-11 rounded-full border border-line text-xl">+</button></div>
              <button type="button" onClick={confirm} className="mt-4 w-full rounded-md bg-forest px-5 py-4 text-base font-semibold text-warm">Check in {count}</button></>
              : <p className="mt-4 rounded-md bg-gold/20 px-3 py-3 font-semibold text-forest">Everyone on this pass has already arrived.</p>}
            <button type="button" onClick={() => setPass(null)} className="mt-3 text-sm text-forest/70 underline">Cancel</button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div id="qr-reader" className={`overflow-hidden rounded-2xl border border-line bg-warm ${scanning ? '' : 'hidden'}`} />
            {scanning ? <button type="button" onClick={stop} className="w-full rounded-md border border-line px-5 py-3 text-sm font-semibold text-forest">Stop camera</button> : <button type="button" onClick={start} className="w-full rounded-md bg-forest px-5 py-4 text-base font-semibold text-warm">Scan guest QR code</button>}
            <form onSubmit={(e) => { e.preventDefault(); lookup(manual); setManual('') }} className="rounded-xl border border-line bg-warm p-4"><label htmlFor="code" className="text-sm font-medium text-forest">Or enter the pass code</label><div className="mt-2 flex gap-2"><input id="code" value={manual} onChange={(e) => setManual(e.target.value)} className="min-w-0 flex-1 rounded-md border border-line px-3 py-2 text-sm" placeholder="EA1:…" autoComplete="off" /><button className="rounded-md border border-forest px-4 py-2 text-sm font-semibold text-forest">Look up</button></div></form>
          </div>)}
      </div>
    </main>
  )
}
