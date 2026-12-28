import CustomCanvas from '@/components/invitation/CustomCanvas'
import { starterDesign } from '@/lib/customDesign'
import { Link } from 'react-router-dom'
import { Backdrop, Emblem, Names, Ornament, onColor } from '@/components/invitation/TemplateArt'

/** Illustrated preview of one template: the same artwork and title block as the real invitation. */
export function TemplatePreview({ t, theme }) {
  if (t.custom) return <div className="overflow-hidden rounded-xl border border-line"><CustomCanvas design={starterDesign('classic', { couple: 'Olivia & James', dateText: 'May 2, 2027', venue: 'Manila Cathedral' }, t)} /></div>
  const bg = theme?.bg || t.bg, ink = theme?.ink || t.ink, accent = theme?.accent || t.accent, gold = theme?.accent || t.gold
  const size = { italic: '11cqw', serif: '11cqw', sans: '10cqw', caps: '7.4cqw', script: '16cqw' }[t.names] ?? '11cqw'
  const top = t.art === 'modern'
  const solid = t.btn !== 'outline'
  return (
    <div className="@container relative isolate aspect-[3/4] overflow-hidden rounded-xl border border-line text-center" style={{ background: bg, color: ink }}>
      <Backdrop id={t.art ?? t.id} bg={bg} accent={accent} gold={gold} />
      <div className={`relative flex h-full flex-col items-center px-[8cqw] ${top ? 'justify-start pt-[12cqw]' : t.art === 'loveletters' ? 'justify-start pt-[50cqw]' : 'justify-center'}`}>
        {t.emblem && <Emblem kind={t.emblem} gold={gold} ink={ink} className="mb-[2cqw] h-[11cqw] w-auto" />}
        <p className="text-[2.6cqw] font-medium uppercase tracking-[0.3em]">The Wedding of</p>
        <Names couple="Olivia & James" kind={t.names} gold={gold} className="mt-[3cqw]" style={{ fontSize: size, lineHeight: 1.08 }} />
        <Ornament id={t.art ?? t.id} accent={gold} className="my-[3.5cqw] !h-[3cqw] !w-[26cqw]" />
        <p className="text-[3cqw] font-medium uppercase tracking-[0.26em]">May 2, 2027</p>
        <span className="mt-[4cqw] rounded-full px-[7cqw] py-[1.6cqw] text-[2.6cqw] font-semibold uppercase tracking-[0.22em]" style={{ background: solid ? accent : 'transparent', color: solid ? onColor(accent) : ink, border: solid ? 'none' : `1px solid ${ink}` }}>RSVP</span>
      </div>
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
          {t.colours?.length > 1 && <div className="mt-2 flex items-center gap-1.5" aria-label="Colour options">{t.colours.map((c) => <Link key={c.id} to={`/templates/preview/${c.id}`} title={`${c.colour} version`} aria-label={`Preview the ${c.colour} version`} className="h-4 w-4 rounded-full border border-forest/20 transition hover:scale-125" style={{ background: `linear-gradient(135deg, ${c.bg} 50%, ${c.accent} 50%)` }} />)}</div>}
        </div>
        <Link to={`/templates/preview/${t.id}`} className="shrink-0 rounded-md border border-forest/25 px-3 py-1.5 text-xs font-semibold text-forest transition hover:bg-forest hover:text-warm">View Template</Link>
      </div>
    </article>
  )
}
