import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Heart } from '@/components/Brand'

/** Real, scannable QR code (qrcode lib) rendered as an <img> data URL. */
export function Qr({ value, className = 'h-24 w-24', dark = '#102F26' }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(value, { margin: 1, width: 240, color: { dark, light: '#FFFEFA' } }).then(setSrc).catch(() => setSrc(''))
  }, [value, dark])
  return src ? <img src={src} alt={`QR code for ${value}`} className={className} /> : <div className={`${className} animate-pulse rounded bg-line`} />
}

/** Sample couple used in all marketing mock-ups. Clearly demo content. */
// The demo QR points at this site's own sample invitation, never at a domain the business does not control.
export const DEMO = { names: 'Olivia & James', url: `${typeof window === 'undefined' ? 'localhost' : window.location.host}/templates/preview/floral`, date: 'May 2, 2027' }

export function PhoneInvite({ className = '' }) {
  return (
    <div className={`overflow-hidden rounded-[1.8rem] border-[5px] border-deep bg-warm shadow-2xl ${className}`}>
      <div className="relative flex h-full flex-col items-center justify-center bg-gradient-to-b from-sage via-ivory to-warm px-4 py-6 text-center">
        <p className="text-[0.45rem] font-semibold uppercase tracking-[0.3em] text-forest/70">The Wedding of</p>
        <p className="mt-1 font-display text-2xl italic leading-none text-forest">Olivia &amp; James</p>
        <Heart className="my-2 h-4 w-4" />
        <p className="text-[0.5rem] font-semibold uppercase tracking-[0.2em] text-forest">May 2, 2027</p>
        <p className="mt-0.5 text-[0.5rem] text-forest/70">The Garden Pavilion, Antipolo</p>
        <span className="mt-3 rounded-full bg-forest px-4 py-1 text-[0.5rem] font-semibold text-warm">RSVP Now</span>
      </div>
    </div>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-lg border border-line bg-warm p-2">
      <p className="text-[0.5rem] text-forest/60">{label}</p>
      <p className="font-display text-base font-semibold leading-tight text-forest">{value}</p>
      <p className="text-[0.45rem] text-forest/50">{sub}</p>
    </div>
  )
}

/** Miniature of the couple dashboard (static demo data). */
export function DashboardMock({ className = '' }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-line bg-ivory shadow-2xl ${className}`}>
      <div className="flex h-full">
        <div className="hidden w-[22%] flex-col gap-1.5 bg-forest p-2 sm:flex">
          <Heart className="mx-auto h-4 w-4" />
          {['Overview', 'Checklist', 'Budget', 'Guests', 'Invitations', 'Seating'].map((t, i) => (
            <span key={t} className={`rounded px-1.5 py-1 text-[0.5rem] ${i === 0 ? 'bg-warm/15 text-warm' : 'text-warm/60'}`}>{t}</span>
          ))}
        </div>
        <div className="flex-1 p-3">
          <p className="font-display text-sm font-semibold text-forest">Good evening, Olivia &amp; James</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-sage p-2">
              <p className="text-[0.45rem] uppercase tracking-widest text-forest/60">Your wedding date</p>
              <p className="font-display text-3xl font-semibold leading-none text-forest">124</p>
              <p className="text-[0.5rem] text-forest/70">days to go</p>
            </div>
            <div className="rounded-lg border border-line bg-warm p-2">
              <p className="text-[0.55rem] font-semibold text-forest">Wedding planning <span className="float-right text-gold">68%</span></p>
              <div className="mt-2 h-1.5 rounded-full bg-line"><div className="h-full w-[68%] rounded-full bg-forest" /></div>
              <p className="mt-2 text-[0.45rem] text-forest/60">28 done · 13 in progress · 10 left</p>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Stat label="Total budget" value="₱850,000" sub="60% spent" />
            <Stat label="Guests responded" value="142 / 180" sub="78.9% RSVP rate" />
            <Stat label="Vendors confirmed" value="6 / 8" sub="75% booked" />
          </div>
        </div>
      </div>
    </div>
  )
}
