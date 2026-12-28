import { useEffect, useRef, useState } from 'react'
import { Backdrop, Names, WaxSeal, initialsOf, onColor } from '@/components/invitation/TemplateArt'

const mix = (a, b, pct) => `color-mix(in srgb, ${a} ${pct}%, ${b})`

/**
 * "Tap the seal to open" gate: a closed envelope with a wax seal. Tapping the seal lifts the flap,
 * slides the card out and then reveals the invitation. Skip jumps straight in. Also what starts the music.
 */
export default function EnvelopeCover({ art, bg, ink, accent, gold, nameKind, couple, monoText, preview, reopened, onOpen }) {
  const [opening, setOpening] = useState(false)
  const root = useRef(null)
  const timer = useRef(null)
  const initials = (monoText || initialsOf(couple).join('&')).slice(0, 5)
  const env = accent
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { if (reopened) root.current?.scrollIntoView({ block: 'start' }) }, [reopened])

  const go = () => {
    if (opening) return
    if (reduce) { onOpen(); return }
    setOpening(true)
    timer.current = setTimeout(onOpen, 1250)
  }

  const t = 'transition-all duration-[900ms] ease-[cubic-bezier(.4,0,.2,1)]'
  return (
    <div className="@container w-full" ref={root}>
      <section className={`relative isolate flex flex-col items-center justify-center overflow-hidden px-4 py-14 text-center ${preview ? 'min-h-[44rem] @3xl:min-h-[80rem]' : 'min-h-screen'}`} style={{ background: bg, color: ink }}>
        <Backdrop id={art} bg={bg} accent={accent} gold={gold} className="opacity-60" />
        <button type="button" onClick={onOpen} className="absolute right-4 top-4 z-10 rounded-full px-4 py-1.5 text-xs font-medium shadow-sm backdrop-blur transition hover:opacity-80" style={{ background: mix(bg, '#ffffff', 70), color: ink }}>Skip</button>

        <Names couple={couple} kind={nameKind} gold={gold} as="h1" className="ea-rise text-4xl leading-tight @3xl:text-6xl" style={{ '--d': '0s' }} />
        <p className="ea-rise mt-3 text-base opacity-80 @3xl:text-xl" style={{ '--d': '.15s' }}>have something to share with you</p>

        <div className="ea-rise relative mt-10 w-[min(88%,26rem)] @3xl:mt-14 @3xl:w-[min(60%,34rem)]" style={{ '--d': '.3s', perspective: '1100px' }}>
          <div className="relative aspect-[3/2] w-full drop-shadow-[0_28px_28px_rgba(20,30,50,0.28)]">
            {/* back of the envelope */}
            <div className="absolute inset-0 rounded-md" style={{ background: mix(env, '#000000', 86) }} />
            {/* the card sliding out */}
            <div className={`absolute inset-x-[7%] top-[8%] h-[84%] rounded-sm ${t}`} style={{ background: '#FFFDF8', transform: opening ? 'translateY(-58%)' : 'translateY(0)', transitionDelay: opening ? '.35s' : '0s', boxShadow: '0 2px 10px rgba(0,0,0,.15)' }}>
              <div className="mt-[14%] px-4 text-center" style={{ color: '#2A2326' }}><p className="font-display text-lg italic @3xl:text-2xl">{couple}</p><p className="mt-1 text-[0.6rem] uppercase tracking-[0.3em] opacity-60 @3xl:text-xs">together with their families</p></div>
            </div>
            {/* pocket: two sides and the bottom */}
            <div className="absolute inset-0 rounded-md" style={{ background: mix(env, '#ffffff', 92), clipPath: 'polygon(0 0,50% 52%,0 100%)' }} />
            <div className="absolute inset-0 rounded-md" style={{ background: mix(env, '#ffffff', 92), clipPath: 'polygon(100% 0,50% 52%,100% 100%)' }} />
            <div className="absolute inset-0 rounded-md" style={{ background: mix(env, '#ffffff', 86), clipPath: 'polygon(0 100%,50% 46%,100% 100%)' }} />
            {/* flap */}
            <div className={`absolute inset-x-0 top-0 h-[56%] ${t}`} style={{ transformOrigin: 'top center', transform: opening ? 'rotateX(180deg)' : 'rotateX(0)', zIndex: opening ? 0 : 3, transitionDelay: '0s', filter: 'drop-shadow(0 3px 3px rgba(0,0,0,.18))' }}>
              <div className="h-full w-full rounded-t-md" style={{ background: mix(env, '#ffffff', 100), clipPath: 'polygon(0 0,100% 0,50% 100%)' }} />
            </div>
            {/* wax seal */}
            <button type="button" onClick={go} aria-label="Open your invitation" className={`absolute left-1/2 top-[56%] z-[4] h-[27%] -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full outline-offset-4 transition-all duration-500 hover:scale-110 focus-visible:outline-2 ${opening ? 'scale-50 opacity-0' : 'ea-pulse'}`}>
              <WaxSeal tone={gold} initials={initials} ink={onColor(gold) === '#0B261F' ? '#6B4F1D' : '#3A2A10'} className="h-full w-full drop-shadow-md" />
            </button>
          </div>
        </div>

        <p className="ea-fade mt-10 text-sm tracking-wide opacity-75 @3xl:text-base" style={{ '--d': '.8s' }}>Tap the seal to open</p>
      </section>
    </div>
  )
}
