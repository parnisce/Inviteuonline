import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Brand from '@/components/Brand'
import useRole from '@/lib/useRole'
import { signOut } from '@/lib/auth'

/** Temporary landing for each role until its dashboard ships (Phase 3 /admin, Phase 4 /app). */
export default function Workspace({ title, phase }) {
  const { user, roles } = useRole()
  const navigate = useNavigate()
  useEffect(() => { document.title = `${title} · EverAfter` }, [title])
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-ivory px-5 text-center">
      <Brand />
      <h1 className="mt-8 font-display text-4xl font-semibold text-forest">{title}</h1>
      <p className="mt-2 text-forest/75">Signed in as {user?.email} ({roles.join(', ')}).</p>
      <p className="mt-1 text-sm text-forest/60">This workspace is built in {phase}.</p>
      <button type="button" onClick={async () => { await signOut(); navigate('/login', { replace: true }) }} className="mt-8 rounded-md bg-forest px-6 py-3 text-sm font-semibold text-warm hover:bg-deep">Log out</button>
    </main>
  )
}
