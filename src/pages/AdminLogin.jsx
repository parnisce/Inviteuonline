import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '@/components/auth/AuthLayout'
import Field from '@/components/auth/Field'
import { Banner, SubmitButton } from '@/components/auth/ui'
import Turnstile, { TURNSTILE_KEY, CAPTCHA_NEEDED } from '@/components/auth/Turnstile'
import { supabase } from '@/lib/supabase'
import { EMAIL_RE, fetchRoles, friendlyAuthError, setRemember } from '@/lib/auth'
import { useSeo } from '@/lib/useSeo'

/** A separate sign-in for administrators. The role is read from the database after sign-in; anyone else is signed straight back out. */
export default function AdminLogin() {
  useSeo({ title: 'Admin sign in · Nuptera', noindex: true })
  const navigate = useNavigate()
  const [v, setV] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [banner, setBanner] = useState(null)
  const [busy, setBusy] = useState(false)
  const [captcha, setCaptcha] = useState(null)
  const [run, setRun] = useState(0)
  const set = (k) => (e) => { setV((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })) }

  const submit = async (e) => {
    e.preventDefault(); setBanner(null)
    const er = {}
    if (!EMAIL_RE.test(v.email.trim())) er.email = 'Enter a valid email address.'
    if (!v.password) er.password = 'Enter your password.'
    setErrors(er)
    if (Object.keys(er).length) return
    if (TURNSTILE_KEY && !captcha) return setBanner(CAPTCHA_NEEDED)
    setBusy(true)
    const { data, error } = await supabase.auth.signInWithPassword({ email: v.email.trim(), password: v.password, options: TURNSTILE_KEY ? { captchaToken: captcha } : undefined })
    if (error || !data.session) { setBusy(false); setRun((n) => n + 1); return setBanner(error ? friendlyAuthError(error.code, error.message) : 'Sign-in did not finish. Please try again.') }
    const { roles } = await fetchRoles(data.user.id)
    if (!roles.includes('super_admin')) {
      await supabase.auth.signOut()
      setBusy(false); setRun((n) => n + 1)
      return setBanner('This account does not have administrator access.')
    }
    setRemember(false)                       // admin sessions end when the browser closes
    navigate('/admin', { replace: true })
  }

  return (
    <AuthLayout switchLink={<>Not an administrator?{' '}<Link to="/login" className="font-semibold text-forest underline underline-offset-4">Go to the regular sign-in</Link></>}>
      <h1 className="text-center font-display text-4xl font-semibold text-forest">Admin sign in</h1>
      <p className="mt-2 text-center text-sm text-forest/75">Nuptera administration. Authorised staff only.</p>
      <form noValidate className="mt-8 space-y-4" onSubmit={submit}>
        <Field id="email" label="Email address" type="email" icon="mail" autoComplete="username" value={v.email} onChange={set('email')} error={errors.email} />
        <Field id="password" label="Password" icon="lock" revealable autoComplete="current-password" value={v.password} onChange={set('password')} error={errors.password} />
        <Turnstile onToken={setCaptcha} resetKey={run} onProblem={() => setBanner('The security check could not load. Turn off any content blocker for this site, or try another browser.')} />
        <Banner>{banner}</Banner>
        <SubmitButton busy={busy} busyText="Signing in…">Sign in to admin</SubmitButton>
      </form>
    </AuthLayout>
  )
}
