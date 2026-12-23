import { Link } from 'react-router-dom'
import { Backdrop, Ornament } from '@/components/invitation/TemplateArt'

/** Illustrated preview of one template: full backdrop artwork plus sample invitation text. */
export function TemplatePreview({ t, theme }) {
  const bg = theme?.bg || t.bg, ink = theme?.ink || t.ink, accent = theme?.accent || t.accent
  const family = t.font === 'sans' ? 'font-sans' : 'font-display'
  return (
    <div className="relative isolate flex aspect-[3/4] flex-col items-center justify-center overflow-hidden rounded-xl border border-line px-4 text-center" style={{ background: bg, color: ink }}>
      <Backdrop id={t.id} bg={bg} ink={ink} accent={accent} className="-z-10" portraitOnly />
      <Ornament id={t.id} accent={accent} className="!w-24" />
      <p className="mt-3 text-[0.5rem] font-semibold uppercase tracking-[0.3em]" style={{ color: accent }}>The Wedding of</p>
      <p className={`mt-2 text-3xl leading-none ${family} ${t.font === 'italic' ? 'italic' : ''} ${t.font === 'bold' ? 'text-2xl font-bold uppercase tracking-tight' : 'font-medium'}`}>Olivia<br />&amp; James</p>
      <Ornament id={t.id} accent={accent} className="my-3 !w-24" />
      <p className="text-[0.6rem] tracking-widest">MAY 2, 2027</p>
      <span className="mt-3 rounded-full px-3 py-1 text-[0.5rem] font-semibold uppercase tracking-widest" style={{ background: accent, color: bg }}>RSVP</span>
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
