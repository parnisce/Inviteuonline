import Reveal from '@/components/Reveal'
import Icon from '@/components/Icon'

const FEATURES = [
  ['calendar', 'Wedding Planning', 'Organize your tasks, deadlines, and wedding checklist.'],
  ['coins', 'Budget Management', 'Track expenses, payments, and your total wedding budget.'],
  ['users', 'Guest Management', 'Organize guests, families, and invitation lists.'],
  ['mail', 'Digital Invitations', 'Create beautiful personalized wedding websites.'],
  ['rsvp', 'Online RSVP', 'Collect responses and track guest attendance.'],
  ['qr', 'QR Check-in', 'Make wedding-day attendance simple and organized.'],
]

export default function Features() {
  return (
    <section id="features" className="border-y border-line bg-warm py-24">
      <div className="mx-auto max-w-7xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Features</p>
          <h2 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">Everything You Need for Your Big Day.</h2>
        </Reveal>
        <Reveal stagger className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([icon, title, body]) => (
            <article key={title} className="group rounded-2xl border border-line bg-ivory p-7 transition duration-300 hover:-translate-y-1 hover:border-gold/60 hover:shadow-lg hover:shadow-forest/5">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sage text-forest transition group-hover:bg-forest group-hover:text-gold"><Icon name={icon} className="h-6 w-6" /></span>
              <h3 className="mt-5 font-display text-2xl font-semibold text-forest">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-forest/75">{body}</p>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
