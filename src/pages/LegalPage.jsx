import PublicLayout from '@/components/landing/PublicLayout'
import { SITE } from '@/lib/site'
import { buildLegal, LEGAL_UPDATED } from '@/data/legal'
import { useSeo } from '@/lib/useSeo'

export default function LegalPage({ kind }) {
  const doc = buildLegal(kind, SITE)
  useSeo(kind === 'terms' ? '/terms' : '/privacy')
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-5 py-16 md:py-20">
        <h1 className="font-display text-4xl font-medium text-forest md:text-5xl">{doc.title}</h1>
        <p className="mt-2 text-sm text-forest/60">Last updated {LEGAL_UPDATED}</p>
        <p className="mt-8 leading-relaxed text-forest/85">{doc.intro}</p>
        {doc.sections.map(([h, paras], i) => (
          <section key={h} className="mt-9">
            <h2 className="font-display text-2xl font-semibold text-forest">{i + 1}. {h}</h2>
            {paras.map((p, j) => <p key={j} className="mt-3 leading-relaxed text-forest/85">{p}</p>)}
          </section>
        ))}
      </article>
    </PublicLayout>
  )
}
