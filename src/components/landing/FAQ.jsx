import Reveal from '@/components/Reveal'
import { FAQS } from '@/data/seo'

export default function FAQ() {
  return (
    <section id="faq" className="bg-ivory py-24">
      <div className="mx-auto max-w-3xl px-5">
        <Reveal className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">FAQ</p>
          <h2 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">Questions, answered.</h2>
        </Reveal>
        <Reveal className="mt-10 divide-y divide-line rounded-2xl border border-line bg-warm">
          {FAQS.map(([q, a]) => (
            <details key={q} className="group p-5">
              <summary className="flex cursor-pointer items-center justify-between gap-4 font-semibold text-forest">
                {q}
                <span className="text-xl text-gold transition group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-forest/75">{a}</p>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
