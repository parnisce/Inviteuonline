import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { Heart } from '@/components/Brand'
import { TEMPLATES } from '@/data/templates'

export const FONTS = { serif: 'font-display', script: 'font-display italic', sans: 'font-sans' }
/** Only http(s) links are allowed from user-supplied content. */
export const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null } catch { return null } }
export const styleFor = (template) => TEMPLATES.find((t) => t.id === template) ?? TEMPLATES.find((t) => template?.includes?.(t.id)) ?? TEMPLATES[3]

/**
 * Renders an invitation from plain data. Used by the builder preview and the public page.
 * All user text is rendered as text (React-escaped); links are validated with safeUrl.
 */
export default function InvitationView({ data, mediaUrl, preview = false }) {
  const base = styleFor(data.template)
  const theme = data.theme ?? {}
  const bg = theme.bg || base.bg, ink = theme.ink || base.ink, accent = theme.accent || base.accent
  const font = FONTS[theme.font] ?? (base.font === 'sans' ? FONTS.sans : base.font === 'italic' ? FONTS.script : FONTS.serif)
  const c = data.content ?? {}
  const date = data.wedding_date ? format(new Date(`${data.wedding_date}T00:00:00`), 'EEEE, MMMM d, yyyy') : null
  const lines = (v) => (Array.isArray(v) ? v : []).filter(Boolean)
  const gallery = lines(data.gallery)
  const heroImg = gallery[0] && mediaUrl ? mediaUrl(gallery[0]) : null
  const map = safeUrl(c.map_url) ?? (data.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.venue)}` : null)
  // Layout adapts to the width of its CONTAINER (phone frame, browser frame or the real page), not the screen.
  const Section = ({ title, children, full }) => (
    <section className={`px-0 py-8 text-center @3xl:rounded-2xl @3xl:border @3xl:px-8 @3xl:py-10 ${full ? '@3xl:basis-full' : '@3xl:basis-[calc(50%-0.75rem)] @5xl:basis-[calc(33.333%-1rem)]'}`} style={{ borderColor: 'color-mix(in srgb, currentColor 16%, transparent)' }}>
      <h2 className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] @3xl:text-xs" style={{ color: accent }}>{title}</h2>
      <div className={`mx-auto mt-3 text-sm leading-relaxed @3xl:mt-4 @3xl:text-base ${full ? 'max-w-md @3xl:max-w-3xl @3xl:text-lg' : 'max-w-md'}`}>{children}</div>
    </section>
  )
  const cta = (to, label) => (preview ? <span className="inline-block rounded-full px-6 py-2.5 text-sm font-semibold @3xl:px-9 @3xl:py-3.5 @3xl:text-base" style={{ background: accent, color: bg }}>{label}</span> : <Link to={to} className="inline-block rounded-full px-6 py-2.5 text-sm font-semibold @3xl:px-9 @3xl:py-3.5 @3xl:text-base" style={{ background: accent, color: bg }}>{label}</Link>)
  const split = !!heroImg
  return (
    <div className="@container w-full">
      <article className="w-full" style={{ background: bg, color: ink }}>
        <header>
          <div className={`mx-auto grid w-full max-w-[1440px] items-center gap-8 px-6 py-12 @3xl:px-12 @3xl:py-16 @5xl:min-h-[44rem] @5xl:px-16 ${split ? '@5xl:grid-cols-2 @5xl:gap-16' : 'min-h-[26rem]'}`}>
            {heroImg && <img src={heroImg} alt="" className="order-first aspect-[4/3] w-full rounded-3xl object-cover shadow-lg @5xl:order-last @5xl:aspect-[4/5]" />}
            <div className={`text-center ${split ? '@5xl:text-left' : ''}`}>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.4em] @3xl:text-sm" style={{ color: accent }}>{c.tagline || 'The wedding of'}</p>
              <h1 className={`mt-4 text-5xl leading-[1.05] @3xl:text-7xl @5xl:text-8xl ${font}`}>{c.headline || data.couple_name}</h1>
              <div className={`my-5 flex justify-center @3xl:my-7 ${split ? '@5xl:justify-start' : ''}`}><Heart className="h-6 w-6 @3xl:h-8 @3xl:w-8" /></div>
              {date && <p className="text-sm font-semibold uppercase tracking-[0.2em] @3xl:text-lg">{date}</p>}
              {data.venue && <p className="mt-1 text-sm opacity-80 @3xl:text-lg">{data.venue}</p>}
              {data.rsvp_open && <div className="mt-7 @3xl:mt-10">{cta(`/w/${data.slug}/rsvp`, 'RSVP')}</div>}
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-[1440px] px-6 pb-6 @3xl:px-12 @5xl:px-16">
          <div className="@3xl:flex @3xl:flex-wrap @3xl:justify-center @3xl:gap-6">
            {c.story && <Section title="Our Story" full><p className="whitespace-pre-line">{c.story}</p></Section>}
            {lines(c.schedule).length > 0 && <Section title="Schedule"><ul className="space-y-1.5">{lines(c.schedule).map((l, i) => { const [t, ...r] = l.split('|'); return <li key={i}>{r.length ? <><b>{t.trim()}</b> — {r.join('|').trim()}</> : l}</li> })}</ul></Section>}
            {lines(c.entourage).length > 0 && <Section title="Our Entourage"><ul className="space-y-1">{lines(c.entourage).map((l, i) => <li key={i}>{l}</li>)}</ul></Section>}
            {map && <Section title="Location"><p>{data.venue}</p><a href={map} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block underline" style={{ color: accent }}>Open in Maps</a></Section>}
            {c.dress_code && <Section title="Dress Code"><p>{c.dress_code}</p></Section>}
            {c.gift_info && <Section title="Gifts"><p className="whitespace-pre-line">{c.gift_info}</p></Section>}
          </div>
          {gallery.length > 0 && mediaUrl && <section className="py-8 text-center @3xl:py-12"><h2 className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] @3xl:text-xs" style={{ color: accent }}>Gallery</h2><div className="mt-4 flex flex-wrap justify-center gap-2 @3xl:gap-4">{gallery.map((p) => <div key={p} className="basis-[calc(50%-0.25rem)] @3xl:basis-[calc(33.333%-0.7rem)] @5xl:basis-[calc(25%-0.75rem)]"><img src={mediaUrl(p)} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover" /></div>)}</div></section>}
          {(data.guestbook || data.photos) && !preview && <Section title="Memories" full><Link to={`/w/${data.slug}/memories`} className="underline" style={{ color: accent }}>{data.guestbook ? 'Sign our guestbook' : 'Share your photos'}</Link></Section>}
        </div>
        <footer className="px-6 py-8 text-center text-[0.65rem] uppercase tracking-[0.3em] opacity-60 @3xl:py-12 @3xl:text-xs">Made with EverAfter</footer>
      </article>
    </div>
  )
}
