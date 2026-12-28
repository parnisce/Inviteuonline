import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '@/components/Reveal'
import Icon from '@/components/Icon'
import { supabase } from '@/lib/supabase'
import { SITE } from '@/lib/site'

// Development-only fallback so the page is reviewable before the migration is run.
// Never shown in production builds; production reads only from the `plans` table.
const DEV_FALLBACK = [
  { id: 'basic', name: 'Basic', tagline: 'Plan the day, keep it on budget.', monthly_price: 299, annual_price: 2990, is_recommended: false, inherits_from: null, features: ['Wedding dashboard', 'Wedding checklist', 'Budget management', 'Vendor management', 'Up to 100 guests', 'Basic reports'] },
  { id: 'pro', name: 'Pro', tagline: 'Invite and collect RSVPs online.', monthly_price: 699, annual_price: 6990, is_recommended: false, inherits_from: 'basic', features: ['Up to 300 guests', 'Digital wedding invitation', 'Online RSVP', 'Invitation QR code', 'Personalized wedding URL', 'Guest reminders', 'Meal preferences'] },
  { id: 'premium', name: 'Premium', tagline: 'The complete wedding-day experience.', monthly_price: 1499, annual_price: 14990, is_recommended: true, inherits_from: 'pro', features: ['Unlimited guests', 'Premium templates', 'Advanced invitation customization', 'Individual guest QR codes', 'QR check-in scanner', 'Seating planner', 'Coordinator access', 'Wedding day timeline', 'Digital guestbook', 'Guest photo sharing'] },
]

const peso = (n) => `₱${Number(n).toLocaleString('en-PH')}`

export function usePlans() {
  const [state, setState] = useState({ plans: [], loading: true, error: null, isDevData: false })
  useEffect(() => {
    let alive = true
    supabase.from('plans').select('*').eq('is_active', true).order('sort_order').abortSignal(AbortSignal.timeout(8000)).then(({ data, error }) => {
      if (!alive) return
      if (!error && data?.length) return setState({ plans: data, loading: false, error: null, isDevData: false })
      if (import.meta.env.DEV) return setState({ plans: DEV_FALLBACK, loading: false, error: null, isDevData: true })
      setState({ plans: [], loading: false, error: error?.message ?? 'No plans are available right now.', isDevData: false })
    })
    return () => { alive = false }
  }, [])
  return state
}

function PlanCard({ plan, annual, names }) {
  const price = annual ? plan.annual_price : plan.monthly_price
  const featured = plan.is_recommended
  return (
    <div className={`relative flex flex-col rounded-2xl border p-8 ${featured ? 'border-gold bg-forest text-warm shadow-2xl lg:-my-4' : 'border-line bg-warm text-forest'}`}>
      {featured && <span className="absolute -top-3 left-8 rounded-full bg-gold px-3 py-1 text-[0.6rem] font-bold uppercase tracking-[0.2em] text-deep">Recommended</span>}
      <h3 className="font-display text-3xl font-semibold">{plan.name}</h3>
      <p className={`mt-1 text-sm ${featured ? 'text-warm/70' : 'text-forest/65'}`}>{plan.tagline}</p>
      <p className="mt-6 flex items-end gap-1">
        <span className="font-display text-5xl font-semibold">{peso(price)}</span>
        <span className={`pb-1.5 text-sm ${featured ? 'text-warm/70' : 'text-forest/60'}`}>/{annual ? 'year' : 'month'}</span>
      </p>
      {annual && <p className="mt-1 text-xs text-gold">{peso(plan.monthly_price)}/mo billed monthly</p>}
      {plan.inherits_from && <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-gold">Everything in {names[plan.inherits_from] ?? plan.inherits_from}, plus:</p>}
      <ul className={`${plan.inherits_from ? 'mt-3' : 'mt-6'} flex-1 space-y-2.5 text-sm`}>
        {plan.features.map((f) => <li key={f} className="flex items-start gap-3"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-gold" strokeWidth={2.4} />{f}</li>)}
      </ul>
      <Link to={`/register?plan=${plan.id}${annual ? '&billing=annual' : ''}`} className={`mt-8 block rounded-md px-5 py-3 text-center text-sm font-semibold transition ${featured ? 'bg-gold text-deep hover:bg-warm' : 'bg-forest text-warm hover:bg-deep'}`}>Start Free Trial</Link>
    </div>
  )
}

export default function Pricing() {
  const [annual, setAnnual] = useState(false)
  const { plans, loading, error, isDevData } = usePlans()
  const names = Object.fromEntries(plans.map((p) => [p.id, p.name]))

  // Real prices for search engines, straight from the plans table (never for the development sample data).
  useEffect(() => {
    if (isDevData || !plans.length) return undefined
    const tag = document.createElement('script')
    tag.type = 'application/ld+json'; tag.id = 'ld-plans'
    tag.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': plans.map((p) => ({
      '@type': 'SoftwareApplication', name: `EverAfter ${p.name}`, description: p.tagline || undefined, applicationCategory: 'LifestyleApplication', operatingSystem: 'Web',
      offers: [['monthly', p.monthly_price, 'P1M'], ['annual', p.annual_price, 'P1Y']].filter(([, price]) => Number(price) > 0).map(([k, price, period]) => ({
        '@type': 'Offer', name: `${p.name} (${k})`, price: Number(price), priceCurrency: 'PHP', url: `${SITE.url}/pricing`, availability: 'https://schema.org/InStock',
        priceSpecification: { '@type': 'UnitPriceSpecification', price: Number(price), priceCurrency: 'PHP', billingDuration: period, unitCode: period === 'P1M' ? 'MON' : 'ANN' },
      })),
    })) })
    document.head.appendChild(tag)
    return () => tag.remove()
  }, [plans, isDevData])

  return (
    <section id="pricing" className="bg-ivory py-24">
      <div className="mx-auto max-w-7xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Pricing</p>
          <h2 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">Simple plans for every wedding.</h2>
          <div role="group" aria-label="Billing period" className="mx-auto mt-8 inline-flex rounded-full border border-line bg-warm p-1 text-sm font-semibold">
            {[['Monthly', false], ['Annual', true]].map(([label, val]) => (
              <button key={label} type="button" aria-pressed={annual === val} onClick={() => setAnnual(val)} className={`rounded-full px-5 py-2 transition ${annual === val ? 'bg-forest text-warm' : 'text-forest'}`}>{label}</button>
            ))}
          </div>
        </Reveal>

        {loading && <div className="mt-14 grid gap-6 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-[28rem] animate-pulse rounded-2xl bg-line/60" />)}</div>}
        {error && <p role="alert" className="mt-14 text-center text-forest/70">Pricing is temporarily unavailable. Please try again shortly.</p>}
        {!loading && !error && (
          <>
            <div className="mt-14 grid items-stretch gap-6 lg:grid-cols-3">
              {plans.map((p) => <PlanCard key={p.id} plan={p} annual={annual} names={names} />)}
            </div>
            {isDevData && <p className="mt-6 text-center text-xs text-forest/50">Development preview data — run <code>supabase/migrations/001_plans.sql</code> to load live pricing.</p>}
          </>
        )}
      </div>
    </section>
  )
}
