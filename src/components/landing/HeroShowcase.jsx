import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Botanical from '@/components/Botanical'
import Icon from '@/components/Icon'
import { DashboardMock, PhoneInvite } from '@/components/Mock'
import { TEMPLATE_LIST } from '@/data/templates'
import { TemplatePreview } from './TemplateCard'

// The hero "images": real invitation designs from the template library, so what visitors see is what they get.
const SLIDE_IDS = ['floral', 'crimson', 'boho', 'midnight', 'pearl', 'baroque', 'watercolor', 'tropical']
const INTERVAL = 3800

// Falling petals: fixed values so the render is stable. left %, delay s, duration s, size px, tint.
const PETALS = [
  [6, 0, 13, 14, '#E8C9C0'], [18, 4, 16, 10, '#C5A15B'], [31, 8, 14, 12, '#E6EDE2'], [44, 2, 17, 9, '#E8C9C0'], [57, 6, 15, 13, '#C5A15B'],
  [69, 10, 13, 10, '#E6EDE2'], [81, 3, 18, 12, '#E8C9C0'], [92, 7, 14, 9, '#C5A15B'], [50, 11, 16, 11, '#E6EDE2'],
]

const wrap = (n, len) => ((n % len) + len) % len

/** Where a slide sits relative to the centre: offset 0 is the front card, ±1 and ±2 fan out behind it. */
function place(offset) {
  const a = Math.abs(offset)
  if (a > 2) return { opacity: 0, transform: `translate3d(${offset > 0 ? 70 : -70}cqw, 0, 0) scale(.5)`, zIndex: 0, pointerEvents: 'none' }
  const x = [0, 33, 45][a] * Math.sign(offset)
  const scale = [1, 0.8, 0.6][a]
  const rot = [0, 5, 9][a] * Math.sign(offset)
  return { opacity: [1, 0.8, 0.3][a], transform: `translate3d(${x}cqw, ${[0, 3, 7][a]}cqw, 0) rotate(${rot}deg) scale(${scale})`, zIndex: 30 - a * 10 }
}

