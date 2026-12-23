import { useEffect } from 'react'
import PublicLayout from '@/components/landing/PublicLayout'

const COPY = {
  terms: ['Terms and Conditions', 'Draft terms for development. These must be reviewed and replaced by your legal counsel before launch.'],
  privacy: ['Privacy Policy', 'Draft privacy policy for development. This must be reviewed and replaced by your legal counsel before launch (including Philippine Data Privacy Act obligations).'],
}

export default function LegalPage({ kind }) {
  const [title, body] = COPY[kind]
  useEffect(() => { document.title = `${title} · EverAfter` }, [title])
  return (
    <PublicLayout>
      <section className="mx-auto max-w-3xl px-5 py-20">
        <h1 className="font-display text-5xl font-medium text-forest">{title}</h1>
        <p className="mt-6 rounded-xl border border-gold/50 bg-warm p-5 text-forest/80">{body}</p>
      </section>
    </PublicLayout>
  )
}
