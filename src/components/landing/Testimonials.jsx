import Reveal from '@/components/Reveal'

// DEVELOPMENT PLACEHOLDERS — not real customers. Replace with verified, consented reviews before launch.
const ITEMS = [
  ['Planning a wedding used to mean five spreadsheets. This brings it all into one calm place.', 'Sample couple A'],
  ['Our guests RSVP\u2019d from their phones in seconds — no accounts, no confusion.', 'Sample couple B'],
  ['The QR check-in made our reception entrance feel effortless.', 'Sample couple C'],
]

export default function Testimonials() {
  return (
    <section className="border-y border-line bg-warm py-24">
      <div className="mx-auto max-w-7xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Loved by Couples</p>
          <h2 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">Kind words, soon.</h2>
          <p className="mt-3 inline-block rounded-full bg-sage px-3 py-1 text-xs font-semibold text-forest">Placeholder testimonials for development — not real customers</p>
        </Reveal>
        <Reveal stagger className="mt-12 grid gap-6 md:grid-cols-3">
          {ITEMS.map(([q, who]) => (
            <figure key={who} className="rounded-2xl border border-dashed border-gold/60 bg-ivory p-7">
              <span className="font-display text-5xl leading-none text-gold">&ldquo;</span>
              <blockquote className="-mt-2 font-display text-xl italic text-forest">{q}</blockquote>
              <figcaption className="mt-5 text-xs font-semibold uppercase tracking-widest text-forest/60">{who} · placeholder</figcaption>
            </figure>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
