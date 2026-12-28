import { useEffect, useRef } from 'react'

// Cloudflare Turnstile (the CAPTCHA). Supabase checks the token on the server, so a bot that skips this widget is
// still refused. With no site key configured nothing is rendered and nothing is sent, so the site keeps working.
export const TURNSTILE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim()
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let loading = null
const loadScript = () => {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SRC; s.async = true; s.defer = true
    s.onload = () => resolve(window.turnstile)
    s.onerror = () => { loading = null; reject(new Error('turnstile-blocked')) }
    document.head.appendChild(s)
  })
  return loading
}

/**
 * onToken(token | null): the one-time pass, or null when it expired or must be redone.
 * resetKey: bump it after every submit, because a token can only be used once.
 * onProblem(): the widget could not load (blocked by an extension or network); the form should say so.
 */
export default function Turnstile({ onToken, resetKey = 0, onProblem, className = '' }) {
  const box = useRef(null)
  const widget = useRef(null)
  const cb = useRef({ onToken, onProblem })
  useEffect(() => { cb.current = { onToken, onProblem } })

  useEffect(() => {
    if (!TURNSTILE_KEY) return undefined
    let gone = false
    loadScript().then((ts) => {
      if (gone || !box.current) return
      widget.current = ts.render(box.current, {
        sitekey: TURNSTILE_KEY,
        theme: 'light',
        callback: (t) => cb.current.onToken?.(t),
        'expired-callback': () => cb.current.onToken?.(null),
        'timeout-callback': () => cb.current.onToken?.(null),
        'error-callback': () => { cb.current.onToken?.(null); cb.current.onProblem?.() },
      })
    }).catch(() => cb.current.onProblem?.())
    return () => { gone = true; if (widget.current != null && window.turnstile) window.turnstile.remove(widget.current); widget.current = null }
  }, [])

  useEffect(() => {
    if (resetKey && widget.current != null && window.turnstile) { cb.current.onToken?.(null); window.turnstile.reset(widget.current) }
  }, [resetKey])

  if (!TURNSTILE_KEY) return null
  return <div ref={box} className={`flex min-h-[65px] justify-center ${className}`} />
}

/** What to tell the person when the check is missing. */
export const CAPTCHA_NEEDED = 'Please complete the security check above first.'
