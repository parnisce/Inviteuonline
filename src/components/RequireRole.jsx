import { Navigate, useLocation } from 'react-router-dom'
import useRole from '@/lib/useRole'
import { ROLE_HOME } from '@/lib/auth'
import { Spinner } from '@/components/auth/ui'

/**
 * Route guard. UI convenience only — real protection is RLS / server functions.
 * `allow`: roles permitted here. Signed-out → /login; wrong role → that role's own home.
 */
export default function RequireRole({ allow, children }) {
  const { session, role, roles, loading } = useRole()
  const loc = useLocation()
  if (loading) return <div className="flex min-h-screen items-center justify-center text-forest"><Spinner /></div>
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />
  if (!roles.some((r) => allow.includes(r))) return <Navigate to={role ? ROLE_HOME[role] : '/login'} replace />
  return children
}
