import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Qr } from '@/components/Mock'
import { onColor } from '@/components/invitation/TemplateArt'

const MEALS = ['No preference', 'Beef', 'Chicken', 'Fish', 'Pork', 'Vegetarian', 'Vegan', 'Kids meal']
const ERR = { rsvp_closed: 'RSVPs are not open for this wedding.', rsvp_deadline_passed: 'Sorry, the RSVP deadline has passed.', invalid_link: 'This personal RSVP link is not valid.', name_required: 'Please enter your name.', too_long: 'One of your answers is too long.', guest_limit_reached: 'This wedding has reached its guest limit. Please contact the couple.', rate_limited: 'Too many attempts. Please wait a minute and try again.' }
const friendly = (m = '') => Object.entries(ERR).find(([k]) => m.includes(k))?.[1] ?? 'We couldn’t save your response. Please try again.'

/** The RSVP form, used both in the invitation popup and on the standalone /rsvp page. `preview` never calls the database. */
export default function RsvpForm({ slug, data, token = '', accent = '#102F26', preview = false, onClose }) {
  const [me, setMe] = useState(null)
  const [f, setF] = useState({ name: '', email: '', status: 'attending', count: 1, meal: '', dietary: '', message: '' })
  const [answers, setAnswers] = useState({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [done, setDone] = useState(null)

  useEffect(() => {
    if (!token || preview) return
    supabase.rpc('get_my_rsvp', { p_slug: slug, p_guest_token: token }).then(({ data: g }) => { if (g) { setMe(g); setF((x) => ({ ...x, status: g.rsvp_status === 'declined' ? 'declined' : 'attending', count: g.attending_count || 1, meal: g.meal_preference ?? '', dietary: g.dietary ?? '', message: g.rsvp_message ?? '' })) } })
  }, [slug, token, preview])

  const questions = data.questions ?? []
  const maxParty = me ? 1 + me.plus_ones_allowed : data.open_party_max || 1
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const inputCls = 'mt-1 w-full rounded-md border border-line bg-warm px-3 py-2.5 text-sm text-forest focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30'
  const btn = { background: accent, color: onColor(accent) }

  const submit = async (e) => {
    e.preventDefault(); setErr(null)
    if (!token && f.name.trim().length < 2) return setErr('Please enter your name.')
    const missing = questions.find((q) => q.required && f.status === 'attending' && !(answers[q.id] ?? '').trim())
    if (missing) return setErr(`Please answer: ${missing.question}`)
    if (preview) return setDone({ status: f.status, count: Number(f.count), preview: true })
    setBusy(true)
    const { data: r, error: er } = await supabase.rpc('submit_rsvp', { p_slug: slug, p_guest_token: token || null, p_name: f.name, p_email: f.email, p_status: f.status, p_count: Number(f.count), p_meal: f.meal === 'No preference' ? '' : f.meal, p_dietary: f.dietary, p_message: f.message, p_answers: Object.fromEntries(questions.map((q) => [q.question, answers[q.id] ?? ''])) })
    setBusy(false)
    if (er) return setErr(friendly(er.message))
    setDone(r)
  }

  if (done) return (
    <div className="mt-6 text-center" role="status">
      <p className="text-4xl" aria-hidden="true">{done.status === 'attending' ? '🥂' : '💌'}</p>
      <h3 className="mt-2 font-display text-2xl font-semibold">{done.status === 'attending' ? 'Thank you — see you there!' : 'Thank you for letting us know.'}</h3>
      {done.status === 'attending' && <p className="mt-2 text-sm text-forest/75">We have you down for {done.count}.</p>}
      {done.preview && <p className="mt-3 rounded-md bg-sage/60 px-3 py-2 text-xs text-forest/80">Preview only. Nothing was saved.</p>}
      {done.pass_token && <div className="mt-5"><p className="text-sm text-forest/75">Your personal QR pass for the wedding day:</p><div className="mt-3 flex justify-center"><Qr value={`EA1:${done.pass_token}`} className="h-40 w-40" /></div><Link to={`/w/${slug}/guest-pass/${done.pass_token}`} className="mt-3 inline-block text-sm font-semibold underline">Open and save my pass</Link></div>}
      {onClose && <button type="button" onClick={onClose} className="mt-6 rounded-full px-7 py-2.5 text-sm font-semibold" style={btn}>Close</button>}
    </div>
  )
  if (!data.rsvp_open) return <p className="mt-6 rounded-xl border border-line bg-warm p-5 text-center text-forest/80">RSVPs are currently closed{data.rsvp_deadline ? ' (the deadline has passed)' : ''}.</p>

  return (
    <form onSubmit={submit} noValidate className="mt-5 space-y-4">
      {data.rsvp_deadline && <p className="text-center text-xs text-forest/60">Kindly reply by {new Date(data.rsvp_deadline).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}.</p>}
      {me ? <p className="text-center">Hello, <b>{me.first_name}</b>! Will you join us?</p> : <>
        <div><label htmlFor="rf-name" className="text-sm font-medium">Your full name</label><input id="rf-name" value={f.name} onChange={set('name')} className={inputCls} autoComplete="name" maxLength={120} /></div>
        <div><label htmlFor="rf-email" className="text-sm font-medium">Email (optional)</label><input id="rf-email" type="email" value={f.email} onChange={set('email')} className={inputCls} autoComplete="email" maxLength={200} /></div></>}
      <fieldset className="grid grid-cols-2 gap-2"><legend className="sr-only">Will you attend?</legend>
        {[['attending', 'Joyfully accept'], ['declined', 'Regretfully decline']].map(([k, l]) => <button key={k} type="button" aria-pressed={f.status === k} onClick={() => setF((x) => ({ ...x, status: k }))} className={`rounded-md border px-3 py-3 text-sm font-semibold transition ${f.status === k ? 'border-transparent' : 'border-line bg-warm'}`} style={f.status === k ? btn : undefined}>{l}</button>)}</fieldset>
      {f.status === 'attending' && <>
        {maxParty > 1 && <div><label htmlFor="rf-count" className="text-sm font-medium">Number attending (including you)</label><select id="rf-count" value={f.count} onChange={set('count')} className={inputCls}>{Array.from({ length: maxParty }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></div>}
        {data.meals && <div><label htmlFor="rf-meal" className="text-sm font-medium">Meal preference</label><select id="rf-meal" value={f.meal} onChange={set('meal')} className={inputCls}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select></div>}
        <div><label htmlFor="rf-diet" className="text-sm font-medium">Dietary requirements</label><input id="rf-diet" value={f.dietary} onChange={set('dietary')} className={inputCls} maxLength={300} placeholder="Allergies, restrictions…" /></div>
        {questions.map((q) => <div key={q.id}><label htmlFor={`rf-q${q.id}`} className="text-sm font-medium">{q.question}{q.required && ' *'}</label><input id={`rf-q${q.id}`} value={answers[q.id] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} className={inputCls} maxLength={300} /></div>)}</>}
      <div><label htmlFor="rf-msg" className="text-sm font-medium">Message for the couple</label><textarea id="rf-msg" rows={3} value={f.message} onChange={set('message')} className={inputCls} maxLength={1000} /></div>
      {err && <p role="alert" className="rounded-md border border-clay/30 bg-clay/5 px-3 py-2 text-sm">{err}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-full px-5 py-3 text-sm font-semibold transition hover:opacity-90 disabled:opacity-60" style={btn}>{busy ? 'Sending…' : 'Send RSVP'}</button>
    </form>
  )
}
