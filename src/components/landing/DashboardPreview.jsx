import Reveal from '@/components/Reveal'
import Icon from '@/components/Icon'
import { DashboardMock } from '@/components/Mock'

const ITEMS = ['Wedding countdown', 'Planning progress', 'Budget overview', 'Guest RSVP', 'Vendor status', 'Invitation preview', 'QR sharing']

export default function DashboardPreview() {
  return (
    <section className="bg-deep py-24 text-warm">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 lg:grid-cols-[1fr_1.2fr]">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Your Wedding Dashboard</p>
          <h2 className="mt-3 font-display text-4xl font-medium md:text-5xl">Everything at a glance.</h2>
          <p className="mt-4 max-w-md text-warm/75">One calm overview of where your wedding stands — and what to do next.</p>
          <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {ITEMS.map((i) => <li key={i} className="flex items-center gap-2"><Icon name="check" className="h-4 w-4 text-gold" strokeWidth={2.4} />{i}</li>)}
          </ul>
        </Reveal>
        <Reveal>
          <DashboardMock className="w-full" />
          <p className="mt-3 text-center text-xs text-warm/50">Illustrative sample data.</p>
        </Reveal>
      </div>
    </section>
  )
}
