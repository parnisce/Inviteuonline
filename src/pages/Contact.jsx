import { useState } from 'react'
import PublicLayout from '@/components/landing/PublicLayout'
import Turnstile, { TURNSTILE_KEY, CAPTCHA_NEEDED } from '@/components/auth/Turnstile'
import { Banner, SubmitButton } from '@/components/auth/ui'
import { callFunction } from '@/lib/fn'
import { EMAIL_RE } from '@/lib/auth'
import { useSeo } from '@/lib/useSeo'

const TOPICS = [['general', 'General question'], ['sales', 'Plans and pricing'], ['support', 'Help with my account'], ['billing', 'Billing'], ['partnership', 'Partnership'], ['feedback', 'Feedback']]
const input = 'mt-1 w-full rounded-md border border-line bg-warm px-3 py-2.5 text-sm text-forest focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30'
const MESSAGES = { rate_limited: 'You have sent a few messages already. Please try again in an hour.', captcha_required: CAPTCHA_NEEDED, captcha_failed: 'The security check did not pass. Please complete it again and retry.', invalid_request: 'Please check your details and try again.' }

export default function Contact() {
  useSeo({ title: 'Contact Nuptera', description: 'Send the Nuptera team a question about plans, your account or billing. We read every message.' })
  const [v, setV] = useState({ name: '', email: '', topic: 'general', message: '', website: '' })
  const [errors, setErrors] = useState({})
  const [captcha, setCaptcha] = useState(null)
  const [run, setRun] = useState(0)
  const [banner, setBanner] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (k) => (e) => { setV((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })) }

  const submit = async (e) => {
    e.preventDefault(); setBanner(null)
    const er = {}
    if (!v.name.trim()) er.name = 'Please tell us your name.'
    if (!EMAIL_RE.test(v.email.trim())) er.email = 'Enter a valid email address so we can reply.'
    if (!v.message.trim()) er.message = 'Please write a message.'
    setErrors(er)
    if (Object.keys(er).length) return
    if (TURNSTILE_KEY && !captcha) return setBanner(CAPTCHA_NEEDED)
    setBusy(true)
    const { error } = await callFunction('contact-inquiry', { ...v, token: captcha })
    setBusy(false)
    if (TURNSTILE_KEY) { setCaptcha(null); setRun((n) => n + 1) }
    if (error) return setBanner(MESSAGES[error] ?? 'We could not send your message. Please try again in a moment.')
    setSent(true)
  }

  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl px-5 py-16 md:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Contact</p>
        <h1 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">Talk to the Nuptera team</h1>
        <p className="mt-4 leading-relaxed text-forest/80">Questions about plans, your account or billing? Send us a message and we will reply by email.</p>
        {sent ? (
          <div role="status" className="mt-8 rounded-xl border border-forest/20 bg-sage/60 p-6">
            <p className="font-display text-2xl font-semibold text-forest">Thank you. Your message is on its way.</p>
            <p className="mt-2 text-sm text-forest/80">We will reply to {v.email.trim()} as soon as we can.</p>
          </div>
        ) : (
          <form noValidate onSubmit={submit} className="mt-8 space-y-4">
            <div><label htmlFor="c-name" className="text-sm font-medium text-forest">Your name</label><input id="c-name" value={v.name} maxLength={120} autoComplete="name" onChange={set('name')} className={input} aria-invalid={!!errors.name} />{errors.name && <p className="mt-1 text-xs text-clay">{errors.name}</p>}</div>
            <div><label htmlFor="c-email" className="text-sm font-medium text-forest">Email address</label><input id="c-email" type="email" value={v.email} maxLength={254} autoComplete="email" onChange={set('email')} className={input} aria-invalid={!!errors.email} />{errors.email && <p className="mt-1 text-xs text-clay">{errors.email}</p>}</div>
            <div><label htmlFor="c-topic" className="text-sm font-medium text-forest">What is it about?</label><select id="c-topic" value={v.topic} onChange={set('topic')} className={input}>{TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div><label htmlFor="c-msg" className="text-sm font-medium text-forest">Message</label><textarea id="c-msg" rows={6} maxLength={4000} value={v.message} onChange={set('message')} className={input} aria-invalid={!!errors.message} />{errors.message && <p className="mt-1 text-xs text-clay">{errors.message}</p>}</div>
            {/* Hidden from people; bots tend to fill it, and then the message is silently dropped. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={v.website} onChange={set('website')} /></label></div>
            <Turnstile onToken={setCaptcha} resetKey={run} onProblem={() => setBanner('The security check could not load. Turn off any content blocker for this site, or try another browser.')} />
            <Banner>{banner}</Banner>
            <SubmitButton busy={busy} busyText="Sending…">Send message</SubmitButton>
          </form>
        )}
      </div>
    </PublicLayout>
  )
}
