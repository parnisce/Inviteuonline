import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import InvitationView, { styleFor } from '@/components/InvitationView'

/** Width of the virtual desktop screen. The page is full-bleed; its content is capped at 1440px inside it. */
export const DESKTOP_W = 1600
const hide = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden'

/** Renders children at a fixed virtual width and scales the result down to fit its box (like a device emulator). */
function ScaledStage({ width, children }) {
  const box = useRef(null), inner = useRef(null)
  const [m, setM] = useState({ z: 0.5, h: 0 })
  useLayoutEffect(() => {
    const measure = () => setM({ z: Math.min(1, box.current.clientWidth / width), h: inner.current.offsetHeight })
    measure()
    const ro = new ResizeObserver(measure); ro.observe(box.current); ro.observe(inner.current)
    return () => ro.disconnect()
  }, [width])
  return (
    <div ref={box} className="w-full">
      <div style={{ width: width * m.z, height: m.h * m.z, position: 'relative' }}>
        <div ref={inner} style={{ width, transform: `scale(${m.z})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0 }}>{children}</div>
      </div>
    </div>
  )
}

function PhoneFrame({ bg, ink, height, children }) {
  const [time, setTime] = useState(() => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''))
  useEffect(() => { const t = setInterval(() => setTime(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '')), 30000); return () => clearInterval(t) }, [])
  return (
    <div className="relative mx-auto w-[22rem] max-w-full rounded-[3.1rem] bg-[#0b0f0e] p-[0.7rem] shadow-[0_30px_60px_-20px_rgba(11,38,31,0.55)] ring-1 ring-black/40" role="img" aria-label="Mobile preview of your invitation">
      <span className="absolute -left-[3px] top-28 h-8 w-[3px] rounded-l bg-[#1c2523]" aria-hidden="true" /><span className="absolute -left-[3px] top-44 h-14 w-[3px] rounded-l bg-[#1c2523]" aria-hidden="true" /><span className="absolute -right-[3px] top-36 h-20 w-[3px] rounded-r bg-[#1c2523]" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[2.5rem]" style={{ background: bg, height }}>
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex h-11 items-center justify-between px-7 text-[0.7rem] font-semibold" style={{ color: ink, background: `linear-gradient(${bg}, ${bg}00)` }}>
          <span>{time}</span>
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <svg width="16" height="10" viewBox="0 0 16 10" fill="currentColor"><rect x="0" y="6" width="3" height="4" rx=".6" /><rect x="4.3" y="4" width="3" height="6" rx=".6" /><rect x="8.6" y="2" width="3" height="8" rx=".6" /><rect x="12.9" y="0" width="3" height="10" rx=".6" /></svg>
            <svg width="24" height="11" viewBox="0 0 24 11" fill="none" stroke="currentColor"><rect x=".5" y=".5" width="20" height="10" rx="3" opacity=".5" /><rect x="2" y="2" width="14" height="7" rx="1.6" fill="currentColor" stroke="none" /><rect x="21.5" y="3.5" width="2" height="4" rx="1" fill="currentColor" stroke="none" opacity=".5" /></svg>
          </span>
        </div>
        <div className="absolute left-1/2 top-2.5 z-30 h-[1.55rem] w-[5.6rem] -translate-x-1/2 rounded-full bg-[#0b0f0e]" aria-hidden="true" />
        <div className={`h-full overflow-y-auto overscroll-contain pt-9 ${hide}`}>{children}</div>
        <div className="pointer-events-none absolute inset-x-0 bottom-1.5 z-20 flex justify-center" aria-hidden="true"><span className="h-1 w-28 rounded-full" style={{ background: ink, opacity: 0.55 }} /></div>
      </div>
    </div>
  )
}

function BrowserFrame({ url, height, stageWidth, children }) {
  return (
    <div className="w-full overflow-hidden rounded-xl border border-line bg-warm shadow-[0_24px_50px_-24px_rgba(11,38,31,0.5)]" role="img" aria-label="Desktop preview of your invitation">
      <div className="flex items-center gap-3 border-b border-line bg-ivory px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden="true"><i className="h-2.5 w-2.5 rounded-full bg-[#ec6a5e]" /><i className="h-2.5 w-2.5 rounded-full bg-[#f4bf4f]" /><i className="h-2.5 w-2.5 rounded-full bg-[#61c554]" /></span>
        <span className="mx-auto flex w-full max-w-xl items-center gap-2 truncate rounded-md border border-line bg-warm px-3 py-1 text-xs text-forest/70"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>{url}</span>
        <span className="w-12 shrink-0 text-right text-[0.65rem] text-forest/40">{stageWidth}px</span>
      </div>
      <div className={`overflow-y-auto overscroll-contain ${hide}`} style={{ height }}>
        <ScaledStage width={stageWidth}>{children}</ScaledStage>
      </div>
    </div>
  )
}

/**
 * Live invitation preview.
 *  device="mobile"  → inside a phone frame (390px-class screen).
 *  device="desktop" → inside a browser window; full-width page, content capped at 1440px (shown on a 1600px virtual screen).
 */
export default function InvitationPreview({ data, mediaUrl, audioUrl, device = 'mobile', url = '', height, stageWidth = DESKTOP_W }) {
  const base = styleFor(data.template), theme = data.theme ?? {}
  const bg = theme.bg || base.bg, ink = theme.ink || base.ink
  const view = <InvitationView data={data} mediaUrl={mediaUrl} audioUrl={audioUrl} preview />
  if (device === 'mobile') return <PhoneFrame bg={bg} ink={ink} height={height ?? 'min(78vh, 46rem)'}>{view}</PhoneFrame>
  return <BrowserFrame url={url} height={height ?? 'min(80vh, 52rem)'} stageWidth={stageWidth}>{view}</BrowserFrame>
}
