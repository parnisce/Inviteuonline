import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthLayout from '@/components/auth/AuthLayout'
import Field from '@/components/auth/Field'
import { Banner, SocialButtons, SubmitButton } from '@/components/auth/ui'
import { supabase } from '@/lib/supabase'
import Turnstile, { TURNSTILE_KEY, CAPTCHA_NEEDED } from '@/components/auth/Turnstile'
import { EMAIL_RE, OAUTH, friendlyAuthError, homeFor, setRemember } from '@/lib/auth'
import { useSeo } from '@/lib/useSeo'

export default function Login() {
  useSeo({ title: 'Log in · EverAfter' })
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [values, setValues] = useState({ email: '', password: '', remember: true })
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState('idle')
  const [banner, setBanner] = useState(null)
  const [captcha, setCaptcha] = useState(null)
  const [captchaRun, setCaptchaRun] = useState(0)


  const set = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }))
    setErrors((err) => ({ ...err, [key]: undefined }))
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setBanner(null)
    const next = {}
    if (!values.email.trim()) next.email = 'Please enter your email.'
    else if (!EMAIL_RE.test(values.email)) next.email = 'That does not look like an email address.'
    if (!values.password) next.password = 'Please enter your password.'
    setErrors(next)
    if (Object.keys(next).length) return
    if (TURNSTILE_KEY && !captcha) return setBanner(CAPTCHA_NEEDED)

    setStatus('submitting')
    const { data, error } = await supabase.auth.signInWithPassword({ email: values.email.trim(), password: values.password, options: TURNSTILE_KEY ? { captchaToken: captcha } : undefined })
    if (error || !data.session) {
      setStatus('idle')
      setCaptchaRun((n) => n + 1)
      setBanner(error ? friendlyAuthError(error.code, error.message) : 'Sign-in did not finish — please try again.')
      return
    }
    setRemember(values.remember)
    const home = await homeFor(data.user.id)
    // Only same-site paths are honoured, and RequireRole still enforces access server-side data rules.
    const next_ = params.get('next')
    navigate(next_ && next_.startsWith('/') && !next_.startsWith('//') ? next_ : home, { replace: true })
  }

  const onProvider = async (provider) => {
    setBanner(null)
    setStatus('submitting')
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/auth/callback` } })
    if (error) { setStatus('idle'); setBanner(friendlyAuthError(error.code, error.message)) }
  }

  const busy = status === 'submitting'
  return (
    <AuthLayout switchLink={<>Don&rsquo;t have an account?{' '}<Link to="/register" className="font-semibold text-forest underline underline-offset-4">Create an account</Link></>}>
      <h1 className="text-center font-display text-4xl font-semibold text-forest">Welcome Back</h1>
      <p className="mt-2 text-center text-sm text-forest/75">Sign in to your EverAfter account</p>
      <form noValidate className="mt-8 space-y-4" onSubmit={onSubmit}>
        <Field id="email" label="Email address" type="email" icon="mail" placeholder="you@example.com" autoComplete="email" value={values.email} onChange={set('email')} error={errors.email} />
        <Field id="password" label="Password" icon="lock" revealable placeholder="Your password" autoComplete="current-password" value={values.password} onChange={set('password')} error={errors.password} />
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-forest"><input type="checkbox" checked={values.remember} onChange={(e) => setValues((v) => ({ ...v, remember: e.target.checked }))} className="h-4 w-4 accent-forest" />Remember me</label>
          <Link to="/forgot-password" className="font-medium text-forest underline underline-offset-4">Forgot password?</Link>
        </div>
        <Turnstile onToken={setCaptcha} resetKey={captchaRun} onProblem={() => setBanner('The security check could not load. Turn off any content blocker for this site, or try another browser.')} />
        <Banner>{banner}</Banner>
        <SubmitButton busy={busy} busyText="Signing in…">Log In</SubmitButton>
        <SocialButtons enabled={OAUTH} busy={busy} onProvider={onProvider} />
      </form>
    </AuthLayout>
  )
}
