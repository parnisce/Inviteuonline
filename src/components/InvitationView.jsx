import CustomCanvas from '@/components/invitation/CustomCanvas'
import { normalizeDesign, starterDesign } from '@/lib/customDesign'
import { addDays, addHours, format, getDay, getDaysInMonth, startOfMonth } from 'date-fns'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Backdrop, Drift, DriedSprig, Emblem, MonogramMark, Names, Ornament, PeonySpray, ArchPhoto, Polaroid, ScheduleIcon, initialsOf, onColor, scheduleIconKind } from '@/components/invitation/TemplateArt'
import EnvelopeCover from '@/components/invitation/EnvelopeCover'
import GuestbookPanel from '@/components/invitation/GuestbookPanel'
import Modal from '@/components/invitation/Modal'
import RsvpForm from '@/components/invitation/RsvpForm'
import { TEMPLATES } from '@/data/templates'

export const FONTS = { serif: 'font-display', script: 'font-display italic', sans: 'font-sans', calligraphy: 'font-script' }
/** Which name style the theme's typeface choice maps to (falls back to the template's own style). */
export const NAME_KIND = { serif: 'serif', script: 'italic', sans: 'sans', calligraphy: 'script' }
export const NAME_SIZE = { italic: 'text-6xl @3xl:text-8xl @5xl:text-9xl', serif: 'text-6xl @3xl:text-8xl @5xl:text-9xl', sans: 'text-5xl @3xl:text-7xl @5xl:text-8xl', caps: 'text-4xl @3xl:text-6xl @5xl:text-7xl', script: 'text-6xl @3xl:text-9xl @5xl:text-[9.5rem]' }
/** Only http(s) links are allowed from user-supplied content. */
export const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null } catch { return null } }
export const styleFor = (template) => TEMPLATES.find((t) => t.id === template) ?? TEMPLATES.find((t) => template?.includes?.(t.id)) ?? TEMPLATES[3]

/** Fades/rises its children into view once scrolled to (works inside scrolling preview frames). */
function Reveal({ on = true, delay = 0, className = '', children }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!on || !el || typeof IntersectionObserver === 'undefined') { setShown(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect() } }, { threshold: 0.12 })
    io.observe(el)
    return () => io.disconnect()
  }, [on])
  return <div ref={ref} className={`${on ? 'ea-reveal' : ''} ${shown || !on ? 'ea-in' : ''} ${className}`} style={{ '--d': `${delay}s` }}>{children}</div>
}

