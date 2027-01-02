import { useState } from 'react'
import Reveal from '@/components/Reveal'
import Icon from '@/components/Icon'
import AnimatedDashboard from './AnimatedDashboard'

const ITEMS = ['Wedding countdown', 'Planning progress', 'Budget overview', 'Guest RSVP', 'Vendor status', 'Invitation preview', 'QR sharing']

// Which list items belong to which dashboard tab, so the checklist lights up as the tabs change.
const LIT = { Overview: ['Wedding countdown', 'Planning progress'], Checklist: ['Planning progress'], Budget: ['Budget overview'], Guests: ['Guest RSVP'], Invitations: ['Invitation preview', 'QR sharing'], Seating: ['Guest RSVP'] }

export default function DashboardPreview() {
  const [tab, setTab] = useState('Overview')
  return (
    <section className="bg-deep py-24 text-warm">
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] items-center gap-14 px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Your Wedding Dashboard</p>
          <h2 className="mt-3 font-display text-4xl font-medium md:text-5xl">Everything at a glance.</h2>
          <p className="mt-4 max-w-md text-warm/75">One calm overview of where your wedding stands — and what to do next.</p>
          <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {ITEMS.map((i) => { const lit = LIT[tab]?.includes(i); return <li key={i} className={`flex items-center gap-2 transition-all duration-500 ${lit ? 'translate-x-1 font-semibold text-warm' : 'text-warm/75'}`}><Icon name="check" className={`h-4 w-4 transition-colors duration-500 ${lit ? 'text-gold' : 'text-gold/60'}`} strokeWidth={2.4} />{i}</li> })}
          </ul>
        </Reveal>
        <Reveal>
          <AnimatedDashboard onTab={setTab} />
        </Reveal>
      </div>
    </section>
  )
}
