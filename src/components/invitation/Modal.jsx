import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

/** Accessible popup: portal, Esc / backdrop / X to close, scroll lock, focus moves in and returns to the opener. */
export default function Modal({ open, onClose, title, kicker, accent = '#102F26', size = 'md', children }) {
  const ref = useRef(null)
  const tid = useId()
  useEffect(() => {
    if (!open) return undefined
    const opener = document.activeElement
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    const key = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])')]
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev; opener?.focus?.() }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={tid} tabIndex={-1} className={`ea-pop relative flex max-h-[92vh] w-full ${size === 'xl' ? 'max-w-5xl' : 'max-w-md'} flex-col overflow-hidden rounded-t-3xl bg-ivory text-forest shadow-2xl outline-none sm:rounded-3xl`}>
        <div className="h-1.5 shrink-0" style={{ background: accent }} />
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-4 grid h-9 w-9 place-items-center rounded-full text-xl leading-none text-forest/60 transition hover:bg-black/5 hover:text-forest">×</button>
        <div className="overflow-y-auto px-6 pb-7 pt-6">
          {kicker && <p className="text-center text-[0.65rem] font-semibold uppercase tracking-[0.3em]" style={{ color: accent }}>{kicker}</p>}
          <h2 id={tid} className="mt-1 text-center font-display text-3xl font-semibold">{title}</h2>
          {children}
        </div>
      </div>
    </div>, document.body)
}