const HEX = /^#[0-9a-f]{6}$/i
const validHex = (v) => (HEX.test(String(v)) ? String(v) : null)
const parseDay = (d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d ?? ''))) return null; const x = new Date(`${d}T00:00:00`); return Number.isNaN(x.getTime()) ? null : x }
const fmtTime = (t) => { if (!/^\d{2}:\d{2}$/.test(String(t ?? ''))) return null; const x = new Date(`1970-01-01T${t}:00`); return Number.isNaN(x.getTime()) ? null : format(x, 'h:mm a') }
const mapQuery = (ev) => [ev.venue, ev.address].map((x) => String(x ?? '').trim()).filter(Boolean).join(', ')
/** Keyless Google Maps embed + directions link (no API key is stored or exposed). */
const mapEmbed = (q) => `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed`
const mapDirections = (q) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`
const hairline = { borderColor: 'color-mix(in srgb, currentColor 16%, transparent)' }

function useDebounced(value, ms) {
  const [v, setV] = useState(value)
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t) }, [value, ms])
  return v
}

/** Section title: small caps + ornament, or a solid banner bar for banner templates. */
function Heading({ title, accent, id, banner, bold }) {
  if (bold) return <h2 className="font-display text-2xl font-bold uppercase tracking-wide @3xl:text-4xl">{title}</h2>
  if (banner) return <h2 className="rounded-md px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.3em] @3xl:text-sm" style={{ background: accent, color: onColor(accent) }}>{title}</h2>
  return <><h2 className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] @3xl:text-xs" style={{ color: accent }}>{title}</h2><Ornament id={id} accent={accent} className="mt-3 opacity-80" /></>
}

function Section({ title, children, full, accent, id, anim, delay, banner, bold }) {
  return (
    <Reveal on={anim} delay={delay} className={full ? '@3xl:basis-full' : '@3xl:basis-[calc(50%-0.75rem)] @5xl:basis-[calc(33.333%-1rem)]'}>
      <section className={`h-full py-8 text-center @3xl:rounded-2xl @3xl:px-8 @3xl:py-10 ${bold ? '' : '@3xl:border'}`} style={bold ? undefined : hairline}>
        <Heading title={title} accent={accent} id={id} banner={banner} bold={bold} />
        <div className={`mx-auto mt-4 text-sm leading-relaxed @3xl:text-base ${full ? 'max-w-md @3xl:max-w-3xl @3xl:text-lg' : 'max-w-md'}`}>{children}</div>
      </section>
    </Reveal>
  )
}

/** One venue: a small venue name, then the embedded Google map and a directions link (date and time live in the hero). */
function VenueCard({ ev, accent, id, anim, banner, delay, single, inHero }) {
  const q = mapQuery(ev)
  const link = safeUrl(ev.map_url) ?? (q ? mapDirections(q) : null)
  const embedQ = useDebounced(q, 700)
  if (inHero && !embedQ && !link) return null
  return (
    <Reveal on={anim} delay={delay} className={single ? '@3xl:basis-[min(100%,42rem)]' : '@3xl:basis-[calc(50%-0.75rem)]'}>
      <section className="flex h-full flex-col rounded-2xl border px-5 py-7 text-center @3xl:px-8 @3xl:py-9" style={hairline}>
        <Heading title={ev.title || 'Venue'} accent={accent} id={id} banner={banner} />
        {ev.venue && <p className="mt-4 font-display text-base font-semibold leading-snug @3xl:text-lg">{ev.venue}</p>}
        {!inHero && ev.address && <p className="mt-0.5 text-xs opacity-75 @3xl:text-sm">{ev.address}</p>}
        {!inHero && ev.note && <p className="mx-auto mt-3 max-w-sm text-sm italic opacity-80 @3xl:text-base">{String(ev.note)}</p>}
        {!inHero && ev.attire && <p className="mt-2 text-xs uppercase tracking-[0.18em] opacity-70 @3xl:text-sm">Attire: {String(ev.attire)}</p>}
        <div className="pt-6">
          {embedQ && <div className="overflow-hidden rounded-xl border" style={hairline}><iframe title={`Map of ${ev.venue || ev.title || 'the venue'}`} src={mapEmbed(embedQ)} loading="lazy" referrerPolicy="no-referrer" className="block h-60 w-full border-0 @3xl:h-72" /></div>}
          {link && <a href={link} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block rounded-full border px-6 py-2 text-xs font-semibold uppercase tracking-[0.2em] transition hover:opacity-80 @3xl:text-sm" style={{ borderColor: accent, color: accent }}>Get directions</a>}
        </div>
      </section>
    </Reveal>
  )
}

/** The main venue and date in the hero: venue name, address, start time, note, attire and the SATURDAY | 19 | JUNE date block. */
function HeroInfo({ ev, day, fallbackVenue, anim }) {
  const venue = ev?.venue || fallbackVenue
  const time = fmtTime(ev?.time)
  const line = { background: 'color-mix(in srgb, currentColor 35%, transparent)' }
  return (
    <div className={`${anim ? 'ea-rise' : ''} flex flex-col items-center`} style={{ '--d': '0.7s' }}>
      {venue && <p className="font-display text-2xl leading-tight @3xl:text-4xl">{venue}</p>}
      {ev?.address && <p className="mt-1 max-w-xl text-sm opacity-85 @3xl:text-lg">{ev.address}</p>}
      {time && <p className="mt-3 text-xs font-medium uppercase tracking-[0.25em] opacity-85 @3xl:text-base">At {time}</p>}
      {ev?.note && <p className="mx-auto mt-3 max-w-sm text-sm italic opacity-85 @3xl:text-base">{String(ev.note)}</p>}
      {ev?.attire && <p className="mt-2 text-xs uppercase tracking-[0.18em] opacity-80 @3xl:text-sm">Attire: {String(ev.attire)}</p>}
      {day && <>
        <div className="mt-5 flex items-center justify-center gap-4 text-xs uppercase tracking-[0.18em] @3xl:mt-7 @3xl:gap-6 @3xl:text-base"><span className="opacity-85">{format(day, 'EEEE')}</span><span className="h-9 w-px @3xl:h-12" style={line} /><span className="font-display text-5xl normal-case tracking-normal @3xl:text-7xl">{format(day, 'd')}</span><span className="h-9 w-px @3xl:h-12" style={line} /><span className="opacity-85">{format(day, 'MMMM')}</span></div>
        <p className="mt-1 text-sm opacity-80 @3xl:text-lg">{format(day, 'yyyy')}</p></>}
    </div>
  )
}

/** Wedding day timeline, centred on its line: icon + big serif time on the left, dot on the centre line, event on the right. */
function Timeline({ items, accent, anim }) {
  const rows = items.map((l) => { const [t, ...r] = String(l).split('|'); const has = r.length > 0; const text = has ? r.join('|').trim() : String(l).trim(); return { time: has ? t.trim() : '', text, icon: scheduleIconKind(text) } })
  const anyIcon = rows.some((r) => r.icon)
  return (
    <ol className="mx-auto max-w-2xl">
      {rows.map((r, i) => (
        <Reveal key={i} on={anim} delay={Math.min(i, 6) * 0.07}>
          <li className="grid grid-cols-[1fr_1.4rem_1fr] items-center py-3.5 @3xl:grid-cols-[1fr_2.4rem_1fr] @3xl:py-5">
            <span className="flex items-center justify-end gap-2 pr-1 @3xl:gap-4 @3xl:pr-2">
              {anyIcon && <span className="flex w-7 justify-center @3xl:w-10">{r.icon && <ScheduleIcon kind={r.icon} color={accent} className="h-7 w-7 @3xl:h-10 @3xl:w-10" />}</span>}
              <span className="min-w-[4.1rem] text-right font-display text-base font-medium tabular-nums @3xl:min-w-[6.5rem] @3xl:text-2xl" style={{ color: accent }}>{r.time}</span>
            </span>
            <span className="relative grid place-items-center self-stretch" aria-hidden="true">
              <span className={`absolute left-1/2 w-px -translate-x-1/2 ${i === 0 ? 'top-1/2' : '-top-3.5 @3xl:-top-5'} ${i === rows.length - 1 ? 'bottom-1/2' : '-bottom-3.5 @3xl:-bottom-5'}`} style={{ background: `color-mix(in srgb, ${accent} 40%, transparent)` }} />
              <span className="relative z-10 h-3 w-3 rounded-full @3xl:h-3.5 @3xl:w-3.5" style={{ background: accent, boxShadow: `0 0 0 4px color-mix(in srgb, ${accent} 22%, transparent)` }} />
            </span>
            <span className="pl-1 text-left text-sm leading-snug @3xl:pl-2 @3xl:text-xl">{r.text}</span>
          </li>
        </Reveal>
      ))}
    </ol>
  )
}

/** Dress code: the label plus round colour swatches. */
function Palette({ label, colors }) {
  return (
    <div>
      {label && <p className="font-display text-xl @3xl:text-2xl">{label}</p>}
      {colors.length > 0 && <ul className={`flex flex-wrap items-center justify-center gap-3 @3xl:gap-4 ${label ? 'mt-4' : ''}`} aria-label="Dress code colors">{colors.map((h, i) => <li key={`${h}${i}`}><span className="block h-12 w-12 rounded-full shadow-sm @3xl:h-14 @3xl:w-14" style={{ background: h, border: '2px solid rgba(255,255,255,0.85)', boxShadow: '0 0 0 1px rgba(0,0,0,0.12), 0 4px 10px -4px rgba(0,0,0,0.3)' }} role="img" aria-label={`Color ${h}`} title={h} /></li>)}</ul>}
    </div>
  )
}

/** Month calendar with the wedding day circled. */
function MonthGrid({ day, accent }) {
  const pad = getDay(startOfMonth(day)), n = getDaysInMonth(day)
  const cells = [...Array(pad).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)]
  return (
    <div className="mx-auto w-full max-w-xs" role="img" aria-label={`Calendar: ${format(day, 'EEEE d MMMM yyyy')}`}>
      <p className="font-display text-xl @3xl:text-2xl">{format(day, 'MMMM yyyy')}</p>
      <div className="mt-3 grid grid-cols-7 gap-y-1 text-center text-xs @3xl:text-sm">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="pb-1 font-semibold opacity-60">{d}</span>)}
        {cells.map((d, i) => d === day.getDate()
          ? <span key={i} className="mx-auto grid h-7 w-7 place-items-center rounded-full font-semibold @3xl:h-9 @3xl:w-9" style={{ background: accent, color: onColor(accent) }}>{d}</span>
          : <span key={i} className="py-1 tabular-nums opacity-75">{d ?? ''}</span>)}
      </div>
    </div>
  )
}

const icsEsc = (v) => String(v ?? '').replace(/\\/g, '\\\\').replace(/[;,]/g, (m) => `\\${m}`).replace(/\r?\n/g, '\\n')
/** Builds a one-event calendar file (all-day, or a 3-hour block when a start time is known). */
function buildIcs({ title, day, time, place, slug }) {
  const ymd = format(day, 'yyyyMMdd')
  let when
  if (/^\d{2}:\d{2}$/.test(String(time ?? ''))) {
    const start = new Date(`${format(day, 'yyyy-MM-dd')}T${time}:00`)
    const f = (d) => format(d, "yyyyMMdd'T'HHmmss")
    when = [`DTSTART:${f(start)}`, `DTEND:${f(addHours(start, 3))}`]
  } else when = [`DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${format(addDays(day, 1), 'yyyyMMdd')}`]
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EverAfter//Wedding//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${ymd}-${icsEsc(slug || 'wedding')}@everafter`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`, ...when, `SUMMARY:${icsEsc(title)}`, place ? `LOCATION:${icsEsc(place)}` : null, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n')
}
function downloadIcs(ics) {
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = 'wedding.ics'; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/** "The Day": the month calendar, the date in words and an Add to calendar button. */
function DayCard({ day, time, rawTime, place, couple, slug, accent, ...sec }) {
  return (
    <Section title="The Day" full accent={accent} {...sec}>
      <div className="grid items-center gap-8 @3xl:grid-cols-2 @3xl:gap-14">
        <MonthGrid day={day} accent={accent} />
        <div>
          <p className="font-display text-3xl @3xl:text-5xl">{format(day, 'EEEE')}</p>
          <p className="mt-1 text-lg @3xl:text-2xl">{format(day, 'd MMMM yyyy')}</p>
          {time && <p className="mt-3 text-xs font-medium uppercase tracking-[0.25em] opacity-70 @3xl:text-sm">From {time}</p>}
          {place && <p className="mt-2 text-sm opacity-80 @3xl:text-base">{place}</p>}
          <button type="button" onClick={() => downloadIcs(buildIcs({ title: `${couple} - Wedding`, day, time: rawTime, place, slug }))} className="mt-5 inline-block rounded-full border px-6 py-2 text-xs font-semibold uppercase tracking-[0.2em] transition hover:opacity-80 @3xl:text-sm" style={{ borderColor: accent, color: accent }}>Add to calendar</button>
        </div>
      </div>
    </Section>
  )
}

/** Wedding day schedule inside a deep accent-coloured card: big times, a dotted centre line, little icons and a peony spray on the edge. */
function ScheduleCard({ items, accent, anim }) {
  const bg = `color-mix(in srgb, ${accent} 70%, #000000)`
  const rows = items.map((l) => { const [t, ...r] = String(l).split('|'); const has = r.length > 0; const text = has ? r.join('|').trim() : String(l).trim(); return { time: has ? t.trim() : '', text, icon: scheduleIconKind(text) } })
  return (
    <Reveal on={anim} className="@3xl:basis-full">
      <section className="relative my-6 rounded-2xl px-5 py-10 text-[#F6EEE2] shadow-[0_30px_60px_-24px_rgba(40,8,12,.6)] @3xl:mx-auto @3xl:max-w-4xl @3xl:px-16 @3xl:py-16" style={{ background: bg }} aria-label="Wedding day schedule">
        <h2 className="text-center font-display text-2xl font-bold uppercase tracking-wide @3xl:text-4xl">Wedding Day Schedule</h2>
        <ol className="mx-auto mt-6 max-w-lg pr-[26%] @3xl:mt-10 @3xl:max-w-xl @3xl:pr-0">
          {rows.map((r, i) => (
            <li key={i} className="grid grid-cols-[2.4rem_3.9rem_1.4rem_1fr] items-center py-4 @3xl:grid-cols-[3.6rem_6rem_2.4rem_1fr] @3xl:py-5">
              <span className="flex justify-center">{r.icon && <ScheduleIcon kind={r.icon} className="h-8 w-8 @3xl:h-11 @3xl:w-11" />}</span>
              <span className="pr-2 text-right font-display text-base tabular-nums @3xl:text-2xl">{r.time}</span>
              <span className="relative grid place-items-center self-stretch" aria-hidden="true">
                <span className={`absolute left-1/2 w-px -translate-x-1/2 bg-[#F6EEE2]/40 ${i === 0 ? 'top-1/2' : '-top-4 @3xl:-top-5'} ${i === rows.length - 1 ? 'bottom-1/2' : '-bottom-4 @3xl:-bottom-5'}`} />
                <span className="relative z-10 h-3 w-3 rounded-full bg-[#F6EEE2] ring-4 ring-[#F6EEE2]/25 @3xl:h-3.5 @3xl:w-3.5" />
              </span>
              <span className="pl-2 text-sm leading-snug opacity-90 @3xl:pl-4 @3xl:text-xl">{r.text}</span>
            </li>))}
        </ol>
        <PeonySpray accent={accent} className="pointer-events-none absolute -right-3 top-[14%] w-[40%] max-w-[15rem] @3xl:-right-20 @3xl:w-[19rem] @3xl:max-w-none" />
      </section>
    </Reveal>
  )
}

