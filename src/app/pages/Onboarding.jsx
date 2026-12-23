import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Brand from '@/components/Brand'
import Field from '@/components/auth/Field'
import { Banner, SubmitButton } from '@/components/auth/ui'
import { supabase } from '@/lib/supabase'
import { usePlans } from '@/components/landing/Pricing'
import { peso } from '@/admin/fmt'
import { useWedding } from '../WeddingContext'

const STEPS = ['Couple', 'Wedding', 'Date & venue', 'Style', 'Guests', 'Budget', 'Plan', 'Create']
const CEREMONY = ['Church', 'Garden', 'Beach', 'Civil', 'Destination', 'Other']
const STYLE = ['Classic', 'Romantic', 'Modern', 'Rustic', 'Botanical', 'Luxury']

export default function Onboarding() {
  const navigate = useNavigate()
  const { reload } = useWedding()
  const { plans, loading: plansLoading, error: plansError } = usePlans()
  const [step, setStep] = useState(0)
  const [v, setV] = useState({ one: '', two: '', ceremony: 'Garden', date: '', venue: '', style: 'Romantic', guests: '100', budget: '', plan: '', billing: 'monthly' })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { document.title = 'Set up your wedding · EverAfter' }, [])
  useEffect(() => { if (!v.plan && plans.length) setV((x) => ({ ...x, plan: (plans.find((p) => p.is_recommended) ?? plans[0]).id })) }, [plans, v.plan])
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }))

  const validate = () => {
    if (step === 0 && (!v.one.trim() || !v.two.trim())) return 'Please enter both names.'
    if (step === 2 && v.date && new Date(v.date) < new Date(new Date().toDateString())) return 'The wedding date should be in the future.'
    if (step === 4 && !(Number(v.guests) >= 1 && Number(v.guests) <= 5000)) return 'Enter an estimated guest count (1–5000).'
    if (step === 5 && v.budget !== '' && Number(v.budget) < 0) return 'Budget cannot be negative.'
    if (step === 6 && !v.plan) return 'Choose a plan.'
    return null
  }
  const next = () => { const e = validate(); setErr(e); if (!e) setStep((s) => s + 1) }
  const create = async () => {
    setBusy(true); setErr(null)
    const { error } = await supabase.rpc('create_wedding', { p_partner_one: v.one, p_partner_two: v.two, p_wedding_date: v.date || null, p_venue: v.venue, p_style: `${v.ceremony} ceremony · ${v.style}`, p_guests: Number(v.guests) || null, p_budget: Number(v.budget) || 0, p_plan_id: v.plan, p_billing: v.billing })
    if (error) { setBusy(false); setErr(/workspace_exists/.test(error.message) ? 'You already have a workspace.' : error.message); return }
    await reload(); navigate('/app', { replace: true })
  }
  const choice = (k, opts) => <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{opts.map((o) => <button key={o} type="button" aria-pressed={v[k] === o} onClick={() => setV((x) => ({ ...x, [k]: o }))} className={`rounded-md border px-3 py-3 text-sm font-semibold ${v[k] === o ? 'border-forest bg-forest text-warm' : 'border-line bg-warm text-forest hover:border-forest'}`}>{o}</button>)}</div>
  const plan = plans.find((p) => p.id === v.plan)

  return (
    <main className="min-h-screen bg-ivory px-5 py-10">
      <div className="mx-auto max-w-xl">
        <div className="flex justify-center"><Brand /></div>
        <ol className="mt-8 flex justify-center gap-1.5" aria-label="Progress">{STEPS.map((s, i) => <li key={s} aria-current={i === step ? 'step' : undefined} className={`h-1.5 w-8 rounded-full ${i <= step ? 'bg-forest' : 'bg-line'}`} title={s} />)}</ol>
        <p className="mt-3 text-center text-xs font-semibold uppercase tracking-[0.3em] text-gold">Step {step + 1} of {STEPS.length} · {STEPS[step]}</p>
        <div className="mt-6 rounded-2xl border border-line bg-warm p-7">
          {step === 0 && <><h1 className="font-display text-3xl font-semibold text-forest">Who&rsquo;s getting married?</h1><div className="mt-5 space-y-4"><Field id="one" label="First partner's name" value={v.one} onChange={set('one')} autoComplete="off" /><Field id="two" label="Second partner's name" value={v.two} onChange={set('two')} autoComplete="off" /></div></>}
          {step === 1 && <><h1 className="font-display text-3xl font-semibold text-forest">What kind of ceremony?</h1><div className="mt-5">{choice('ceremony', CEREMONY)}</div></>}
          {step === 2 && <><h1 className="font-display text-3xl font-semibold text-forest">When and where?</h1><p className="mt-1 text-sm text-forest/65">Not decided yet? You can leave these blank.</p><div className="mt-5 space-y-4"><Field id="date" label="Wedding date" type="date" value={v.date} onChange={set('date')} /><Field id="venue" label="Venue" value={v.venue} onChange={set('venue')} placeholder="e.g. The Garden Pavilion, Antipolo" /></div></>}
          {step === 3 && <><h1 className="font-display text-3xl font-semibold text-forest">Your wedding style</h1><div className="mt-5">{choice('style', STYLE)}</div></>}
          {step === 4 && <><h1 className="font-display text-3xl font-semibold text-forest">How many guests?</h1><div className="mt-5"><Field id="guests" label="Estimated guest count" type="number" value={v.guests} onChange={set('guests')} /></div></>}
          {step === 5 && <><h1 className="font-display text-3xl font-semibold text-forest">Your budget</h1><p className="mt-1 text-sm text-forest/65">We&rsquo;ll split it across starter categories you can edit.</p><div className="mt-5"><Field id="budget" label="Total budget (PHP)" type="number" value={v.budget} onChange={set('budget')} placeholder="e.g. 850000" /></div></>}
          {step === 6 && <><h1 className="font-display text-3xl font-semibold text-forest">Choose your plan</h1><p className="mt-1 text-sm text-forest/65">Start with a free trial. You can change plans later.</p>
            <div className="mt-5 space-y-3">{plansLoading ? <p className="text-sm">Loading plans…</p> : plansError ? <Banner>Plans are unavailable right now.</Banner> : plans.map((p) => (
              <button key={p.id} type="button" aria-pressed={v.plan === p.id} onClick={() => setV((x) => ({ ...x, plan: p.id }))} className={`w-full rounded-lg border p-4 text-left ${v.plan === p.id ? 'border-forest bg-sage/50' : 'border-line hover:border-forest'}`}>
                <span className="flex items-center justify-between"><span className="font-display text-xl font-semibold text-forest">{p.name}{p.is_recommended && <span className="ml-2 rounded-full bg-gold px-2 py-0.5 align-middle text-[0.6rem] font-bold uppercase text-deep">Recommended</span>}</span><span className="font-semibold text-forest">{peso(v.billing === 'annual' ? p.annual_price : p.monthly_price)}/{v.billing === 'annual' ? 'yr' : 'mo'}</span></span>
                <span className="mt-1 block text-sm text-forest/70">{p.tagline}</span></button>))}</div>
            <div className="mt-4 inline-flex rounded-full border border-line p-1 text-sm font-semibold">{['monthly', 'annual'].map((b) => <button key={b} type="button" aria-pressed={v.billing === b} onClick={() => setV((x) => ({ ...x, billing: b }))} className={`rounded-full px-4 py-1.5 capitalize ${v.billing === b ? 'bg-forest text-warm' : 'text-forest'}`}>{b}</button>)}</div></>}
          {step === 7 && <><h1 className="font-display text-3xl font-semibold text-forest">Ready to create your workspace</h1>
            <dl className="mt-5 space-y-2 text-sm text-forest"><div className="flex justify-between"><dt className="text-forest/60">Couple</dt><dd className="font-semibold">{v.one} &amp; {v.two}</dd></div><div className="flex justify-between"><dt className="text-forest/60">Date</dt><dd>{v.date || 'To be decided'}</dd></div><div className="flex justify-between"><dt className="text-forest/60">Venue</dt><dd>{v.venue || 'To be decided'}</dd></div><div className="flex justify-between"><dt className="text-forest/60">Style</dt><dd>{v.ceremony} · {v.style}</dd></div><div className="flex justify-between"><dt className="text-forest/60">Guests / budget</dt><dd>{v.guests} / {peso(v.budget || 0)}</dd></div><div className="flex justify-between"><dt className="text-forest/60">Plan</dt><dd className="capitalize">{plan?.name} · {v.billing} trial</dd></div></dl>
            <p className="mt-4 text-xs text-forest/60">We&rsquo;ll create your starter checklist and budget categories. No payment is taken now.</p></>}
          {err && <div className="mt-4"><Banner>{err}</Banner></div>}
          <div className="mt-7 flex justify-between gap-3">
            <button type="button" disabled={step === 0 || busy} onClick={() => { setErr(null); setStep((s) => s - 1) }} className="rounded-md border border-line px-5 py-2.5 text-sm font-semibold text-forest disabled:opacity-40">Back</button>
            {step < 7 ? <button type="button" onClick={next} className="rounded-md bg-forest px-6 py-2.5 text-sm font-semibold text-warm hover:bg-deep">Continue</button>
              : <div className="w-44"><button type="button" onClick={create} disabled={busy} className="w-full rounded-md bg-forest px-6 py-2.5 text-sm font-semibold text-warm hover:bg-deep disabled:opacity-60">{busy ? 'Creating…' : 'Create workspace'}</button></div>}
          </div>
        </div>
      </div>
    </main>
  )
}
