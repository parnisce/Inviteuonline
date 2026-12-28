import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthLayout from '@/components/auth/AuthLayout'
import Field from '@/components/auth/Field'
import { Banner, SocialButtons, SubmitButton } from '@/components/auth/ui'
import { supabase } from '@/lib/supabase'
import Turnstile, { TURNSTILE_KEY, CAPTCHA_NEEDED } from '@/components/auth/Turnstile'
import { EMAIL_RE, OAUTH, friendlyAuthError, homeFor, setRemember } from '@/lib/auth'
import { useSeo } from '@/lib/useSeo'

const STRENGTH_LABEL = ['', 'Weak', 'Fair', 'Good', 'Strong']
const STRENGTH_BAR = ['', 'bg-clay', 'bg-golddeep', 'bg-gold', 'bg-forest']
// UX hint only — real password rules are enforced by Supabase Auth.
function strengthOf(pw) {
  if (!pw) return 0
  let s = 1
  if (pw.length >= 10) s++
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) s++
  if (pw.length >= 14 || /[^A-Za-z0-9]/.test(pw)) s++
  return s
}

export default function Register() {
  useSeo({ title: 'Create account · EverAfter' })
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [values, setValues] = useState({ first: '', last: '', email: '', password: '', confirm: '', terms: false })
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState('idle')
  const [banner, setBanner] = useState(null)
  const [sentTo, setSentTo] = useState(null)
  const [resent, setResent] = useState(false)
  const [captcha, setCaptcha] = useState(null)
  const [captchaRun, setCaptchaRun] = useState(0)
  const captchaProblem = () => setBanner('The security check could not load. Turn off any content blocker for this site, or try another browser.')

  const strength = strengthOf(values.password)
  const set = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }))
    setErrors((err) => ({ ...err, [key]: undefined }))
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setBanner(null)
    const next = {}
    if (values.first.trim().length < 1) next.first = 'Enter your first name.'
    if (values.last.trim().length < 1) next.last = 'Enter your last name.'
    if (!values.email.trim()) next.email = 'Please enter your email.'
    else if (!EMAIL_RE.test(values.email)) next.email = 'That does not look like an email address.'
    if (values.password.length < 8) next.password = 'Use at least 8 characters.'
    if (values.confirm !== values.password) next.confirm = 'Passwords do not match.'
    if (!values.terms) next.terms = 'Please accept the Terms and Privacy Policy to continue.'
    setErrors(next)
    if (Object.keys(next).length) return
    if (TURNSTILE_KEY && !captcha) return setBanner(CAPTCHA_NEEDED)

    setStatus('submitting')
    const { data, error } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: {
        data: { first_name: values.first.trim(), last_name: values.last.trim(), full_name: `${values.first.trim()} ${values.last.trim()}`, plan_interest: params.get('plan') || undefined },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        captchaToken: TURNSTILE_KEY ? captcha : undefined,
      },
    })
    setStatus('idle')
    setCaptcha(null); setCaptchaRun((n) => n + 1)
    if (error) {
      if (/password/i.test(error.message || '') && /weak|short|least/i.test(error.message || '')) setErrors((err) => ({ ...err, password: friendlyAuthError('', 'weak') }))
      else setBanner(friendlyAuthError(error.code, error.message))
      return
    }
    // Supabase answers an already-registered email with a phantom user (no identities).
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setBanner(friendlyAuthError('user_already_exists'))
      return
    }
    if (!data.session) { setSentTo(values.email.trim()); setStatus('confirm-email'); return }
    setRemember(true)
    navigate(await homeFor(data.user.id), { replace: true })
  }

  const onResend = async () => {
    setBanner(null)
    if (TURNSTILE_KEY && !captcha) return setBanner(CAPTCHA_NEEDED)
    setStatus('resending')
    const { error } = await supabase.auth.resend({ type: 'signup', email: sentTo, options: { emailRedirectTo: `${window.location.origin}/auth/callback`, captchaToken: TURNSTILE_KEY ? captcha : undefined } })
    setStatus('confirm-email')
    setCaptcha(null); setCaptchaRun((n) => n + 1)
    if (error) setBanner(friendlyAuthError(error.code, error.message))
    else setResent(true)
  }

  const onProvider = async (provider) => {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/auth/callback` } })
    if (error) setBanner(friendlyAuthError(error.code, error.message))
  }

  const switchLink = <>Already have an account?{' '}<Link to="/login" className="font-semibold text-forest underline underline-offset-4">Log in</Link></>

  if (status === 'confirm-email' || status === 'resending') {
    return (
      <AuthLayout switchLink={switchLink}>
        <h1 className="text-center font-display text-4xl font-semibold text-forest">Check your inbox</h1>
        <p className="mt-4 text-center text-sm leading-relaxed text-forest/80">We sent a verification link to <strong>{sentTo}</strong>. Open it on this device to activate your account.</p>
        <div className="mt-6 space-y-3">
          <Turnstile onToken={setCaptcha} resetKey={captchaRun} onProblem={captchaProblem} />
          <Banner>{banner}</Banner>
          {resent && <Banner kind="ok">Another email is on its way.</Banner>}
          <button type="button" onClick={onResend} disabled={status === 'resending'} className="w-full rounded-md border border-line bg-warm px-4 py-3 text-sm font-semibold text-forest hover:border-forest disabled:opacity-60">{status === 'resending' ? 'Sending…' : 'Resend verification email'}</button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout switchLink={switchLink}>
      <h1 className="text-center font-display text-4xl font-semibold text-forest">Create your account</h1>
      <p className="mt-2 text-center text-sm text-forest/75">Start planning your wedding with EverAfter</p>
      <form noValidate className="mt-8 space-y-4" onSubmit={onSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="first" label="First name" icon="user" autoComplete="given-name" value={values.first} onChange={set('first')} error={errors.first} />
          <Field id="last" label="Last name" icon="user" autoComplete="family-name" value={values.last} onChange={set('last')} error={errors.last} />
        </div>
        <Field id="email" label="Email address" type="email" icon="mail" placeholder="you@example.com" autoComplete="email" value={values.email} onChange={set('email')} error={errors.email} />
        <div>
          <Field id="password" label="Password" icon="lock" revealable placeholder="At least 8 characters" autoComplete="new-password" value={values.password} onChange={set('password')} error={errors.password} />
          {values.password && (
            <div className="mt-2 flex items-center gap-3" aria-live="polite">
              <div className="flex h-1.5 flex-1 gap-1">{[1, 2, 3, 4].map((i) => <span key={i} className={`flex-1 rounded-full ${i <= strength ? STRENGTH_BAR[strength] : 'bg-line'}`} />)}</div>
              <span className="text-xs text-forest/70">{STRENGTH_LABEL[strength]}</span>
            </div>
          )}
        </div>
        <Field id="confirm" label="Confirm password" icon="lock" revealable autoComplete="new-password" value={values.confirm} onChange={set('confirm')} error={errors.confirm} />
        <div>
          <label className="flex items-start gap-2 text-sm text-forest">
            <input type="checkbox" checked={values.terms} onChange={(e) => { setValues((v) => ({ ...v, terms: e.target.checked })); setErrors((x) => ({ ...x, terms: undefined })) }} className="mt-0.5 h-4 w-4 accent-forest" />
            <span>I accept the <Link to="/terms" target="_blank" className="font-semibold underline underline-offset-4">Terms</Link> and <Link to="/privacy" target="_blank" className="font-semibold underline underline-offset-4">Privacy Policy</Link>.</span>
          </label>
          {errors.terms && <p role="alert" className="mt-1.5 text-xs font-medium text-clay">{errors.terms}</p>}
        </div>
        <Turnstile onToken={setCaptcha} resetKey={captchaRun} onProblem={captchaProblem} />
        <Banner>{banner}</Banner>
        <SubmitButton busy={status === 'submitting'} busyText="Creating account…">Create Account</SubmitButton>
        <SocialButtons enabled={OAUTH} busy={status === 'submitting'} onProvider={onProvider} />
      </form>
    </AuthLayout>
  )
}
