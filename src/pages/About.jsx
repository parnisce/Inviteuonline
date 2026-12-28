import { Link } from 'react-router-dom'
import PublicLayout from '@/components/landing/PublicLayout'
import { SITE } from '@/lib/site'
import { aboutLead, aboutSections } from '@/data/about'
import { STEPS } from '@/data/seo'
import { useSeo } from '@/lib/useSeo'

export default function About() {
  useSeo('/about')
  const sections = aboutSections(SITE)
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-5 py-16 md:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">About</p>
        <h1 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">About EverAfter</h1>
        <p className="mt-6 text-lg leading-relaxed text-forest/85">{aboutLead(SITE)}</p>
        {sections.map((s, i) => (
          <section key={s.h} className="mt-10">
            <h2 className="font-display text-2xl font-semibold text-forest">{s.h}</h2>
            {s.ul && <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-forest/85 marker:text-gold">{s.ul.map((x) => <li key={x}>{x}</li>)}</ul>}
            {s.p?.map((x) => <p key={x} className="mt-3 leading-relaxed text-forest/85">{x}</p>)}
            {i === 1 && (
              <>
                <h2 className="mt-10 font-display text-2xl font-semibold text-forest">How it works</h2>
                <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed text-forest/85 marker:font-semibold marker:text-gold">
                  {STEPS.map(([t, b]) => <li key={t}><strong>{t}.</strong> {b}</li>)}
                </ol>
              </>
            )}
          </section>
        ))}
        <p className="mt-10 flex flex-wrap gap-3">
          <Link to="/register" className="rounded-md bg-forest px-5 py-3 text-sm font-semibold text-warm hover:bg-deep">Start your free trial</Link>
          <Link to="/pricing" className="rounded-md border border-forest px-5 py-3 text-sm font-semibold text-forest hover:bg-sage/60">See pricing</Link>
          <Link to="/terms" className="px-2 py-3 text-sm font-semibold text-forest underline underline-offset-4">Terms</Link>
          <Link to="/privacy" className="px-2 py-3 text-sm font-semibold text-forest underline underline-offset-4">Privacy</Link>
        </p>
      </article>
    </PublicLayout>
  )
}
