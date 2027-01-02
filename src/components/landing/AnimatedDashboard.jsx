import { useEffect, useRef, useState } from 'react'
import { Heart } from '@/components/Brand'

const DASH_TABS = ['Overview', 'Checklist', 'Budget', 'Guests', 'Invitations', 'Seating']
const INTERVAL = 4600

/** A number that counts up from zero when it appears (shows the final value straight away under reduced motion). */
function Count({ to, reduce, prefix = '', ms = 900 }) {
  const [v, setV] = useState(reduce ? to : 0)
  useEffect(() => {
    if (reduce) return undefined
    const start = Date.now()
    const t = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / ms)
      setV(Math.round(to * (1 - (1 - p) ** 3)))
      if (p >= 1) clearInterval(t)
    }, 30)
    return () => clearInterval(t)
  }, [to, reduce, ms])
  return <>{prefix}{v.toLocaleString('en-PH')}</>
}

const Rise = ({ i = 0, className = '', children }) => <div className={`dash-rise ${className}`} style={{ '--i': i }}>{children}</div>
const Bar = ({ w, i = 0, tone = 'bg-forest' }) => <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className={`dash-grow h-full rounded-full ${tone}`} style={{ width: `${w}%`, '--i': i }} /></div>
const Card = ({ className = '', children }) => <div className={`rounded-lg border border-line bg-warm p-2.5 ${className}`}>{children}</div>
const Label = ({ children }) => <p className="text-[0.6rem] uppercase tracking-widest text-forest/60">{children}</p>
const Title = ({ children, chip }) => (
  <div className="flex items-center justify-between gap-2"><p className="truncate font-display text-base font-semibold text-forest">{children}</p>{chip && <span className="shrink-0 rounded-full bg-sage px-2 py-0.5 text-[0.6rem] font-semibold text-forest">{chip}</span>}</div>
)

function Overview({ reduce }) {
  return (
    <>
      <Title>Good evening, Olivia &amp; James</Title>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <Rise i={0} className="rounded-lg bg-sage p-2.5"><Label>Your wedding date</Label><p className="font-display text-3xl font-semibold leading-none text-forest"><Count to={124} reduce={reduce} /></p><p className="text-[0.65rem] text-forest/70">days to go</p></Rise>
        <Rise i={1}><Card className="h-full"><p className="text-[0.7rem] font-semibold text-forest">Wedding planning <span className="float-right text-gold">68%</span></p><div className="mt-2.5"><Bar w={68} i={2} /></div><p className="mt-2 text-[0.6rem] text-forest/60">28 done · 13 in progress · 10 left</p></Card></Rise>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Rise i={2}><Card><p className="text-[0.6rem] text-forest/60">Total budget</p><p className="font-display text-base font-semibold text-forest sm:text-lg"><Count to={850000} prefix="₱" reduce={reduce} /></p><p className="text-[0.55rem] text-forest/50">60% spent</p></Card></Rise>
        <Rise i={3}><Card><p className="text-[0.6rem] text-forest/60">Guests responded</p><p className="font-display text-base font-semibold text-forest sm:text-lg"><Count to={142} reduce={reduce} /> / 180</p><p className="text-[0.55rem] text-forest/50">78.9% RSVP rate</p></Card></Rise>
        <Rise i={4}><Card><p className="text-[0.6rem] text-forest/60">Vendors confirmed</p><p className="font-display text-base font-semibold text-forest sm:text-lg"><Count to={6} reduce={reduce} /> / 8</p><p className="text-[0.55rem] text-forest/50">75% booked</p></Card></Rise>
      </div>
      <div className="mt-2 hidden gap-2 sm:grid sm:grid-cols-2">
        {[['Confirm the florist', 'Due Jan 12'], ['Send RSVP reminders', 'Due Jan 18']].map(([t, d], i) => (
          <Rise key={t} i={5 + i}><Card className="flex items-center gap-2"><span className="h-3.5 w-3.5 shrink-0 rounded border border-forest/40" /><span className="min-w-0 flex-1 truncate text-[0.7rem] text-forest">{t}</span><span className="text-[0.55rem] text-forest/50">{d}</span></Card></Rise>
        ))}
      </div>
    </>
  )
}

