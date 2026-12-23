import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Qr } from '@/components/Mock'
import { Page, Spin, Unavailable, usePublicWedding } from './PublicShell'

const MEALS = ['No preference', 'Beef', 'Chicken', 'Fish', 'Pork', 'Vegetarian', 'Vegan', 'Kids meal']
const ERR = { rsvp_closed: 'RSVPs are not open for this wedding.', rsvp_deadline_passed: 'Sorry, the RSVP deadline has passed.', invalid_link: 'This personal RSVP link is not valid.', name_required: 'Please enter your name.', too_long: 'One of your answers is too long.', guest_limit_reached: 'This wedding has reached its guest limit. Please contact the couple.' }
const friendly = (m = '') => Object.entries(ERR).find(([k]) => m.includes(k))?.[1] ?? 'We couldn’t save your response. Please try again.'

export default function PublicRsvp() {
  const { slug } = useParams()
  const [params] = useSearchParams()
  const token = params.get('g') || ''
  const { loading, data, error } = usePublicWedding(slug)
  const [me, setMe] = useState(null)
  const [f, setF] = useState({ name: '', email: '', status: 'attending', count: 1, meal: '', dietary: '', message: '' })
  const [answers, setAnswers] = useState({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [done, setDone] = useState(null)

  useEffect(() => {
    if (!token) return
    supabase.rpc('get_my_rsvp', { p_slug: slug, p_guest_token: token }).then(({ data: g }) => { if (g) { setMe(g); setF((x) => ({ ...x, status: g.rsvp_status === 'declined' ? 'declined' : 'attending', count: g.attending_count || 1, meal: g.meal_preference ?? '', dietary: g.dietary ?? '', message: g.rsvp_message ?? '' })) } })
  }, [slug, token])

  if (loading) return <Spin />
  if (!data) return <Unavailable error={error} />
  const maxParty = me ? 1 + me.plus_ones_allowed : data.open_party_max
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault(); setErr(null)
    if (!token && f.name.trim().length < 2) return setErr('Please enter your name.')
    const missing = data.questions.find((q) => q.required && f.status === 'attending' && !(answers[q.id] ?? '').trim())
    if (missing) return setErr(`Please answer: ${missing.question}`)
    setBusy(true)
    const { data: r, error: er } = await supabase.rpc('submit_rsvp', { p_slug: slug, p_guest_token: token || null, p_name: f.name, p_email: f.email, p_status: f.status, p_count: Number(f.count), p_meal: f.meal === 'No preference' ? '' : f.meal, p_dietary: f.dietary, p_message: f.message, p_answers: Object.fromEntries(data.questions.map((q) => [q.question, answers[q.id] ?? ''])) })
    setBusy(false)
    if (er) return setErr(friendly(er.message))
    setDone(r)
  }

  const inputCls = 'mt-1 w-full rounded-md border border-line bg-warm px-3 py-2.5 text-sm text-forest focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30'
  return (
    <Page title={`RSVP · ${data.couple_name}`}>
      <div className="mx-auto max-w-md px-5 py-12">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.3em] text-gold">RSVP</p>
        <h1 className="mt-2 text-center font-display text-4xl font-semibold text-forest">{data.couple_name}</h1>
        {done ? (
          <div className="mt-8 rounded-2xl border border-line bg-warm p-7 text-center" role="status">
            <h2 className="font-display text-2xl font-semibold text-forest">{done.status === 'attending' ? 'Thank you — see you there!' : 'Thank you for letting us know.'}</h2>
            {done.status === 'attending' && <p className="mt-2 text-sm text-forest/75">We have you down for {done.count}.</p>}
            {done.pass_token && <div className="mt-5"><p className="text-sm text-forest/75">Your personal QR pass for the wedding day:</p><div className="mt-3 flex justify-center"><Qr value={`EA1:${done.pass_token}`} className="h-40 w-40" /></div><Link to={`/w/${slug}/guest-pass/${done.pass_token}`} className="mt-3 inline-block text-sm font-semibold text-forest underline">Open and save my pass</Link></div>}
            <Link to={`/w/${slug}`} className="mt-5 inline-block text-sm text-forest/70 underline">Back to the invitation</Link>
          </div>
        ) : !data.rsvp_open ? (
          <p className="mt-8 rounded-xl border border-line bg-warm p-6 text-center text-forest/80">RSVPs are currently closed{data.rsvp_deadline ? ' (the deadline has passed)' : ''}.</p>
        ) : (
          <form onSubmit={submit} noValidate className="mt-8 space-y-4 rounded-2xl border border-line bg-warm p-6">
            {me ? <p className="text-center text-forest">Hello, <b>{me.first_name}</b>! Will you join us?</p> : <>
              <div><label htmlFor="name" className="text-sm font-medium text-forest">Your full name</label><input id="name" value={f.name} onChange={set('name')} className={inputCls} autoComplete="name" maxLength={120} /></div>
              <div><label htmlFor="email" className="text-sm font-medium text-forest">Email (optional)</label><input id="email" type="email" value={f.email} onChange={set('email')} className={inputCls} autoComplete="email" maxLength={200} /></div></>}
            <fieldset className="grid grid-cols-2 gap-2"><legend className="sr-only">Will you attend?</legend>
              {[['attending', 'Joyfully accept'], ['declined', 'Regretfully decline']].map(([k, l]) => <button key={k} type="button" aria-pressed={f.status === k} onClick={() => setF((x) => ({ ...x, status: k }))} className={`rounded-md border px-3 py-3 text-sm font-semibold ${f.status === k ? 'border-forest bg-forest text-warm' : 'border-line text-forest'}`}>{l}</button>)}</fieldset>
            {f.status === 'attending' && <>
              {maxParty > 1 && <div><label htmlFor="count" className="text-sm font-medium text-forest">Number attending (including you)</label><select id="count" value={f.count} onChange={set('count')} className={inputCls}>{Array.from({ length: maxParty }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></div>}
              {data.meals && <div><label htmlFor="meal" className="text-sm font-medium text-forest">Meal preference</label><select id="meal" value={f.meal} onChange={set('meal')} className={inputCls}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select></div>}
              <div><label htmlFor="diet" className="text-sm font-medium text-forest">Dietary requirements</label><input id="diet" value={f.dietary} onChange={set('dietary')} className={inputCls} maxLength={300} placeholder="Allergies, restrictions…" /></div>
              {data.questions.map((q) => <div key={q.id}><label htmlFor={`q${q.id}`} className="text-sm font-medium text-forest">{q.question}{q.required && ' *'}</label><input id={`q${q.id}`} value={answers[q.id] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} className={inputCls} maxLength={300} /></div>)}</>}
            <div><label htmlFor="msg" className="text-sm font-medium text-forest">Message for the couple</label><textarea id="msg" rows={3} value={f.message} onChange={set('message')} className={inputCls} maxLength={1000} /></div>
            {err && <p role="alert" className="rounded-md border border-clay/30 bg-clay/5 px-3 py-2 text-sm text-forest">{err}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-md bg-forest px-5 py-3 text-sm font-semibold text-warm hover:bg-deep disabled:opacity-60">{busy ? 'Sending…' : 'Send RSVP'}</button>
            {data.rsvp_deadline && <p className="text-center text-xs text-forest/60">Please reply by {new Date(data.rsvp_deadline).toLocaleDateString()}.</p>}
          </form>
        )}
      </div>
    </Page>
  )
}
