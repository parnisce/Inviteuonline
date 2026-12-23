import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { useEffect, useRef, useState } from 'react'
import { Backdrop, Drift, Emblem, Names, Ornament, initialsOf, onColor } from '@/components/invitation/TemplateArt'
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

function Section({ title, children, full, accent, id, anim, delay }) {
  return (
    <Reveal on={anim} delay={delay} className={full ? '@3xl:basis-full' : '@3xl:basis-[calc(50%-0.75rem)] @5xl:basis-[calc(33.333%-1rem)]'}>
      <section className="h-full py-8 text-center @3xl:rounded-2xl @3xl:border @3xl:px-8 @3xl:py-10" style={{ borderColor: 'color-mix(in srgb, currentColor 16%, transparent)' }}>
        <h2 className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] @3xl:text-xs" style={{ color: accent }}>{title}</h2>
        <Ornament id={id} accent={accent} className="mt-3 opacity-80" />
        <div className={`mx-auto mt-4 text-sm leading-relaxed @3xl:text-base ${full ? 'max-w-md @3xl:max-w-3xl @3xl:text-lg' : 'max-w-md'}`}>{children}</div>
      </section>
    </Reveal>
  )
}

/**
 * Renders an invitation from plain data. Used by the builder preview and the public page.
 * All user text is rendered as text (React-escaped); links are validated with safeUrl.
 * content.hero_image  – storage path of the couple's own hero/background photo
 * content.hero_overlay – 0–80, how dark the photo is tinted so the text stays readable
 * content.animations  – false turns entrance/scroll animations off
 */
