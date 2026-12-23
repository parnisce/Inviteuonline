import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import useSession from '@/lib/useSession'
import { Spinner } from '@/components/auth/ui'

const Ctx = createContext(null)
export const useWedding = () => useContext(Ctx)

/** Loads the signed-in user's wedding workspace + entitlements (UI mirror of the DB checks). */
export function WeddingProvider({ children }) {
  const { user } = useSession()
  const loc = useLocation()
  const [state, setState] = useState({ loading: true, wedding: null, role: null, ent: null, error: null })

  const load = useCallback(async () => {
    if (!user) return
    const { data, error } = await supabase.from('wedding_members').select('role, wedding:weddings(*)').eq('user_id', user.id)
    if (error) return setState({ loading: false, wedding: null, role: null, ent: null, error })
    const m = (data ?? []).find((x) => ['owner', 'partner'].includes(x.role) && x.wedding)
    if (!m) return setState({ loading: false, wedding: null, role: null, ent: null, error: null })
    const { data: ent, error: entErr } = await supabase.rpc('my_entitlements', { p_wedding: m.wedding.id })
    setState({ loading: false, wedding: m.wedding, role: m.role, ent: ent ?? null, error: entErr })
  }, [user])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  if (state.loading) return <div className="flex min-h-screen items-center justify-center text-forest"><Spinner /></div>
  if (state.error) return <div className="mx-auto max-w-md p-10 text-center text-forest"><p className="font-semibold">We couldn&rsquo;t load your workspace.</p><p className="mt-1 text-sm">{state.error.message}</p><p className="mt-2 text-xs text-forest/60">If you haven&rsquo;t yet, run migrations 003 and 004 in Supabase.</p></div>
  if (!state.wedding && !loc.pathname.startsWith('/app/onboarding')) return <Navigate to="/app/onboarding" replace />
  if (state.wedding && loc.pathname.startsWith('/app/onboarding')) return <Navigate to="/app" replace />

  const features = state.ent?.features ?? []
  const value = {
    ...state, reload: load, isOwner: state.role === 'owner',
    writable: !!state.ent?.writable,
    can: (k) => !!state.ent?.writable && features.includes(k),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** Shows children if the plan includes `feature`; otherwise an upgrade notice. (DB enforces regardless.) */
export function FeatureGate({ feature, title, children }) {
  const { can, ent } = useWedding()
  if (can(feature)) return children
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-gold/50 bg-warm p-8 text-center">
      <h2 className="font-display text-2xl font-semibold text-forest">{title} isn&rsquo;t included in your current plan</h2>
      <p className="mt-2 text-sm text-forest/75">You&rsquo;re on {ent?.plan_name ?? 'no plan'}{ent?.status ? ` (${ent.status})` : ''}. Your existing data is safe and stays available.</p>
      <a href="/app/subscription" className="mt-5 inline-block rounded-md bg-forest px-5 py-2.5 text-sm font-semibold text-warm hover:bg-deep">View plans</a>
    </div>
  )
}
