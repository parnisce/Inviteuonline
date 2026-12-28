import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '@/components/auth/AuthLayout'
import { Banner, Spinner } from '@/components/auth/ui'
import { supabase } from '@/lib/supabase'
import { homeFor } from '@/lib/auth'
import { useSeo } from '@/lib/useSeo'

/** Landing page for email-verification and OAuth redirects. Also serves /go (role redirect). */
export default function AuthCallback() {
  useSeo({ title: 'Signing in · EverAfter' })
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let done = false
    const finish = async (session) => {
      if (done || !session) return
      done = true
      navigate(await homeFor(session.user.id), { replace: true })
    }
    supabase.auth.getSession().then(({ data }) => finish(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, session) => finish(session))
    const t = setTimeout(() => { if (!done) setFailed(true) }, 8000)
    return () => { clearTimeout(t); data.subscription.unsubscribe() }
  }, [navigate])

  return (
    <AuthLayout switchLink={null}>
      {failed ? (
        <>
          <Banner>That link is invalid or has expired. Please log in, or request a new verification email.</Banner>
          <Link to="/login" className="mt-4 block text-center text-sm font-semibold text-forest underline underline-offset-4">Go to log in</Link>
        </>
      ) : (
        <p className="flex items-center justify-center gap-2 text-forest"><Spinner /> Verifying&hellip;</p>
      )}
    </AuthLayout>
  )
}
