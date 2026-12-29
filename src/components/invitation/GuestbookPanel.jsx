import { prepareImage } from '@/lib/image'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { callFunction } from '@/lib/fn'
import Turnstile, { TURNSTILE_KEY, CAPTCHA_NEEDED } from '@/components/auth/Turnstile'
import { onColor } from '@/components/invitation/TemplateArt'

/** Guestbook: sign it, optionally share a photo, and read earlier messages. `preview` never calls the database. */
export default function GuestbookPanel({ slug, data, accent = '#102F26', preview = false }) {
  const [msgs, setMsgs] = useState(preview ? [{ name: 'Maria', message: 'Congratulations, you two! Wishing you a lifetime of happiness.' }, { name: 'Lolo Ben', message: 'So proud of you both. See you at the wedding!' }] : [])
  const [f, setF] = useState({ name: '', message: '' })
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(false)
  const [captcha, setCaptcha] = useState(null)
  const [captchaRun, setCaptchaRun] = useState(0)
  const load = useCallback(() => supabase.rpc('list_guestbook', { p_slug: slug }).then(({ data: d }) => setMsgs(d ?? [])), [slug])
  useEffect(() => { if (!preview) load() }, [preview, load])
  const inputCls = 'mt-1 w-full rounded-md border border-line bg-warm px-3 py-2.5 text-sm text-forest focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30'
  const btn = { background: accent, color: onColor(accent) }

  const post = async (e) => {
    e.preventDefault(); setNote(null)
    if (f.name.trim().length < 1 || f.message.trim().length < 1) return setNote({ bad: true, t: 'Please add your name and a message.' })
    if (preview) { setMsgs((m) => [{ name: f.name, message: f.message }, ...m]); setF({ name: '', message: '' }); return setNote({ t: 'Preview only. Nothing was saved.' }) }
    setBusy(true)
    const { error: er } = await supabase.rpc('post_guestbook', { p_slug: slug, p_name: f.name, p_message: f.message })
    setBusy(false)
    if (er) return setNote({ bad: true, t: er.message?.includes('rate_limited') ? 'Too many attempts. Please wait a minute.' : 'We couldn’t post your message. Please check both fields.' })
    setF({ name: '', message: '' }); setNote({ t: 'Thank you! Your message was added.' }); load()
  }
  const upload = async (file) => {
    setNote(null)
    if (!file) return
    if (preview) return setNote({ t: 'Preview only. Nothing was uploaded.' })
    if (file.size > 25 * 1048576) return setNote({ bad: true, t: 'That photo is too large (limit 25 MB).' })
    if (TURNSTILE_KEY && !captcha) return setNote({ bad: true, t: CAPTCHA_NEEDED })
    let img
    try { img = await prepareImage(file) } catch (err) { return setNote({ bad: true, t: err.message }) }
    // Ask for a one-time upload slot first. The server checks the security check, rate-limits this, and the storage rule only accepts that exact file name.
    const { data: slot, error: slotErr } = await callFunction('guest-photo-slot', { slug, token: captcha })
    if (TURNSTILE_KEY) { setCaptcha(null); setCaptchaRun((n) => n + 1) }   // a token works once
    const path = slot?.path
    if (slotErr || !path) {
      const m = String(slotErr ?? '')
      return setNote({ bad: true, t: m.includes('rate_limited') ? 'Too many photos right now. Please try again in a little while.' : m.includes('photos_full') ? 'This album is full, so no more photos can be added.' : m.includes('captcha') ? 'The security check did not pass. Please complete it again and retry.' : 'Photo sharing is closed for this wedding.' })
    }
    const { error: up } = await supabase.storage.from('wedding-media').upload(path, img.blob, { contentType: img.type })
    if (up) return setNote({ bad: true, t: 'We couldn’t upload that photo. Please try again.' })
    const { error: reg } = await supabase.rpc('register_guest_photo', { p_slug: slug, p_path: path, p_name: f.name })
    setNote(reg ? { bad: true, t: 'Upload failed. Please try again.' } : { t: 'Thank you! Your photo was shared with the couple.' })
  }

  return (
    <div className="mt-5">
      {data.guestbook ? (
        <form onSubmit={post} noValidate className="space-y-3">
          <div><label htmlFor="gb-name" className="text-sm font-medium">Your name</label><input id="gb-name" value={f.name} maxLength={80} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} className={inputCls} autoComplete="name" /></div>
          <div><label htmlFor="gb-msg" className="text-sm font-medium">Your message</label><textarea id="gb-msg" rows={3} maxLength={1000} value={f.message} onChange={(e) => setF((x) => ({ ...x, message: e.target.value }))} className={inputCls} placeholder="Write a wish for the couple…" /></div>
          <button disabled={busy} className="w-full rounded-full px-5 py-3 text-sm font-semibold transition hover:opacity-90 disabled:opacity-60" style={btn}>{busy ? 'Posting…' : 'Sign the guestbook'}</button>
        </form>) : <p className="text-center text-forest/70">The guestbook isn&rsquo;t open for this wedding.</p>}
      {data.photos && <div className="mt-5 rounded-xl border border-line bg-warm p-4"><p className="text-sm font-semibold">Share a photo</p><p className="mt-0.5 text-xs text-forest/60">Add your name above (optional), then choose an image (max 5 MB).</p><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Upload a photo" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-sage file:px-3 file:py-2 file:font-semibold" />{!preview && <Turnstile className="mt-3" onToken={setCaptcha} resetKey={captchaRun} onProblem={() => setNote({ bad: true, t: 'The security check could not load. Turn off any content blocker for this site, or try another browser.' })} />}</div>}
      {note?.t && <p role="status" className={`mt-4 rounded-md border px-3 py-2 text-sm ${note.bad ? 'border-clay/30 bg-clay/5' : 'border-forest/20 bg-sage/60'}`}>{note.t}</p>}
      {data.guestbook && msgs.length > 0 && <ul className="mt-5 max-h-56 space-y-2.5 overflow-y-auto pr-1">{msgs.map((m, i) => <li key={i} className="rounded-xl border border-line bg-warm p-3.5"><p className="whitespace-pre-line text-sm">{m.message}</p><p className="mt-1.5 text-xs font-semibold text-forest/60">— {m.name}</p></li>)}</ul>}
    </div>
  )
}
