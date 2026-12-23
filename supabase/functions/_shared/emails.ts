// Transactional email templates. Every dynamic value is HTML-escaped. Subjects are plain text.
export const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
type D = Record<string, unknown>
const peso = (n: unknown, cur = 'PHP') => `${cur === 'PHP' ? '₱' : esc(cur) + ' '}${Number(n ?? 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
const day = (v: unknown) => { const d = new Date(String(v ?? '')); return isNaN(+d) ? '' : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Manila' }) }

function shell(app: string, title: string, bodyHtml: string, cta?: { label: string; url: string }): string {
  return `<!doctype html><html><body style="margin:0;background:#F8F5EE;font-family:Helvetica,Arial,sans-serif;color:#102F26">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFEFA;border:1px solid #E6E0D5;border-radius:16px">
<tr><td style="padding:28px 32px 0;font-family:Georgia,serif;font-size:22px;color:#102F26">EverAfter <span style="color:#C5A15B">♥</span></td></tr>
<tr><td style="padding:16px 32px 8px;font-family:Georgia,serif;font-size:28px;line-height:1.2">${esc(title)}</td></tr>
<tr><td style="padding:0 32px 8px;font-size:15px;line-height:1.6">${bodyHtml}</td></tr>
${cta ? `<tr><td style="padding:12px 32px 8px"><a href="${esc(cta.url)}" style="display:inline-block;background:#102F26;color:#FFFEFA;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">${esc(cta.label)}</a></td></tr>` : ''}
<tr><td style="padding:24px 32px 28px;font-size:12px;color:#5b6b64">Sent by EverAfter · <a href="${esc(app)}" style="color:#5b6b64">${esc(app.replace(/^https?:\/\//, ''))}</a></td></tr>
</table></td></tr></table></body></html>`
}

export function renderEmail(template: string, d: D, app: string): { subject: string; html: string } | null {
  const hi = d.name ? `Hi ${esc(d.name)},` : 'Hello,'
  const gh = d.guest ? `Dear ${esc(d.guest)},` : 'Hello,'
  const wedding = `${app}/w/${encodeURIComponent(String(d.slug ?? ''))}`
  switch (template) {
    case 'welcome': return { subject: 'Welcome to EverAfter', html: shell(app, 'Welcome to EverAfter', `<p>${hi}</p><p>Your wedding workspace${d.couple ? ` for <b>${esc(d.couple)}</b>` : ''} is ready, with a free trial and a starter checklist. Start with your guest list and budget, then design your invitation.</p>`, { label: 'Open my dashboard', url: `${app}/go` }) }
    case 'payment_receipt': return { subject: `Receipt ${d.invoice ?? ''} · EverAfter`.trim(), html: shell(app, 'Payment received', `<p>${hi}</p><p>Thank you. We received <b>${peso(d.amount, String(d.currency ?? 'PHP'))}</b> for the <b>${esc(d.plan)}</b> plan (${esc(d.billing)} billing).</p><p>Invoice: <b>${esc(d.invoice)}</b><br>Access until: <b>${esc(day(d.period_end))}</b></p>`, { label: 'View billing history', url: `${app}/app/subscription` }) }
    case 'subscription_renewal': return { subject: 'Your EverAfter subscription renewed', html: shell(app, 'Subscription renewed', `<p>${hi}</p><p>Your <b>${esc(d.plan)}</b> plan renewed (${peso(d.amount, String(d.currency ?? 'PHP'))}). Invoice <b>${esc(d.invoice)}</b>. Next renewal: <b>${esc(day(d.period_end))}</b>.</p>`, { label: 'View billing history', url: `${app}/app/subscription` }) }
    case 'payment_failed': return { subject: 'Action needed: payment failed', html: shell(app, 'We couldn’t process your payment', `<p>${hi}</p><p>Your latest payment didn’t go through. Your workspace stays fully usable until <b>${esc(day(d.grace_until))}</b>. After that it becomes read-only — your wedding data is never deleted.</p>`, { label: 'Update billing', url: `${app}/app/subscription` }) }
    case 'trial_ending': return { subject: 'Your EverAfter trial ends soon', html: shell(app, 'Your trial ends soon', `<p>${hi}</p><p>Your free trial ends on <b>${esc(day(d.ends))}</b>. Choose a plan to keep editing, publishing and collecting RSVPs.</p>`, { label: 'Choose a plan', url: `${app}/app/subscription` }) }
    case 'trial_expired': return { subject: 'Your EverAfter trial has ended', html: shell(app, 'Your trial has ended', `<p>${hi}</p><p>Your workspace is now read-only. Nothing was deleted — pick a plan and everything is editable again.</p>`, { label: 'Choose a plan', url: `${app}/app/subscription` }) }
    case 'subscription_expired': return { subject: 'Your EverAfter subscription has expired', html: shell(app, 'Subscription expired', `<p>${hi}</p><p>Your workspace is read-only until payment is received. All your data is safe.</p>`, { label: 'Renew now', url: `${app}/app/subscription` }) }
    case 'invitation_sent': return { subject: `You’re invited — ${d.couple ?? 'a wedding'}`, html: shell(app, `${d.couple ?? 'You’re invited'}`, `<p>${gh}</p><p>You are warmly invited to celebrate${d.date ? ` on <b>${esc(day(d.date))}</b>` : ''}${d.venue ? ` at <b>${esc(d.venue)}</b>` : ''}.</p><p>Please let us know if you can make it.</p>`, { label: 'View invitation & RSVP', url: `${wedding}/rsvp?g=${encodeURIComponent(String(d.token ?? ''))}` }) }
    case 'rsvp_confirmation': { const yes = d.status === 'attending'; return { subject: `RSVP received — ${d.couple ?? ''}`.trim(), html: shell(app, yes ? 'See you there!' : 'Thank you for letting us know', `<p>${gh}</p><p>${yes ? `We’ve got you down as <b>attending</b> with <b>${esc(d.count)}</b> guest(s)${d.venue ? ` at ${esc(d.venue)}` : ''}${d.date ? ` on ${esc(day(d.date))}` : ''}.` : 'We’ve recorded that you can’t make it. You will be missed.'}</p><p>Need to change your answer? Use the button below.</p>`, { label: 'Update my RSVP', url: `${wedding}/rsvp?g=${encodeURIComponent(String(d.token ?? ''))}` }) } }
    case 'guest_qr_pass': return { subject: `Your guest pass — ${d.couple ?? ''}`.trim(), html: shell(app, 'Your guest pass', `<p>${gh}</p><p>Show your personal QR pass at the entrance on the wedding day. It admits up to <b>${esc(d.count)}</b> guest(s).</p>`, { label: 'Open my QR pass', url: `${wedding}/guest-pass/${encodeURIComponent(String(d.pass_token ?? ''))}` }) }
    case 'rsvp_reminder': return { subject: `Friendly reminder to RSVP — ${d.couple ?? ''}`.trim(), html: shell(app, 'Please RSVP', `<p>${gh}</p><p>${esc(d.couple)} would love to know if you can celebrate with them${d.deadline ? ` — kindly reply by <b>${esc(day(d.deadline))}</b>` : ''}.</p>`, { label: 'RSVP now', url: `${wedding}/rsvp?g=${encodeURIComponent(String(d.token ?? ''))}` }) }
    default: return null
  }
}
