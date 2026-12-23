import { Link } from 'react-router-dom'

/** CSS-rendered invitation preview for one template style. */
export function TemplatePreview({ t }) {
  const family = t.font === 'sans' ? 'font-sans' : 'font-display'
  return (
    <div className="flex aspect-[3/4] flex-col items-center justify-center rounded-xl border border-line px-4 text-center" style={{ background: t.bg, color: t.ink }}>
      <span className="mb-3 block h-px w-10" style={{ background: t.accent }} />
      <p className="text-[0.55rem] font-semibold uppercase tracking-[0.3em]" style={{ color: t.accent }}>The Wedding of</p>
      <p className={`mt-2 text-3xl leading-none ${family} ${t.font === 'italic' ? 'italic' : ''} ${t.font === 'bold' ? 'font-bold uppercase tracking-tight text-2xl' : 'font-medium'}`}>Olivia<br />&amp; James</p>
      <span className="my-3 block h-px w-10" style={{ background: t.accent }} />
      <p className="text-[0.6rem] tracking-widest">MAY 2, 2027</p>
    </div>
  )
}

export default function TemplateCard({ t }) {
  return (
    <article className="group rounded-2xl border border-line bg-warm p-4 transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-forest/5">
      <TemplatePreview t={t} />
      <div className="mt-4 flex items-center justify-between gap-3 px-1">
        <div>
          <h3 className="font-display text-xl font-semibold text-forest">{t.name}</h3>
          <p className="text-xs text-forest/65">{t.blurb}</p>
        </div>
        <Link to={`/templates#${t.id}`} className="shrink-0 rounded-md border border-forest/25 px-3 py-1.5 text-xs font-semibold text-forest transition hover:bg-forest hover:text-warm">View Template</Link>
      </div>
    </article>
  )
}