const TASKS = [['Book the ceremony venue', 'Done', true], ['Send save-the-dates', 'Done', true], ['Hire the photographer', 'Done', true], ['Finalize the guest list', 'In progress', false], ['Choose the wedding cake', 'Due Feb 3', false], ['Order the wedding rings', 'Due Feb 20', false]]
function Checklist() {
  return (
    <>
      <Title chip="28 of 51 done">Wedding checklist</Title>
      <div className="mt-2.5"><Bar w={55} i={0} /></div>
      <ul className="mt-2.5 space-y-1.5">
        {TASKS.map(([t, s, done], i) => (
          <Rise key={t} i={i + 1}>
            <li className="flex items-center gap-2.5 rounded-lg border border-line bg-warm px-2.5 py-1.5">
              <span className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${done ? 'border-forest bg-forest' : 'border-forest/35'}`}>
                {done && <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="#F8F5EE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path className="dash-tick" style={{ '--i': i }} pathLength="1" d="m2.500 6.200 2.300 2.300L9.500 3.600" /></svg>}
              </span>
              <span className={`min-w-0 flex-1 truncate text-[0.72rem] ${done ? 'text-forest/50 line-through' : 'text-forest'}`}>{t}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.55rem] font-semibold ${s === 'In progress' ? 'bg-gold/25 text-[#7a5d1c]' : done ? 'bg-sage text-forest' : 'bg-ivory text-forest/60'}`}>{s}</span>
            </li>
          </Rise>
        ))}
      </ul>
    </>
  )
}

const SPEND = [['Venue', 240000, 100], ['Catering', 150000, 62], ['Photo & video', 60000, 25], ['Attire', 35000, 15], ['Flowers', 25000, 10]]
function Budget({ reduce }) {
  return (
    <>
      <Title chip="60% spent">Budget</Title>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <Rise i={0}><Card><p className="text-[0.6rem] text-forest/60">Total budget</p><p className="font-display text-base font-semibold text-forest sm:text-lg"><Count to={850000} prefix="₱" reduce={reduce} /></p></Card></Rise>
        <Rise i={1}><Card><p className="text-[0.6rem] text-forest/60">Spent</p><p className="font-display text-base font-semibold text-forest sm:text-lg"><Count to={510000} prefix="₱" reduce={reduce} /></p></Card></Rise>
        <Rise i={2}><Card><p className="text-[0.6rem] text-forest/60">Remaining</p><p className="font-display text-base font-semibold text-gold sm:text-lg"><Count to={340000} prefix="₱" reduce={reduce} /></p></Card></Rise>
      </div>
      <p className="mt-3 text-[0.6rem] uppercase tracking-widest text-forest/60">Spent so far, by category</p>
      <ul className="mt-1.5 space-y-2">
        {SPEND.map(([n, v, w], i) => (
          <Rise key={n} i={i + 3}><li><div className="mb-0.5 flex justify-between text-[0.7rem] text-forest"><span>{n}</span><span className="font-semibold">₱{v.toLocaleString('en-PH')}</span></div><Bar w={w} i={i + 4} tone={i === 0 ? 'bg-forest' : 'bg-gold'} /></li></Rise>
        ))}
      </ul>
    </>
  )
}

const GUESTS = [['Santos family', '4 guests', 'Attending'], ['Mia & Carlo Reyes', '2 guests', 'Attending'], ['Uncle Ben', '1 guest', 'Pending'], ['Lara Gomez', '2 guests', 'Declined']]
const CHIP = { Attending: 'bg-sage text-forest', Pending: 'bg-gold/25 text-[#7a5d1c]', Declined: 'bg-clay/15 text-clay' }
function Guests({ reduce }) {
  return (
    <>
      <Title chip="78.9% replied">Guests &amp; RSVP</Title>
      <div className="mt-2.5 flex items-end justify-between"><p className="font-display text-2xl font-semibold text-forest"><Count to={142} reduce={reduce} /> <span className="text-base text-forest/60">/ 180 responded</span></p></div>
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-line">
        {[[118, 'bg-forest'], [24, 'bg-clay'], [38, 'bg-transparent']].map(([n, c], i) => <div key={i} className={`dash-grow-x h-full ${c}`} style={{ width: `${(n / 180) * 100}%`, '--i': i }} />)}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.6rem] text-forest/70">
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-forest" />118 attending</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-clay" />24 declined</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-line" />38 waiting</span>
      </div>
      <ul className="mt-2.5 space-y-1.5">
        {GUESTS.map(([n, g, s], i) => (
          <Rise key={n} i={i + 2}><li className="flex items-center gap-2 rounded-lg border border-line bg-warm px-2.5 py-1.5"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sage text-[0.6rem] font-semibold text-forest">{n[0]}</span><span className="min-w-0 flex-1 truncate text-[0.72rem] text-forest">{n}</span><span className="hidden text-[0.6rem] text-forest/50 sm:inline">{g}</span><span className={`rounded-full px-2 py-0.5 text-[0.55rem] font-semibold ${CHIP[s]}`}>{s}</span></li></Rise>
        ))}
      </ul>
    </>
  )
}

