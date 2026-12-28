import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import PublicLayout from '@/components/landing/PublicLayout'

export default function NotFound() {
  useEffect(() => {
    document.title = 'Page not found · EverAfter'
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.appendChild(m)
    return () => m.remove()
  }, [])
  return (
    <PublicLayout>
      <section className="mx-auto max-w-2xl px-5 py-28 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Error 404</p>
        <h1 className="mt-3 font-display text-5xl font-medium text-forest">We can’t find that page</h1>
        <p className="mt-5 text-forest/75">The link may be old or mistyped. If you were looking for a wedding invitation, ask the couple to send the link again.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/" className="rounded-md bg-forest px-5 py-3 text-sm font-semibold text-warm hover:bg-deep">Go to the homepage</Link>
          <Link to="/templates" className="rounded-md border border-forest px-5 py-3 text-sm font-semibold text-forest hover:bg-sage/60">Browse templates</Link>
        </div>
      </section>
    </PublicLayout>
  )
}