export default function InvitationView({ data, mediaUrl, preview = false }) {
  const base = styleFor(data.template)
  const art = base.id
  const theme = data.theme ?? {}
  const bg = theme.bg || base.bg, ink = theme.ink || base.ink, accent = theme.accent || base.accent, gold = theme.accent || base.gold || base.accent
  const nameKind = NAME_KIND[theme.font] ?? base.names ?? 'serif'
  const c = data.content ?? {}
  const anim = c.animations !== false
  const date = data.wedding_date ? format(new Date(`${data.wedding_date}T00:00:00`), 'MMMM d, yyyy') : null
  const lines = (v) => (Array.isArray(v) ? v : []).filter(Boolean)
  const gallery = lines(data.gallery)
  const heroImg = c.hero_image && mediaUrl ? mediaUrl(c.hero_image) : null
  const overlay = Math.min(80, Math.max(0, Number(c.hero_overlay ?? 38))) / 100
  const map = safeUrl(c.map_url) ?? (data.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.venue)}` : null)
  const heroInk = heroImg ? '#FFFEFA' : ink, heroAccent = heroImg ? '#E9D5A6' : gold
  const btnBg = heroImg ? '#FFFEFA' : base.btn === 'outline' ? 'transparent' : accent
  const btnFg = heroImg ? '#0B261F' : base.btn === 'outline' ? ink : onColor(accent)
  const btnCls = 'inline-block rounded-full px-8 py-2.5 text-sm font-semibold uppercase tracking-[0.22em] @3xl:px-12 @3xl:py-3.5 @3xl:text-base'
  const btnStyle = { background: btnBg, color: btnFg, border: base.btn === 'outline' && !heroImg ? `1.5px solid ${ink}` : '1.5px solid transparent', boxShadow: base.btn === 'outline' || heroImg ? undefined : '0 6px 18px -8px rgba(0,0,0,.35)' }
  const cta = (to, label) => (preview ? <span className={btnCls} style={btnStyle}>{label}</span> : <Link to={to} className={`${btnCls} transition hover:scale-105`} style={btnStyle}>{label}</Link>)
  const topAligned = base.id === 'modern' && !heroImg
  return (
    <div className="@container w-full">
      <article className="w-full" style={{ background: bg, color: ink }}>
        <header className="relative isolate overflow-hidden" style={{ color: heroInk }}>
          {heroImg ? (<>
            <img src={heroImg} alt="" className={`absolute inset-0 -z-20 h-full w-full object-cover ${anim ? 'ea-kenburns' : ''}`} />
            <div className="absolute inset-0 -z-10" style={{ background: `linear-gradient(180deg, rgba(11,38,31,${overlay * 0.75}) 0%, rgba(11,38,31,${overlay}) 55%, rgba(11,38,31,${Math.min(0.9, overlay + 0.2)}) 100%)` }} />
            <div className="pointer-events-none absolute inset-3 -z-10 border @3xl:inset-6" style={{ borderColor: 'rgba(255,254,250,0.4)' }} />
          </>) : <><Backdrop id={art} bg={bg} accent={accent} gold={gold} /><Drift id={art} accent={accent} /></>}
          <div className={`mx-auto flex w-full max-w-[1440px] flex-col items-center px-8 text-center @3xl:px-12 @5xl:px-16 ${topAligned ? 'min-h-[42rem] justify-start pb-24 pt-16 @3xl:min-h-[50rem] @3xl:pt-20 @5xl:min-h-[54rem]' : 'min-h-[36rem] justify-center py-20 @3xl:min-h-[40rem] @5xl:min-h-[46rem]'}`}>
            {!heroImg && base.emblem && <div className={`${anim ? 'ea-rise' : ''} mb-3 @3xl:mb-5`} style={{ '--d': '0s' }}><Emblem kind={base.emblem} gold={gold} ink={ink} initials={initialsOf(data.couple_name)} className="h-14 w-auto @3xl:h-20" /></div>}
            <p className={`${anim ? 'ea-rise' : ''} text-[0.7rem] font-medium uppercase tracking-[0.38em] @3xl:text-sm`} style={{ color: heroImg ? heroAccent : ink, '--d': '0.1s' }}>{c.tagline || 'The wedding of'}</p>
            <Names couple={c.headline || data.couple_name} kind={nameKind} gold={heroImg ? '#E9D5A6' : gold} className={`${anim ? 'ea-rise' : ''} mt-4 @3xl:mt-6 ${NAME_SIZE[nameKind]}`} style={{ '--d': '0.3s', color: heroInk, textShadow: heroImg ? '0 2px 24px rgba(0,0,0,0.35)' : undefined }} />
            <div className={`${anim ? 'ea-rise' : ''} my-5 @3xl:my-8`} style={{ '--d': '0.55s' }}><Ornament id={art} accent={heroImg ? '#E9D5A6' : gold} className="!w-44 @3xl:!w-56" /></div>
            {date && <p className={`${anim ? 'ea-rise' : ''} text-sm font-medium uppercase tracking-[0.28em] @3xl:text-xl`} style={{ '--d': '0.7s' }}>{date}</p>}
            {data.venue && <p className={`${anim ? 'ea-rise' : ''} mt-2 text-sm opacity-85 @3xl:text-lg`} style={{ '--d': '0.85s' }}>{data.venue}</p>}
            {data.rsvp_open && <div className={`${anim ? 'ea-rise' : ''} mt-8 @3xl:mt-11`} style={{ '--d': '1s' }}>{cta(`/w/${data.slug}/rsvp`, 'RSVP')}</div>}
            {!topAligned && <div className={`${anim ? 'ea-fade' : ''} absolute inset-x-0 bottom-6 flex justify-center @3xl:bottom-9`} style={{ '--d': '1.6s' }} aria-hidden="true"><svg className={`h-6 w-6 ${anim ? 'ea-bob' : ''}`} viewBox="0 0 24 24" fill="none" stroke={heroAccent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg></div>}
          </div>
        </header>
        <div className="mx-auto w-full max-w-[1440px] px-6 pb-6 pt-6 @3xl:px-12 @5xl:px-16">
          <div className="@3xl:flex @3xl:flex-wrap @3xl:justify-center @3xl:gap-6">
            {c.story && <Section title="Our Story" full accent={accent} id={art} anim={anim}><p className="whitespace-pre-line">{c.story}</p></Section>}
            {lines(c.schedule).length > 0 && <Section title="Schedule" accent={accent} id={art} anim={anim} delay={0.05}><ul className="space-y-1.5">{lines(c.schedule).map((l, i) => { const [t, ...r] = l.split('|'); return <li key={i}>{r.length ? <><b>{t.trim()}</b> — {r.join('|').trim()}</> : l}</li> })}</ul></Section>}
            {lines(c.entourage).length > 0 && <Section title="Our Entourage" accent={accent} id={art} anim={anim} delay={0.12}><ul className="space-y-1">{lines(c.entourage).map((l, i) => <li key={i}>{l}</li>)}</ul></Section>}
            {map && <Section title="Location" accent={accent} id={art} anim={anim} delay={0.19}><p>{data.venue}</p><a href={map} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block underline" style={{ color: accent }}>Open in Maps</a></Section>}
            {c.dress_code && <Section title="Dress Code" accent={accent} id={art} anim={anim}><p>{c.dress_code}</p></Section>}
            {c.gift_info && <Section title="Gifts" accent={accent} id={art} anim={anim} delay={0.08}><p className="whitespace-pre-line">{c.gift_info}</p></Section>}
          </div>
          {gallery.length > 0 && mediaUrl && <section className="py-8 text-center @3xl:py-12"><Reveal on={anim}><h2 className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] @3xl:text-xs" style={{ color: accent }}>Gallery</h2><Ornament id={art} accent={gold} className="mt-3 opacity-80" /></Reveal><div className="mt-5 flex flex-wrap justify-center gap-2 @3xl:gap-4">{gallery.map((p, i) => <Reveal key={p} on={anim} delay={(i % 4) * 0.08} className="basis-[calc(50%-0.25rem)] @3xl:basis-[calc(33.333%-0.7rem)] @5xl:basis-[calc(25%-0.75rem)]"><div className="group overflow-hidden rounded-xl"><img src={mediaUrl(p)} alt="" loading="lazy" className="aspect-square w-full object-cover transition duration-700 group-hover:scale-110" /></div></Reveal>)}</div></section>}
          {(data.guestbook || data.photos) && !preview && <Section title="Memories" full accent={accent} id={art} anim={anim}><Link to={`/w/${data.slug}/memories`} className="underline" style={{ color: accent }}>{data.guestbook ? 'Sign our guestbook' : 'Share your photos'}</Link></Section>}
        </div>
        <footer className="px-6 pb-10 pt-4 text-center @3xl:pb-14"><Ornament id={art} accent={gold} className="mb-4 opacity-70" /><p className="text-[0.65rem] uppercase tracking-[0.3em] opacity-60 @3xl:text-xs">Made with EverAfter</p></footer>
      </article>
    </div>
  )
}