// A small, fixed, QR-looking pattern (decorative; the real QR codes are generated in the app).
const QR_N = 13
const finder = (x, y) => { const on = (lx, ly) => (lx === 0 || ly === 0 || lx === 4 || ly === 4) || (lx === 2 && ly === 2); if (x < 5 && y < 5) return on(x, y); if (x > 7 && y < 5) return on(x - 8, y); if (x < 5 && y > 7) return on(x, y - 8); return null }
const QR = Array.from({ length: QR_N }, (_, y) => Array.from({ length: QR_N }, (_, x) => finder(x, y) ?? ((x < 6 && y < 6) || (x > 6 && y < 6) || (x < 6 && y > 6) ? false : (x * 7 + y * 13 + x * y) % 3 !== 0)))
function Invitations() {
  return (
    <>
      <Title chip="Published">Your invitation</Title>
      <div className="mt-2.5 flex gap-3">
        <Rise i={0} className="w-[38%] max-w-[9.5rem] shrink-0">
          <div className="hero-bob relative aspect-[3/4] overflow-hidden rounded-lg border border-gold/50 bg-warm p-1.5 shadow-lg">
            <div className="flex h-full flex-col items-center justify-center rounded border border-gold/40 bg-gradient-to-b from-sage/60 via-warm to-warm text-center">
              <p className="text-[0.4rem] font-semibold uppercase tracking-[0.25em] text-forest/70">The wedding of</p>
              <p className="mt-1 font-display text-[0.95rem] italic leading-tight text-forest">Olivia &amp;<br />James</p>
              <Heart className="my-1 h-2.5 w-2.5" />
              <p className="text-[0.4rem] font-semibold uppercase tracking-[0.2em] text-forest">May 2, 2027</p>
              <span className="mt-1.5 rounded-full bg-forest px-2 py-0.5 text-[0.4rem] font-semibold text-warm">RSVP Now</span>
            </div>
            <span className="hero-sheen pointer-events-none absolute inset-0" aria-hidden="true" />
          </div>
        </Rise>
        <div className="min-w-0 flex-1 space-y-2">
          <Rise i={1}><Card><div className="flex items-center gap-1.5 text-[0.65rem] font-semibold text-forest"><span className="dash-pulse h-2 w-2 rounded-full bg-[#3f8f5f]" />Live · RSVPs open</div></Card></Rise>
          <Rise i={2}><Card><Label>Your link</Label><p className="dash-type mt-0.5 overflow-hidden whitespace-nowrap text-[0.7rem] font-semibold text-forest">/w/olivia-and-james</p></Card></Rise>
          <Rise i={3}>
            <Card className="flex items-center gap-2.5">
              <svg viewBox={`0 0 ${QR_N} ${QR_N}`} className="h-12 w-12 shrink-0" shapeRendering="crispEdges" aria-hidden="true">
                {QR.flatMap((row, y) => row.map((on, x) => on && <rect key={`${x}-${y}`} className="dash-pop" style={{ '--i': (x + y) / 4 }} x={x} y={y} width="1" height="1" fill="#102F26" />))}
              </svg>
              <div className="min-w-0"><Label>QR sharing</Label><p className="text-[0.68rem] leading-snug text-forest/80">Guests scan to open your invitation and RSVP.</p></div>
            </Card>
          </Rise>
        </div>
      </div>
    </>
  )
}

