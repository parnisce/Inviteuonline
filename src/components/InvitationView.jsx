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
  const map = safeUrl(c.map_url) ?? (data.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.venue)}` : null)
  const Section = ({ title, children }) => <section className="px-6 py-8 text-center"><h2 className="text-[0.65rem] font-semibold uppercase tracking-[0.35em]" style={{ color: accent }}>{title}</h2><div className="mx-auto mt-3 max-w-md text-sm leading-relaxed">{children}</div></section>
  const cta = (to, label) => (preview ? <span className="inline-block rounded-full px-6 py-2.5 text-sm font-semibold" style={{ background: accent, color: bg }}>{label}</span> : <Link to={to} className="inline-block rounded-full px-6 py-2.5 text-sm font-semibold" style={{ background: accent, color: bg }}>{label}</Link>)
  return (
    <article className="w-full" style={{ background: bg, color: ink }}>
      <header className="flex min-h-[28rem] flex-col items-center justify-center px-6 py-14 text-center">
        <p className="text-[0.65rem] font-semibold uppercase tracking-[0.4em]" style={{ color: accent }}>{c.tagline || 'The wedding of'}</p>
        <h1 className={`mt-4 text-5xl leading-[1.05] ${font}`}>{c.headline || data.couple_name}</h1>
        <Heart className="my-5 h-6 w-6" />
        {date && <p className="text-sm font-semibold uppercase tracking-[0.2em]">{date}</p>}
        {data.venue && <p className="mt-1 text-sm opacity-80">{data.venue}</p>}
        {data.rsvp_open && <div className="mt-7">{cta(`/w/${data.slug}/rsvp`, 'RSVP')}</div>}
      </header>
      {c.story && <Section title="Our Story"><p className="whitespace-pre-line">{c.story}</p></Section>}
      {lines(c.schedule).length > 0 && <Section title="Schedule"><ul className="space-y-1.5">{lines(c.schedule).map((l, i) => { const [t, ...r] = l.split('|'); return <li key={i}>{r.length ? <><b>{t.trim()}</b> — {r.join('|').trim()}</> : l}</li> })}</ul></Section>}
      {lines(c.entourage).length > 0 && <Section title="Our Entourage"><ul className="space-y-1">{lines(c.entourage).map((l, i) => <li key={i}>{l}</li>)}</ul></Section>}
      {map && <Section title="Location"><p>{data.venue}</p><a href={map} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block underline" style={{ color: accent }}>Open in Maps</a></Section>}
      {c.dress_code && <Section title="Dress Code"><p>{c.dress_code}</p></Section>}
      {c.gift_info && <Section title="Gifts"><p className="whitespace-pre-line">{c.gift_info}</p></Section>}
      {lines(data.gallery).length > 0 && mediaUrl && <Section title="Gallery"><div className="grid grid-cols-2 gap-2">{lines(data.gallery).map((p) => <img key={p} src={mediaUrl(p)} alt="" loading="lazy" className="aspect-square w-full rounded-md object-cover" />)}</div></Section>}
      {(data.guestbook || data.photos) && !preview && <Section title="Memories"><Link to={`/w/${data.slug}/memories`} className="underline" style={{ color: accent }}>{data.guestbook ? 'Sign our guestbook' : 'Share your photos'}</Link></Section>}
      <footer className="px-6 py-8 text-center text-[0.65rem] uppercase tracking-[0.3em] opacity-60">Made with EverAfter</footer>
    </article>
  )
}
