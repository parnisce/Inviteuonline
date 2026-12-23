import Reveal from '@/components/Reveal'

const STEPS = [
  ['Create Your Wedding Workspace', 'Sign up, tell us about your day, and we set up your checklist and budget.'],
  ['Plan Every Detail', 'Track tasks, vendors, guests and spending in one calm place.'],
  ['Share Your Digital Invitations', 'Send one personal link or QR code. Guests RSVP without an account.'],
  ['Celebrate Your Big Day', 'Check guests in with QR, follow your timeline, collect memories.'],
]

export default function HowItWorks() {
  return (
    <section id="how" className="bg-ivory py-24">
      <div className="mx-auto max-w-7xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">How It Works</p>
          <h2 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">From &ldquo;We&rsquo;re engaged&rdquo; to &ldquo;I do.&rdquo;</h2>
        </Reveal>
        <Reveal stagger className="relative mt-16 grid gap-10 md:grid-cols-4 md:gap-6">
          <div className="absolute left-[12%] right-[12%] top-7 hidden h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent md:block" aria-hidden="true" />
          {STEPS.map(([title, body], i) => (
            <div key={title} className="relative text-center">
              <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-gold bg-warm font-display text-2xl font-semibold text-forest">{i + 1}</span>
              <h3 className="mt-5 font-display text-xl font-semibold text-forest">{title}</h3>
              <p className="mx-auto mt-2 max-w-[16rem] text-sm leading-relaxed text-forest/75">{body}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
