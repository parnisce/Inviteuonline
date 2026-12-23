import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import PublicLayout from '@/components/landing/PublicLayout'
import { TemplatePreview } from '@/components/landing/TemplateCard'
import { TEMPLATES } from '@/data/templates'

export default function TemplatesPage() {
  useEffect(() => { document.title = 'Invitation Templates · EverAfter' }, [])
  return (
    <PublicLayout>
      <section className="bg-ivory py-16">
        <div className="mx-auto max-w-7xl px-5">
          <h1 className="text-center font-display text-5xl font-medium text-forest">Invitation Template Gallery</h1>
          <p className="mx-auto mt-3 max-w-xl text-center text-forest/75">Every style is fully customizable once you create your workspace.</p>
          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {TEMPLATES.map((t) => (
              <article key={t.id} id={t.id} className="scroll-mt-28 rounded-2xl border border-line bg-warm p-5">
                <TemplatePreview t={t} />
                <h2 className="mt-4 font-display text-2xl font-semibold text-forest">{t.name}</h2>
                <p className="text-sm text-forest/70">{t.blurb}</p>
                <Link to="/register" className="mt-4 inline-block rounded-md bg-forest px-4 py-2 text-sm font-semibold text-warm hover:bg-deep">Use this template</Link>
              </article>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  )
}
