import Reveal from '@/components/Reveal'
import Icon from '@/components/Icon'
import { DEMO, PhoneInvite, Qr } from '@/components/Mock'

const POINTS = [
  ['qr', 'Invitation QR code', 'Print it or post it — one scan opens your wedding site.'],
  ['phone', 'Mobile invitation', 'A beautiful, fast page that looks right on every phone.'],
  ['rsvp', 'Guest RSVP experience', 'Guests confirm, pick meals and leave a note. No account needed.'],
  ['ticket', 'Individual guest QR pass', 'Each confirmed guest gets a unique pass for fast check-in.'],
]

export default function QRSection() {
  return (
    <section className="border-y border-line bg-sage/50 py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 lg:grid-cols-2">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">QR Invitations</p>
          <h2 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">One Scan. One Beautiful Invitation.</h2>
          <p className="mt-4 max-w-lg text-forest/75">Share a personalized link and QR code. Guests open your invitation instantly, RSVP in seconds, and receive a personal QR pass for the wedding day.</p>
          <ul className="mt-8 space-y-5">
            {POINTS.map(([icon, t, b]) => (
              <li key={t} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest text-gold"><Icon name={icon} className="h-5 w-5" /></span>
                <div><h3 className="font-semibold text-forest">{t}</h3><p className="text-sm text-forest/70">{b}</p></div>
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal className="flex items-center justify-center gap-6">
          <div className="rounded-2xl border border-line bg-warm p-5 text-center shadow-xl">
            <Qr value={`https://${DEMO.url}`} className="h-36 w-36" />
            <p className="mt-3 text-[0.65rem] font-semibold uppercase tracking-widest text-forest">Scan to open</p>
            <p className="max-w-full break-all px-2 text-center text-[0.65rem] text-forest/60">{DEMO.url}</p>
          </div>
          <PhoneInvite className="h-72 w-40" />
        </Reveal>
      </div>
    </section>
  )
}