export default function HeroShowcase() {
  const slides = useMemo(() => SLIDE_IDS.map((id) => TEMPLATE_LIST.find((t) => t.id === id)).filter(Boolean), [])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduce] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const stage = useRef(null)
  const swipe = useRef(null)
  const n = slides.length

  const go = (i) => setIndex(wrap(i, n))
  const step = (d) => setIndex((i) => wrap(i + d, n))
  useEffect(() => {
    if (paused || reduce || n < 2) return undefined
    const t = setTimeout(() => setIndex((i) => wrap(i + 1, n)), INTERVAL)
    return () => clearTimeout(t)
  }, [index, paused, reduce, n])

  // Mouse parallax: write two CSS variables; the floating cards read them. No re-render.
  const onMove = (e) => {
    if (reduce || e.pointerType !== 'mouse' || !stage.current) return
    const r = stage.current.getBoundingClientRect()
    stage.current.style.setProperty('--px', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3))
    stage.current.style.setProperty('--py', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3))
  }
  const onLeave = () => { stage.current?.style.setProperty('--px', 0); stage.current?.style.setProperty('--py', 0); setPaused(false) }
  const onKey = (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); step(1) } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) } }

  if (n === 0) return null
  const current = slides[index]
  return (
    <div className="relative mx-auto w-full max-w-2xl" onPointerMove={onMove} onPointerLeave={onLeave} onPointerEnter={(e) => e.pointerType === 'mouse' && setPaused(true)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="hero-blob pointer-events-none absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-sage via-ivory to-[#EFE3CF] opacity-90" aria-hidden="true" />
      <div ref={stage} className="@container relative aspect-[5/4.2] select-none sm:aspect-[5/4.5]" style={{ '--px': 0, '--py': 0, touchAction: 'pan-y' }}
        role="group" aria-roledescription="carousel" aria-label="Invitation designs" tabIndex={0} onKeyDown={onKey}
        onPointerDown={(e) => { swipe.current = e.clientX }}
        onPointerUp={(e) => { if (swipe.current != null) { const d = e.clientX - swipe.current; if (Math.abs(d) > 45) step(d < 0 ? 1 : -1) } swipe.current = null }}>
        <Botanical className="hero-sway pointer-events-none absolute -right-3 -top-4 z-[5] h-48 opacity-80" flip />
        {PETALS.map(([left, delay, dur, size, tint], i) => (
          <span key={i} className="hero-petal pointer-events-none absolute top-0 z-[6]" aria-hidden="true" style={{ left: `${left}%`, width: size, height: size, background: tint, animationDelay: `${delay}s`, animationDuration: `${dur}s` }} />
        ))}

        {slides.map((t, i) => {
          const raw = wrap(i - index + Math.floor(n / 2), n) - Math.floor(n / 2)
          const s = place(raw)
          return (
            <div key={t.id} aria-hidden={raw !== 0} className={`absolute left-1/2 top-[1%] w-[56cqw] sm:w-[50cqw] transition-all duration-[850ms] ease-[cubic-bezier(.22,.8,.2,1)] ${raw !== 0 ? 'cursor-pointer' : ''}`}
              style={{ ...s, transform: `translateX(-50%) ${s.transform}` }} onClick={() => raw !== 0 && go(i)}>
              <div className={`relative overflow-hidden rounded-xl shadow-[0_24px_50px_-18px_rgba(16,47,38,0.45)] ${raw === 0 ? 'hero-bob' : ''}`} style={{ animationDelay: `${i * 0.6}s` }}>
                <TemplatePreview t={t} />
                {raw === 0 && <span className="hero-sheen pointer-events-none absolute inset-0" aria-hidden="true" />}
              </div>
            </div>
          )
        })}

        <div className="absolute -bottom-4 left-[-5%] z-40 hidden w-[58%] transition-transform duration-300 ease-out sm:left-[-9%] sm:block" style={{ transform: 'translate3d(calc(var(--px) * -14px), calc(var(--py) * -9px), 0)' }}>
          <DashboardMock className="hero-float w-full" />
        </div>
        <div className="absolute -bottom-6 right-[1%] z-40 hidden transition-transform duration-300 ease-out sm:block" style={{ transform: 'translate3d(calc(var(--px) * 16px), calc(var(--py) * -12px), 0)' }}>
          <PhoneInvite className="hero-float h-52 w-28 sm:h-60 sm:w-32" />
        </div>
      </div>

      <div className="relative z-50 mt-6 flex sm:mt-14 items-center justify-between gap-4 px-1">
        <div className="min-w-0">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.25em] text-forest/55">Invitation design {index + 1} of {n}</p>
          <p aria-live={paused ? 'polite' : 'off'} className="truncate font-display text-xl font-semibold text-forest">{current.name}</p>
          <Link to={`/templates/preview/${current.id}`} className="text-xs font-semibold text-forest underline underline-offset-4 hover:text-gold">View this design</Link>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden gap-1.5 sm:flex" role="tablist" aria-label="Choose a design">
            {slides.map((t, i) => (
              <button key={t.id} type="button" role="tab" aria-selected={i === index} aria-label={`Show ${t.name}`} onClick={() => go(i)}
                className="group relative h-2 overflow-hidden rounded-full bg-forest/20 transition-all" style={{ width: i === index ? 26 : 8 }}>
                {i === index && <span key={`${index}-${paused}`} className={`absolute inset-y-0 left-0 bg-forest ${reduce || paused ? 'w-full' : 'hero-progress'}`} style={{ animationDuration: `${INTERVAL}ms` }} />}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => step(-1)} aria-label="Previous design" className="grid h-9 w-9 place-items-center rounded-full border border-forest/25 bg-warm text-forest transition hover:bg-forest hover:text-warm"><Icon name="arrow" className="h-4 w-4 rotate-180" /></button>
          <button type="button" onClick={() => step(1)} aria-label="Next design" className="grid h-9 w-9 place-items-center rounded-full border border-forest/25 bg-warm text-forest transition hover:bg-forest hover:text-warm"><Icon name="arrow" className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  )
}
