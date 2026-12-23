import { useEffect, useState } from 'react'
import useSession from '@/lib/useSession'
import { fetchRoles, primaryRole } from '@/lib/auth'

/** Session + roles (loaded from the database, never from client state). */
export default function useRole() {
  const { session, loading: sessionLoading, user } = useSession()
  const [state, setState] = useState({ roles: [], loaded: false })
  const userId = user?.id

  useEffect(() => {
    let alive = true
    if (!userId) return
    fetchRoles(userId).then(({ roles }) => alive && setState({ roles, loaded: true, for: userId }))
    return () => { alive = false }
  }, [userId])

  const loaded = !sessionLoading && (!userId || (state.loaded && state.for === userId))
  const roles = userId && loaded ? state.roles : []
  return { session, user, roles, role: primaryRole(roles), loading: !loaded }
}