const TABLES = [8, 8, 7, 8, 6, 5]
function Seating() {
  return (
    <>
      <Title chip="Drag and drop">Seating plan</Title>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {TABLES.map((n, t) => (
          <Rise key={t} i={t}>
            <div className="rounded-lg border border-line bg-warm p-1.5 text-center">
              <svg viewBox="0 0 64 64" className="mx-auto h-[4.6rem] w-[4.6rem]" aria-hidden="true">
                <circle cx="32" cy="32" r="13" fill="#E6EDE2" stroke="#102F26" strokeWidth="1.2" />
                <text x="32" y="35.500" textAnchor="middle" fontSize="10" fontWeight="600" fill="#102F26" fontFamily="Cormorant Garamond, serif">{t + 1}</text>
                {Array.from({ length: 8 }, (_, s) => { const a = (s / 8) * Math.PI * 2 - Math.PI / 2; const on = s < n; return <circle key={s} className={on ? 'dash-pop' : ''} style={{ '--i': t * 0.5 + s * 0.35 }} cx={32 + 23 * Math.cos(a)} cy={32 + 23 * Math.sin(a)} r="4" fill={on ? '#102F26' : 'none'} stroke="#102F26" strokeOpacity={on ? 1 : 0.3} strokeWidth="1" /> })}
              </svg>
              <p className="text-[0.6rem] text-forest/70">Table {t + 1} · {n}/8 seated</p>
            </div>
          </Rise>
        ))}
      </div>
    </>
  )
}

const PANELS = { Overview, Checklist, Budget, Guests, Invitations, Seating }

/** The dashboard mock-up for the homepage. It walks through each sidebar tab by itself, and visitors can click any tab. */
export default function AnimatedDashboard({ onTab }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduce] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const strip = useRef(null)
  const Panel = PANELS[DASH_TABS[index]]

  useEffect(() => { onTab?.(DASH_TABS[index]) }, [index, onTab])
  useEffect(() => {
    if (paused || reduce) return undefined
    const t = setTimeout(() => setIndex((i) => (i + 1) % DASH_TABS.length), INTERVAL)
    return () => clearTimeout(t)
  }, [index, paused, reduce])
  useEffect(() => { // keep the active pill in view on phones, scrolling only the strip (never the page)
    const el = strip.current?.children[index]
    if (el) strip.current.scrollTo({ left: el.offsetLeft - 12, behavior: reduce ? 'auto' : 'smooth' })
  }, [index, reduce])

  // Arrow keys move the selection and the keyboard focus together (the standard tab pattern).
  const key = (e) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const next = (index + d + DASH_TABS.length) % DASH_TABS.length
    setIndex(next)
    e.currentTarget.parentElement.querySelectorAll('[role=tab]')[next]?.focus()
  }
  const tabBtn = (t, i, cls, active, inactive) => (
    <button key={t} type="button" role="tab" data-dash-tab aria-selected={i === index} aria-controls="dash-panel" tabIndex={i === index ? 0 : -1} onClick={() => setIndex(i)} onKeyDown={key}
      className={`${cls} ${i === index ? active : inactive}`}>{t}</button>
  )

  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-ivory shadow-2xl" onPointerEnter={(e) => e.pointerType === 'mouse' && setPaused(true)} onPointerLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="flex h-[24rem] flex-col sm:h-[23.5rem] sm:flex-row">
        <div role="tablist" aria-label="Dashboard sections" aria-orientation="vertical" className="hidden w-[21%] shrink-0 flex-col bg-forest p-2.5 sm:flex">
          <Heart className="mx-auto mb-2 h-4 w-4" />
          <div className="relative flex flex-col gap-1">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-7 rounded-md bg-warm/15 transition-transform duration-500 ease-[cubic-bezier(.22,.8,.2,1)]" style={{ transform: `translateY(calc(${index} * 2rem))` }} />
            {DASH_TABS.map((t, i) => tabBtn(t, i, 'relative z-10 h-7 rounded-md px-2 text-left text-[0.7rem] transition-colors', 'font-semibold text-warm', 'text-warm/60 hover:text-warm'))}
          </div>
        </div>
        <div ref={strip} role="tablist" aria-label="Dashboard sections" className="flex shrink-0 gap-1.5 overflow-x-auto bg-forest p-2 sm:hidden">
          {DASH_TABS.map((t, i) => tabBtn(t, i, 'shrink-0 rounded-full px-3 py-1 text-[0.7rem] transition-colors', 'bg-warm font-semibold text-forest', 'bg-warm/10 text-warm/75'))}
        </div>
        <div id="dash-panel" role="tabpanel" aria-label={`${DASH_TABS[index]} preview`} className="relative min-w-0 flex-1 overflow-hidden p-3.5">
          <div key={index} className="dash-in"><Panel reduce={reduce} /></div>
        </div>
      </div>
      <span key={`${index}-${paused}`} className={`absolute bottom-0 left-0 h-0.5 bg-gold ${reduce || paused ? 'hidden' : 'dash-progress'}`} style={{ animationDuration: `${INTERVAL}ms` }} aria-hidden="true" />
    </div>
  )
}
