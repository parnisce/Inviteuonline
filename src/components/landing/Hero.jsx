import { Link } from 'react-router-dom'
import Botanical from '@/components/Botanical'
import Icon from '@/components/Icon'
import HeroShowcase from './HeroShowcase'

const TRUST = ['Wedding Planner', 'Digital Invitation', 'Online RSVP', 'QR Check-in']

export default function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-ivory">
      <div className="hero-blob pointer-events-none absolute -left-24 top-24 h-72 w-72 rounded-full bg-gold/20 blur-3xl" aria-hidden="true" />
      <Botanical className="hero-sway pointer-events-none absolute -left-16 top-4 hidden h-64 opacity-30 lg:block" />
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-14 lg:grid-cols-[1fr_1.15fr] lg:py-20">
        <div className="relative z-10">
          <p className="ea-rise text-xs font-semibold uppercase tracking-[0.3em] text-forest/80">The Complete Wedding Platform</p>
          <h1 className="mt-5 font-display text-6xl font-medium leading-[0.95] text-forest md:text-7xl">
            <span className="ea-rise block" style={{ '--d': '.1s' }}>Your Wedding.</span>
            <span className="hero-shimmer ea-rise block italic" style={{ '--d': '.25s' }}>Beautifully</span>
            <span className="ea-rise block" style={{ '--d': '.4s' }}>Organized.</span>
          </h1>
          <p className="ea-rise mt-6 max-w-md text-base leading-relaxed text-forest/80" style={{ '--d': '.55s' }}>
            From wedding checklists and budgets to digital invitations, online RSVPs, and QR check-in, Nuptera makes wedding planning simple and joyful.
          </p>
          <div className="ea-rise mt-8 flex flex-wrap gap-3" style={{ '--d': '.7s' }}>
            <Link to="/register" className="hero-cta inline-flex items-center gap-2 rounded-md bg-forest px-6 py-3 text-sm font-semibold text-warm transition hover:bg-deep">
              Start Free Trial <Icon name="arrow" className="h-4 w-4" />
            </Link>
            <a href="#pricing" className="rounded-md border border-forest/30 bg-warm px-6 py-3 text-sm font-semibold text-forest transition hover:border-forest">Explore Plans</a>
          </div>
          <ul className="ea-rise mt-9 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-forest/80" style={{ '--d': '.85s' }}>
            {TRUST.map((t) => (
              <li key={t} className="flex items-center gap-1.5"><Icon name="check" className="h-3.5 w-3.5 text-forest" strokeWidth={2.4} />{t}</li>
            ))}
          </ul>
        </div>

        <HeroShowcase />
      </div>
    </section>
  )
}
