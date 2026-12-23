import { Link } from 'react-router-dom'
import Botanical from '@/components/Botanical'
import Icon from '@/components/Icon'
import { DashboardMock, PhoneInvite } from '@/components/Mock'

const TRUST = ['Wedding Planner', 'Digital Invitation', 'Online RSVP', 'QR Check-in']

export default function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-ivory">
      <Botanical className="pointer-events-none absolute -left-16 top-4 hidden h-64 opacity-30 lg:block" />
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-14 lg:grid-cols-[1fr_1.15fr] lg:py-20">
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-forest/80">The Complete Wedding Platform</p>
          <h1 className="mt-5 font-display text-6xl font-medium leading-[0.95] text-forest md:text-7xl">
            Your Wedding.
            <span className="block italic">Beautifully</span>
            <span className="block">Organized.</span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-forest/80">
            From wedding checklists and budgets to digital invitations, online RSVPs, and QR check-in, EverAfter makes wedding planning simple and joyful.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register" className="inline-flex items-center gap-2 rounded-md bg-forest px-6 py-3 text-sm font-semibold text-warm transition hover:bg-deep">
              Start Free Trial <Icon name="arrow" className="h-4 w-4" />
            </Link>
            <a href="#pricing" className="rounded-md border border-forest/30 bg-warm px-6 py-3 text-sm font-semibold text-forest transition hover:border-forest">Explore Plans</a>
          </div>
          <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-forest/80">
            {TRUST.map((t) => (
              <li key={t} className="flex items-center gap-1.5"><Icon name="check" className="h-3.5 w-3.5 text-forest" strokeWidth={2.4} />{t}</li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto w-full max-w-2xl">
          <div className="relative aspect-[4/3.4] overflow-hidden rounded-[2rem] bg-gradient-to-br from-sage via-ivory to-[#EFE3CF]">
            {/* Drop a real couple photograph at /public/images/hero-couple.jpg to replace the backdrop. */}
            <img src="/images/hero-couple.jpg" alt="A couple sharing a quiet moment on their wedding day" className="absolute inset-0 h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
            <Botanical className="absolute -right-4 top-0 h-56 opacity-80" flip />
          </div>
          <DashboardMock className="absolute -bottom-6 left-[-4%] w-[72%] sm:left-[-8%]" />
          <PhoneInvite className="absolute -bottom-8 right-[2%] h-60 w-32 sm:h-64 sm:w-36" />
        </div>
      </div>
    </section>
  )
}