/** Question-and-answer accordion. */
function Faq({ items, accent }) {
  return (
    <div className="mx-auto max-w-2xl text-left">
      {items.map((it, i) => (
        <details key={i} className="group border-b py-3.5" style={hairline}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg @3xl:text-xl [&::-webkit-details-marker]:hidden">{it.q}<span aria-hidden="true" className="text-2xl leading-none transition-transform duration-300 group-open:rotate-45" style={{ color: accent }}>+</span></summary>
          {it.a && <p className="mt-2 whitespace-pre-line text-sm opacity-80 @3xl:text-base">{it.a}</p>}
        </details>
      ))}
    </div>
  )
}

// How far each photo sits from the active one: [translateX %, translateZ px, rotateY deg, scale, opacity].
const POSES = [[0, 0, 0, 1, 1], [68, -160, 50, 0.88, 1], [112, -320, 68, 0.76, 0.85], [136, -440, 82, 0.66, 0]]

/** 3D coverflow: the active photo sits flat in the middle, neighbours turn away and shrink on both sides, and it wraps around.
 *  Swipe, use the arrows or arrow keys; tapping the active photo opens a full-screen viewer (arrow keys / Esc). */
function Gallery({ photos, mediaUrl, accent, gold, id, anim, banner, preview }) {
  const [open, setOpen] = useState(null)
  const [idx, setIdx] = useState(0)
  const [hold, setHold] = useState(false)
  const [stopped, setStopped] = useState(false)
  const down = useRef(null)
  const swiped = useRef(false)
  const n = photos.length
  const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const step = useCallback((k) => setIdx((i) => (((i + k) % n) + n) % n), [n])
  // Gentle autoplay until the guest touches the gallery; never in the builder preview or with reduced motion.
  useEffect(() => {
    if (preview || reduce || !anim || n < 2 || hold || stopped) return
    const t = setInterval(() => { if (!document.hidden) step(1) }, 4500)
    return () => clearInterval(t)
  }, [preview, reduce, anim, n, hold, stopped, step])
  useEffect(() => {
    if (open === null) return
    const k = (e) => { if (e.key === 'Escape') setOpen(null); else if (e.key === 'ArrowRight') setOpen((i) => (i + 1) % n); else if (e.key === 'ArrowLeft') setOpen((i) => (i - 1 + n) % n) }
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k)
  }, [open, n])
  const arrow = 'absolute top-1/2 z-[120] grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border bg-white/85 text-2xl leading-none shadow-md backdrop-blur transition hover:bg-white @3xl:h-12 @3xl:w-12'
  return (
    <Reveal on={anim} className="@3xl:basis-full">
      <section className="py-8 text-center @3xl:py-12" aria-roledescription="carousel" aria-label="Photo gallery">
        <Heading title="Photo Gallery" accent={accent} id={id} banner={banner} />
        <div className="relative mt-4 @3xl:mt-8" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
          <div tabIndex={0} aria-live="off" style={{ perspective: '1400px', touchAction: 'pan-y' }}
            onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); setStopped(true); step(1) } else if (e.key === 'ArrowLeft') { e.preventDefault(); setStopped(true); step(-1) } }}
            onPointerDown={(e) => { down.current = e.clientX; swiped.current = false }}
            onPointerUp={(e) => { if (down.current === null) return; const dx = e.clientX - down.current; down.current = null; if (Math.abs(dx) > 40) { swiped.current = true; setStopped(true); step(dx < 0 ? 1 : -1) } }}
            onPointerCancel={() => { down.current = null }}
            className="relative mx-auto h-[24rem] w-full touch-pan-y select-none overflow-x-clip focus:outline-none @3xl:h-[34rem]">
            {photos.map((p, i) => {
              let d = (((i - idx) % n) + n) % n
              if (d > n / 2) d -= n
              const a = Math.min(Math.abs(d), 3), sign = Math.sign(d), [x, z, r, sc, o] = POSES[a]
              const on = d === 0
              return (
                <div key={`${p}${i}`} data-slide role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}`} aria-hidden={o === 0}
                  className="absolute left-1/2 top-1/2 aspect-[4/5] h-[92%] overflow-hidden rounded-2xl shadow-xl"
                  style={{ transform: `translate(-50%, -50%) translateX(${sign * x}%) translateZ(${z}px) rotateY(${-sign * r}deg) scale(${sc})`, opacity: o, zIndex: 100 - a, pointerEvents: o === 0 ? 'none' : 'auto', transition: reduce ? 'none' : 'transform 1100ms cubic-bezier(.4,0,.2,1), opacity 1100ms cubic-bezier(.4,0,.2,1)' }}>
                  <button type="button" tabIndex={o === 0 ? -1 : 0} onClick={() => { if (swiped.current) return; setStopped(true); if (on && !preview) setOpen(i); else setIdx(i) }} aria-label={on && !preview ? `Enlarge photo ${i + 1}` : `Show photo ${i + 1}`} className={`block h-full w-full focus:outline-none focus-visible:ring-4 ${on && !preview ? 'cursor-zoom-in' : ''}`} style={{ '--tw-ring-color': accent }}>
                    <img src={mediaUrl(p)} alt={`Wedding photo ${i + 1} of ${n}`} loading={a < 3 ? 'eager' : 'lazy'} draggable="false" className="h-full w-full object-cover" />
                  </button>
                </div>
              )
            })}
          </div>
          {n > 1 && <>
            <button type="button" onClick={() => { setStopped(true); step(-1) }} aria-label="Previous photo" className={`${arrow} left-1 @3xl:left-8`} style={{ borderColor: accent, color: accent }}>‹</button>
            <button type="button" onClick={() => { setStopped(true); step(1) }} aria-label="Next photo" className={`${arrow} right-1 @3xl:right-8`} style={{ borderColor: accent, color: accent }}>›</button></>}
        </div>
        {n > 1 && <p className="mt-3 text-xs tabular-nums opacity-60" aria-live="polite">{idx + 1} / {n}</p>}
      </section>
      {open !== null && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={() => setOpen(null)}>
          <img src={mediaUrl(photos[open])} alt={`Wedding photo ${open + 1} of ${n}`} className="max-h-[88vh] max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          <button type="button" autoFocus onClick={() => setOpen(null)} aria-label="Close photo viewer" className="absolute right-4 top-4 rounded-full bg-white/15 px-3.5 py-1.5 text-xl text-white hover:bg-white/25">×</button>
          {n > 1 && <>
            <button type="button" onClick={(e) => { e.stopPropagation(); setOpen((open - 1 + n) % n) }} aria-label="Previous photo" className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/15 px-3.5 py-2 text-2xl text-white hover:bg-white/25">‹</button>
            <button type="button" onClick={(e) => { e.stopPropagation(); setOpen((open + 1) % n) }} aria-label="Next photo" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/15 px-3.5 py-2 text-2xl text-white hover:bg-white/25">›</button>
            <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm text-white/80" style={{ color: gold }}>{open + 1} / {n}</p></>}
        </div>, document.body)}
    </Reveal>
  )
}

/** Background music: one looping <audio>, started by a tap (browsers block autoplay) or the first interaction. */
function useMusic(src, autoOnInteraction) {
  const ref = useRef(null)
  const userPaused = useRef(false)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!src) return undefined
    const a = new Audio(src)
    a.loop = true; a.preload = 'none'
    const sync = () => setPlaying(!a.paused)
    a.addEventListener('play', sync); a.addEventListener('pause', sync)
    ref.current = a
    return () => { a.pause(); a.removeEventListener('play', sync); a.removeEventListener('pause', sync); ref.current = null }
  }, [src])
  const start = useCallback(() => { const a = ref.current; if (a && a.paused) { userPaused.current = false; a.play().catch(() => {}) } }, [])
  const toggle = useCallback(() => { const a = ref.current; if (!a) return; if (a.paused) start(); else { userPaused.current = true; a.pause() } }, [start])
  useEffect(() => {
    if (!src || !autoOnInteraction) return undefined
    const go = () => { if (!userPaused.current) start() }
    const evs = ['pointerdown', 'keydown']
    evs.forEach((e) => window.addEventListener(e, go, { once: true }))
    return () => evs.forEach((e) => window.removeEventListener(e, go))
  }, [src, autoOnInteraction, start])
  return { playing, toggle, start }
}

/** Floating music button; sticks to the bottom-right of whatever scrolls (page or preview frame). */
function MusicButton({ playing, onClick, title, bg, accent }) {
  return (
    <div className="pointer-events-none sticky bottom-0 z-40 h-0">
      <button type="button" onClick={onClick} aria-label={playing ? 'Pause background music' : 'Play background music'} title={title || 'Background music'}
        className={`pointer-events-auto absolute bottom-4 right-4 grid h-12 w-12 place-items-center rounded-full shadow-lg transition hover:scale-105 ${playing ? '' : 'ea-pulse'}`} style={{ background: accent, color: onColor(accent), outline: `3px solid ${bg}` }}>
        {playing
          ? <span className="ea-eq flex h-5 items-end gap-[3px]" aria-hidden="true"><i /><i /><i /><i /></span>
          : <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M9 3v11.3A3.5 3.5 0 1 0 11 17.5V7.8l8-1.8v6.3A3.5 3.5 0 1 0 21 15.5V3z" /></svg>}
      </button>
    </div>
  )
}

/** Live countdown to the wedding day. */
function Countdown({ date, accent, id, anim, banner }) {
  const target = new Date(`${date}T00:00:00`).getTime()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const left = target - now
  if (!(left > 0)) return null
  const parts = [['Days', Math.floor(left / 864e5)], ['Hours', Math.floor(left / 36e5) % 24], ['Minutes', Math.floor(left / 6e4) % 60], ['Seconds', Math.floor(left / 1e3) % 60]]
  return (
    <Section title="Countdown" full accent={accent} id={id} anim={anim} banner={banner}>
      <div className="mx-auto flex max-w-md justify-center gap-3 @3xl:max-w-xl @3xl:gap-6">
        {parts.map(([l, v]) => <div key={l} className="min-w-[3.6rem] flex-1"><p className="font-display text-3xl tabular-nums @3xl:text-5xl">{String(v).padStart(2, '0')}</p><p className="mt-1 text-[0.6rem] uppercase tracking-[0.25em] opacity-70 @3xl:text-xs">{l}</p></div>)}
      </div>
    </Section>
  )
}

/** "Open the invitation" gate shown before the page (also what starts the music). */
function Cover({ base, art, bg, ink, accent, gold, nameKind, data, date, monoSrc, monoText, preview, onOpen }) {
  const paper = `color-mix(in srgb, ${bg} 90%, #ffffff)`
  const mark = monoSrc || monoText ? <MonogramMark src={monoSrc} text={monoText} gold={gold} ink={ink} className="h-16 text-sm" /> : base.emblem ? <Emblem kind={base.emblem} gold={gold} ink={ink} initials={initialsOf(data.couple_name)} className="h-14 w-auto" /> : null
  return (
    <div className="@container w-full">
      <section className={`relative isolate flex items-center justify-center overflow-hidden px-4 py-10 ${preview ? 'min-h-[44rem] @3xl:min-h-[80rem]' : 'min-h-screen'}`} style={{ background: bg, color: ink }}>
        <Backdrop id={art} bg={bg} accent={accent} gold={gold} /><Drift id={art} accent={accent} />
        <div className="ea-rise relative w-full max-w-md overflow-hidden rounded-sm px-8 py-12 text-center shadow-[0_30px_60px_-20px_rgba(60,40,20,.45)] @3xl:max-w-lg @3xl:px-14" style={{ background: paper, '--d': '0s' }}>
          {art === 'brown' && <><DriedSprig className="pointer-events-none absolute -left-3 top-4 w-[24%] opacity-90" /><DriedSprig flip className="pointer-events-none absolute -right-3 top-4 w-[24%] opacity-90" /></>}
          {mark && <div className="relative mb-4">{mark}</div>}
          <Names couple={data.couple_name} kind={nameKind} gold={gold} className="text-4xl leading-tight @3xl:text-5xl" />
          <Ornament id={art} accent={gold} className="my-4" />
          {date && <p className="text-sm font-medium uppercase tracking-[0.25em]">{date}</p>}
          <p className="mt-5 text-sm opacity-80">Cordially invites you</p>
          <button type="button" onClick={onOpen} className="mt-7 rounded-full px-10 py-3 text-sm font-semibold uppercase tracking-[0.22em] shadow-lg transition hover:scale-105" style={{ background: accent, color: onColor(accent) }}>Open</button>
        </div>
      </section>
    </div>
  )
}

/**
 * Renders an invitation from plain data. Used by the builder preview and the public page.
 * All user text is rendered as text (React-escaped); links are validated with safeUrl.
 * content.hero_image  – storage path of the couple's own hero/background photo
 * content.hero_overlay – 0–80, how dark the photo is tinted so the text stays readable
 * content.animations  – false turns entrance/scroll animations off
 * content.monogram_image / monogram_text – logo shown at the very top
 * content.music_url   – storage path (wedding-audio bucket) of the background song; music_title is its label
 * content.cover       – show an "Open" gate first (also starts the music); content.countdown – false hides the countdown
 */
export default function InvitationView({ data, mediaUrl, audioUrl, preview = false, demo = false }) {
  const base = styleFor(data.template)
  const art = base.art ?? base.id
  const theme = data.theme ?? {}
  const bg = theme.bg || base.bg, ink = theme.ink || base.ink, accent = theme.accent || base.accent, gold = theme.accent || base.gold || base.accent
  const nameKind = NAME_KIND[theme.font] ?? base.names ?? 'serif'
  const c = data.content ?? {}
  const anim = c.animations !== false
  const date = data.wedding_date ? format(new Date(`${data.wedding_date}T00:00:00`), 'MMMM d, yyyy') : null
  const lines = (v) => (Array.isArray(v) ? v : []).filter(Boolean)
  const gallery = lines(data.gallery)
  const photo = c.hero_image && mediaUrl ? mediaUrl(c.hero_image) : null
  const polaroidImg = base.polaroid ? photo : null // some templates show the photo as a taped polaroid instead of a full-bleed background
  const archImg = base.arch ? photo : null // others frame it in an arched window with a gold border
  const heroImg = base.polaroid || base.arch ? null : photo
  const monoSrc = c.monogram_image && mediaUrl ? mediaUrl(c.monogram_image) : null
  const monoText = String(c.monogram_text ?? '').trim().slice(0, 5)
  const musicSrc = c.music_url && audioUrl ? audioUrl(c.music_url) : null
  const coverOn = c.cover === undefined ? !!base.cover : !!c.cover
  const coverStyle = c.cover_style === 'envelope' || c.cover_style === 'card' ? c.cover_style : base.cover === 'envelope' ? 'envelope' : 'card'
  const [opened, setOpened] = useState(false)
  const [reopened, setReopened] = useState(false)
  const [dlg, setDlg] = useState(null)
  const closeDlg = useCallback(() => setDlg(null), [setDlg])
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    if (preview) return undefined
    const on = () => setStuck(window.scrollY > window.innerHeight * 0.7)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [preview])
  const music = useMusic(musicSrc, !preview && !coverOn)
  const overlay = Math.min(80, Math.max(0, Number(c.hero_overlay ?? 38))) / 100
  const banner = base.banner === true
  const bold = base.bold === true
  const cardOn = (c.schedule_style === 'card' || c.schedule_style === 'plain' ? c.schedule_style === 'card' : base.scheduleCard === true)
  const palette = lines(c.palette).map(validHex).filter(Boolean).slice(0, 6)
  const rawEvents = (Array.isArray(c.events) ? c.events : []).filter((e) => e && typeof e === 'object' && (e.venue || e.address || e.title)).slice(0, 4)
  // Older invitations only had a venue name and a map link: show them as one venue card.
  const events = rawEvents.length ? rawEvents : (data.venue || c.map_url) ? [{ title: 'Location', venue: data.venue, map_url: c.map_url }] : []
  const sec = { accent, id: art, anim, banner, bold }
  const day = parseDay(data.wedding_date)
  const faq = (Array.isArray(c.faq) ? c.faq : []).filter((x) => x && typeof x === 'object' && String(x.q ?? '').trim()).map((x) => ({ q: String(x.q).trim(), a: String(x.a ?? '').trim() })).slice(0, 8)
  const live = safeUrl(c.livestream_url)
  const firstEv = events[0]
  const dressBlock = (c.dress_code || palette.length > 0) ? <Section title="Dress Code" {...(cardOn ? { full: true } : {})} {...sec}><Palette label={c.dress_code} colors={palette} /></Section> : null
  const heroInk = heroImg ? '#FFFEFA' : ink, heroAccent = heroImg ? '#E9D5A6' : gold
  const btnBg = heroImg ? '#FFFEFA' : base.btn === 'outline' ? 'transparent' : accent
  const btnFg = heroImg ? '#0B261F' : base.btn === 'outline' ? ink : onColor(accent)
  const btnCls = 'inline-block rounded-full px-8 py-2.5 text-sm font-semibold uppercase tracking-[0.22em] @3xl:px-12 @3xl:py-3.5 @3xl:text-base'
  const btnStyle = { background: btnBg, color: btnFg, border: base.btn === 'outline' && !heroImg ? `1.5px solid ${ink}` : '1.5px solid transparent', boxShadow: base.btn === 'outline' || heroImg ? undefined : '0 6px 18px -8px rgba(0,0,0,.35)' }
  const cta = (which, label) => <button type="button" onClick={() => setDlg(which)} aria-haspopup="dialog" className={`${btnCls} cursor-pointer transition hover:scale-105`} style={btnStyle}>{label}</button>
  const topAligned = art === 'modern' && !heroImg
  const open = () => { setOpened(true); setReopened(false); music.start() }
  if (coverOn && !opened && coverStyle === 'envelope') return <EnvelopeCover art={art} bg={bg} ink={ink} accent={accent} gold={gold} nameKind={nameKind} couple={data.couple_name} monoText={monoText} preview={preview} reopened={reopened} onOpen={open} />
  if (coverOn && !opened) return <Cover base={base} art={art} bg={bg} ink={ink} accent={accent} gold={gold} nameKind={nameKind} data={data} date={date} monoSrc={monoSrc} monoText={monoText} preview={preview} onOpen={open} />
  const showCountdown = c.countdown !== false && !!data.wedding_date
  const customDesign = base.custom ? (normalizeDesign(c.custom_design) ?? starterDesign('classic', { couple: data.couple_name, date: data.wedding_date, venue: data.venue }, base)) : null
  return (
    <div className="@container w-full">
      <article className="w-full" style={{ background: bg, color: ink }}>
        {customDesign ? (
          <header className="relative isolate overflow-hidden">
            <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center px-4 py-8 @3xl:px-12 @3xl:py-14">
              <div className="w-full max-w-[30rem] overflow-hidden shadow-[0_18px_50px_-20px_rgba(0,0,0,.45)] @3xl:max-w-[38rem]"><CustomCanvas design={customDesign} mediaUrl={mediaUrl} anim={anim} /></div>
              {data.rsvp_open && <div className={`${anim ? 'ea-rise' : ''} mt-8 @3xl:mt-10`} style={{ '--d': '1s' }}>{cta('rsvp', 'RSVP')}</div>}
            </div>
          </header>
        ) : (
        <header className="relative isolate overflow-hidden" style={{ color: heroInk }}>
          {heroImg ? (<>
            <img src={heroImg} alt="" className={`absolute inset-0 -z-40 h-full w-full object-cover ${anim ? 'ea-kenburns' : ''}`} />
            <div className="absolute inset-0 -z-30" style={{ background: `linear-gradient(180deg, rgba(11,38,31,${overlay * 0.75}) 0%, rgba(11,38,31,${overlay}) 55%, rgba(11,38,31,${Math.min(0.9, overlay + 0.2)}) 100%)` }} />
            <Backdrop id={art} bg={bg} accent={accent} gold={gold} photo />
            <Drift id={art} accent={accent} />
            <div className="pointer-events-none absolute inset-3 -z-10 border @3xl:inset-6" style={{ borderColor: 'rgba(255,254,250,0.4)' }} />
          </>) : <><Backdrop id={art} bg={bg} accent={accent} gold={gold} /><Drift id={art} accent={accent} /></>}
          <div className={`mx-auto flex w-full max-w-[1440px] flex-col items-center px-8 text-center @3xl:px-12 @5xl:px-16 ${topAligned ? 'min-h-[42rem] justify-start pb-24 pt-16 @3xl:min-h-[50rem] @3xl:pt-20 @5xl:min-h-[54rem]' : art === 'loveletters' ? 'min-h-[36rem] justify-center pb-20 pt-[calc(min(34cqw,19rem)_+_3.5rem)] @3xl:min-h-[40rem] @5xl:min-h-[46rem]' : 'min-h-[36rem] justify-center py-20 @3xl:min-h-[40rem] @5xl:min-h-[46rem]'} ${art === 'boho' && !heroImg ? '!pb-56 @3xl:!pb-[24rem]' : ''} ${art === 'wildflower' && !heroImg ? '!pb-40 @3xl:!pb-48' : ''}`}>
            {(monoSrc || monoText || (!heroImg && base.emblem)) && <div className={`${anim ? 'ea-rise' : ''} mb-3 @3xl:mb-5`} style={{ '--d': '0s' }}>{monoSrc || monoText ? <MonogramMark src={monoSrc} text={monoText} gold={heroAccent} ink={heroInk} className="h-16 text-sm @3xl:h-24 @3xl:text-lg" /> : <Emblem kind={base.emblem} gold={gold} ink={ink} initials={initialsOf(data.couple_name)} className="h-14 w-auto @3xl:h-20" />}</div>}
            <p className={`${anim ? 'ea-rise' : ''} text-[0.7rem] font-medium uppercase tracking-[0.38em] @3xl:text-sm ${art === 'brown' ? 'max-w-[56%] leading-relaxed' : ''}`} style={{ color: heroImg ? heroAccent : ink, '--d': '0.1s' }}>{c.tagline || 'The wedding of'}</p>
            <Names couple={c.headline || data.couple_name} kind={nameKind} gold={heroImg ? '#E9D5A6' : gold} className={`${anim ? 'ea-rise' : ''} mt-4 @3xl:mt-6 ${NAME_SIZE[nameKind]}`} style={{ '--d': '0.3s', color: heroInk, textShadow: heroImg ? '0 2px 24px rgba(0,0,0,0.35)' : undefined }} />
            <div className={`${anim ? 'ea-rise' : ''} my-5 @3xl:my-8`} style={{ '--d': '0.55s' }}><Ornament id={art} accent={heroImg ? '#E9D5A6' : gold} className="!w-44 @3xl:!w-56" /></div>
            <HeroInfo ev={firstEv} day={parseDay(firstEv?.date) ?? day} fallbackVenue={data.venue} anim={anim} />
            {polaroidImg && <div className={`${anim ? 'ea-rise' : ''} mt-10 w-full @3xl:mt-14`} style={{ '--d': '0.95s' }}><Polaroid src={polaroidImg} /></div>}
            {archImg && <div className={`${anim ? 'ea-rise' : ''} mt-10 w-full @3xl:mt-14`} style={{ '--d': '0.95s' }}><ArchPhoto src={archImg} gold={gold} /></div>}
            {data.rsvp_open && <div className={`${anim ? 'ea-rise' : ''} mt-8 @3xl:mt-11`} style={{ '--d': '1s' }}>{cta('rsvp', 'RSVP')}</div>}
            {!topAligned && !polaroidImg && !archImg && <div className={`${anim ? 'ea-fade' : ''} absolute inset-x-0 bottom-6 flex justify-center @3xl:bottom-9`} style={{ '--d': '1.6s' }} aria-hidden="true"><svg className={`h-6 w-6 ${anim ? 'ea-bob' : ''}`} viewBox="0 0 24 24" fill="none" stroke={heroAccent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg></div>}
          </div>
        </header>
        )}
        <div className="mx-auto w-full max-w-[1440px] px-6 pb-6 pt-6 @3xl:px-12 @5xl:px-16">
          <div className="@3xl:flex @3xl:flex-wrap @3xl:justify-center @3xl:gap-6">
            {showCountdown && <Countdown date={data.wedding_date} accent={accent} id={art} anim={anim} banner={banner} />}
            {day && <DayCard day={day} time={fmtTime(firstEv?.time)} rawTime={firstEv?.time} place={firstEv ? mapQuery(firstEv) : data.venue} couple={data.couple_name} slug={data.slug} {...sec} />}
            {c.story && <Section title="Our Story" full {...sec}><p className="whitespace-pre-line">{c.story}</p></Section>}
            {events.length > 0 && <Reveal on={anim} className="@3xl:basis-full"><div className="flex flex-col gap-6 py-4 @3xl:flex-row @3xl:flex-wrap @3xl:justify-center">{events.map((ev, i) => <VenueCard key={i} inHero={i === 0} ev={ev} accent={accent} id={art} anim={anim} banner={banner} delay={i * 0.08} single={events.length === 1} />)}</div></Reveal>}
            {gallery.length > 0 && mediaUrl && <Gallery photos={gallery} mediaUrl={mediaUrl} accent={accent} gold={gold} id={art} anim={anim} banner={banner} preview={preview} />}
            {cardOn && dressBlock}
            {lines(c.schedule).length > 0 && (cardOn ? <ScheduleCard items={lines(c.schedule)} accent={accent} anim={anim} /> : <Section title="Wedding Day Timeline" full {...sec} delay={0.05}><Timeline items={lines(c.schedule)} accent={accent} anim={anim} /></Section>)}
            {!cardOn && dressBlock}
            {lines(c.entourage).length > 0 && <Section title="Our Entourage" {...sec} delay={0.12}><ul className="space-y-1">{lines(c.entourage).map((l, i) => <li key={i}>{l}</li>)}</ul></Section>}
            {c.gift_info && <Section title="Gifts" {...sec} delay={0.08}><p className="whitespace-pre-line">{c.gift_info}</p></Section>}
            {faq.length > 0 && <Section title="Questions & Answers" full {...sec}><Faq items={faq} accent={accent} /></Section>}
            {live && <Section title="Live Stream" full {...sec}><p>{c.livestream_note ? String(c.livestream_note) : "Can't make it in person? Join us online."}</p><a href={live} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block rounded-full border px-6 py-2 text-xs font-semibold uppercase tracking-[0.2em] transition hover:opacity-80 @3xl:text-sm" style={{ borderColor: accent, color: accent }}>Watch live</a></Section>}
            {(data.guestbook || data.photos) && <Section title="Memories" full {...sec}><p className="mx-auto max-w-md">{data.guestbook ? 'Leave us a wish, a memory or a message for our day.' : 'Share your photos from our day.'}</p><div className="mt-5"><button type="button" onClick={() => setDlg('guestbook')} aria-haspopup="dialog" className={`${btnCls} cursor-pointer transition hover:scale-105`} style={{ background: accent, color: onColor(accent) }}>{data.guestbook ? 'Sign our guestbook' : 'Share your photos'}</button></div></Section>}
          </div>
        </div>
        <footer className="px-6 pb-10 pt-4 text-center @3xl:pb-14"><Ornament id={art} accent={gold} className="mb-4 opacity-70" />{coverOn && coverStyle === 'envelope' && <button type="button" onClick={() => { setReopened(true); setOpened(false) }} className="mb-4 text-sm underline underline-offset-4 opacity-80 transition hover:opacity-100" style={{ color: accent }}>Open the envelope again</button>}<p className="text-[0.65rem] uppercase tracking-[0.3em] opacity-60 @3xl:text-xs">Made with EverAfter</p></footer>
        {data.rsvp_open && !preview && createPortal(<div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center"><button type="button" onClick={() => setDlg('rsvp')} aria-haspopup="dialog" tabIndex={stuck && !dlg ? 0 : -1} aria-hidden={!(stuck && !dlg)} className={`${btnCls} cursor-pointer transition duration-300 hover:scale-105 ${stuck && !dlg ? 'pointer-events-auto translate-y-0 opacity-100' : 'translate-y-6 opacity-0'}`} style={{ background: accent, color: onColor(accent), boxShadow: '0 14px 32px -10px rgba(0,0,0,.55)' }}>RSVP</button></div>, document.body)}
        <Modal open={dlg === 'rsvp'} onClose={closeDlg} kicker="RSVP" title={data.couple_name} accent={accent}><RsvpForm slug={data.slug} data={data} accent={accent} preview={preview || demo} onClose={closeDlg} /></Modal>
        <Modal open={dlg === 'guestbook'} onClose={closeDlg} kicker="Guestbook" title={data.guestbook ? 'Sign our guestbook' : 'Share your photos'} accent={accent}><GuestbookPanel slug={data.slug} data={data} accent={accent} preview={preview || demo} /></Modal>
        {musicSrc && <MusicButton playing={music.playing} onClick={music.toggle} title={c.music_title} bg={bg} accent={accent} />}
      </article>
    </div>
  )
}
