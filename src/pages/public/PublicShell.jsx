import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useSeo } from '@/lib/useSeo'

/** Loads public wedding data via the security-definer RPC (never the tables). */
export function usePublicWedding(slug) {
  const [s, setS] = useState({ loading: true, data: null, error: null })
  useEffect(() => {
    let alive = true
    supabase.rpc('public_wedding', { p_slug: slug }).then(({ data, error }) => alive && setS({ loading: false, data, error }))
    return () => { alive = false }
  }, [slug])
  return s
}

export function Page({ children, title }) {
  // Couples' invitations are private to their guests: kept out of search results.
  useSeo({ title: title || 'Wedding invitation · EverAfter' })
  return <main className="min-h-screen bg-ivory">{children}</main>
}
export const Unavailable = ({ error }) => (
  <Page title="Invitation unavailable · EverAfter"><div className="mx-auto max-w-md px-6 py-24 text-center"><h1 className="font-display text-4xl font-semibold text-forest">This invitation isn&rsquo;t available</h1><p className="mt-3 text-forest/70">{error ? 'We couldn’t load it right now. Please try again.' : 'The link may be wrong, or the couple hasn’t published it yet.'}</p></div></Page>
)
export const Spin = () => <div className="flex min-h-screen items-center justify-center text-forest/60">Loading…</div>
