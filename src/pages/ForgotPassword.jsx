import { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthLayout from '@/components/auth/AuthLayout'
import Field from '@/components/auth/Field'
import { Banner, SubmitButton } from '@/components/auth/ui'
import { supabase } from '@/lib/supabase'
import Turnstile, { TURNSTILE_KEY, CAPTCHA_NEEDED } from '@/components/auth/Turnstile'
import { EMAIL_RE, friendlyAuthError } from '@/lib/auth'
import { useSeo } from '@/lib/useSeo'

export default function ForgotPassword() {
  useSeo({ title: 'Forgot password · EverAfter' })
  const [email, setEmail] = useState('')
  const [error, setError] = useState()
  const [banner, setBanner] = useState(null)
  const [status, setStatus] = useState('idle')
  const [captcha, setCaptcha] = useState(null)
  const [captchaRun, setCaptchaRun] = useState(0)

  const onSubmit = async (e) => {
    e.preventDefault()
    setBanner(null)
    if (!EMAIL_RE.test(email.trim())) return setError('Enter the email on your account.')
    setError(undefined)
    if (TURNSTILE_KEY && !captcha) return setBanner(CAPTCHA_NEEDED)
    setStatus('submitting')
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password`, captchaToken: TURNSTILE_KEY ? captcha : undefined })
    setCaptchaRun((n) => n + 1)
    // Don't reveal whether the account exists; only surface rate-limit style failures.
    if (err && /rate|too many/i.test(err.message || '')) { setStatus('idle'); return setBanner(friendlyAuthError(err.code, err.message)) }
    setStatus('sent')
  }

  return (
    <AuthLayout switchLink={<Link to="/login" className="font-semibold text-forest underline underline-offset-4">Back to log in</Link>}>
      <h1 className="text-center font-display text-4xl font-semibold text-forest">Reset your password</h1>
      {status === 'sent' ? (
        <div className="mt-6"><Banner kind="ok">If an account exists for {email.trim()}, a reset link is on its way. Check your inbox and spam folder.</Banner></div>
      ) : (
        <>
          <p className="mt-2 text-center text-sm text-forest/75">Enter your email and we&rsquo;ll send you a reset link.</p>
          <form noValidate className="mt-8 space-y-4" onSubmit={onSubmit}>
            <Field id="email" label="Email address" type="email" icon="mail" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
            <Turnstile onToken={setCaptcha} resetKey={captchaRun} onProblem={() => setBanner('The security check could not load. Turn off any content blocker for this site, or try another browser.')} />
            <Banner>{banner}</Banner>
            <SubmitButton busy={status === 'submitting'} busyText="Sending…">Send reset link</SubmitButton>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
