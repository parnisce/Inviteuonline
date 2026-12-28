import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import PublicLayout from '@/components/landing/PublicLayout'
import { TemplatePreview } from '@/components/landing/TemplateCard'
import { FILTERS, TEMPLATE_LIST } from '@/data/templates'

const BADGE = { 'Most loved': 'bg-rose-50 text-rose-700 border-rose-200', New: 'bg-sage text-forest border-forest/20', Hot: 'bg-amber-50 text-amber-800 border-amber-200' }

function Select({ label, value, onChange, options }) {
  return (
    <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-forest/70">{label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1.5 block w-full rounded-md border border-line bg-warm px-3 py-2 text-sm font-normal normal-case tracking-normal text-forest">
        <option value="">All</option>{options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  )
}

export default function TemplatesPage() {
  useEffect(() => { document.title = 'Invitation Templates · EverAfter' }, [])
  const [f, setF] = useState({ style: '', colour: '', season: '' })
  const list = useMemo(() => TEMPLATE_LIST.filter((t) => (!f.style || t.style === f.style) && (!f.colour || t.colours.some((c) => c.colour === f.colour)) && (!f.season || t.colours.some((c) => c.season === f.season))), [f])
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))
  const active = f.style || f.colour || f.season
  return (
    <PublicLayout>
      <section className="bg-ivory py-16">
        <div className="mx-auto max-w-7xl px-5">
          <h1 className="text-center font-display text-5xl font-medium text-forest">Invitation Template Gallery</h1>
          <p className="mx-auto mt-3 max-w-xl text-center text-forest/75">Every design opens with a sealed envelope or an invitation card, then guides guests through the day, the venues, your story and an RSVP. All of it is customizable.</p>

          <div className="mx-auto mt-10 grid max-w-3xl gap-4 rounded-2xl border border-line bg-warm p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end" role="search" aria-label="Filter templates">
            <Select label="Style" value={f.style} onChange={set('style')} options={FILTERS.style} />
            <Select label="Colour" value={f.colour} onChange={set('colour')} options={FILTERS.colour} />
            <Select label="Season" value={f.season} onChange={set('season')} options={FILTERS.season} />
            <button type="button" disabled={!active} onClick={() => setF({ style: '', colour: '', season: '' })} className="rounded-md border border-forest/25 px-4 py-2 text-sm font-semibold text-forest transition enabled:hover:bg-forest enabled:hover:text-warm disabled:opacity-40">Clear</button>
          </div>
          <p className="mt-5 text-center text-sm text-forest/70" aria-live="polite">{list.length} {list.length === 1 ? 'template' : 'templates'}</p>

          {list.length === 0 ? <p className="mt-10 rounded-2xl border border-dashed border-line py-16 text-center text-forest/70">No template matches those filters. Try clearing one.</p> : (
            <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((t) => (
                <article key={t.id} id={t.id} className="scroll-mt-28 rounded-2xl border border-line bg-warm p-5">
                  <div className="relative">
                    <TemplatePreview t={t} />
                    {t.badge && <span className={`absolute left-3 top-3 rounded-full border px-2.5 py-0.5 text-[0.7rem] font-semibold ${BADGE[t.badge] ?? BADGE.New}`}>{t.badge === 'Most loved' ? '♥ ' : ''}{t.badge}</span>}
                  </div>
                  <h2 className="mt-4 font-display text-2xl font-semibold text-forest">{t.name}</h2>
                  <p className="mt-0.5 text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-forest/60">{t.style} · {t.season}</p>
                  <p className="mt-2 text-sm text-forest/70">{t.blurb}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-forest/60">
                    {t.colours.length > 1 ? <span className="flex items-center gap-1.5" aria-label="Colour options">{t.colours.map((c) => <Link key={c.id} to={`/templates/preview/${c.id}`} title={`Preview the ${c.colour} version`} aria-label={`Preview the ${c.colour} version`} className="h-4 w-4 rounded-full border border-black/15 transition hover:scale-125" style={{ background: `linear-gradient(135deg, ${c.bg} 50%, ${c.accent} 50%)` }} />)}</span> : <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: t.accent }} aria-hidden="true" />}
                    <span>{t.colours.length > 1 ? `${t.colours.length} colours` : t.colour}{t.cover === 'envelope' && ' · Envelope opening'}</span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link to={`/templates/preview/${t.id}`} className="rounded-md border border-forest/25 px-4 py-2 text-sm font-semibold text-forest transition hover:bg-forest hover:text-warm">Preview</Link>
                    <Link to="/register" className="rounded-md bg-forest px-4 py-2 text-sm font-semibold text-warm hover:bg-deep">Use this design</Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  )
}
