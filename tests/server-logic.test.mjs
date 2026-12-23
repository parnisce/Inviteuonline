import test from 'node:test'
import assert from 'node:assert/strict'
import { computePrice, isBilling } from '../supabase/functions/_shared/pricing.ts'
import { timingSafeEqual, hmacSha256Hex, verifyStripeSignature } from '../supabase/functions/_shared/crypto.ts'
import { esc, renderEmail } from '../supabase/functions/_shared/emails.ts'

const plan = { id: 'pro', monthly_price: 699, annual_price: 6990 }

test('price: base, annual, discount, rounding', () => {
  assert.equal(computePrice(plan, 'monthly', 0), 699)
  assert.equal(computePrice(plan, 'annual', 0), 6990)
  assert.equal(computePrice(plan, 'monthly', 20), 559.2)
  assert.equal(computePrice({ id: 'x', monthly_price: 299.99, annual_price: 1 }, 'monthly', 33), 200.99)   // 299.99 × 0.67 = 200.9933 → cents
  assert.equal(computePrice(plan, 'monthly', 100), 0)
})
test('price: hostile or odd inputs are clamped, never negative', () => {
  assert.equal(computePrice(plan, 'monthly', -50), 699)
  assert.equal(computePrice(plan, 'monthly', 500), 0)
  assert.equal(computePrice(plan, 'monthly', Number.NaN), 699)
  assert.equal(computePrice(plan, 'monthly', 12.9), 615.12)   // fractional percent truncated to 12
})
test('price: free / missing price is not purchasable', () => {
  assert.throws(() => computePrice({ id: 'f', monthly_price: 0, annual_price: null }, 'monthly', 0), /plan_not_purchasable/)
  assert.throws(() => computePrice({ id: 'f', monthly_price: 10, annual_price: null }, 'annual', 0), /plan_not_purchasable/)
})
test('billing validator', () => { assert.ok(isBilling('annual')); assert.ok(!isBilling('weekly')); assert.ok(!isBilling(undefined)) })

test('timingSafeEqual', () => {
  assert.ok(timingSafeEqual('abc', 'abc')); assert.ok(!timingSafeEqual('abc', 'abd')); assert.ok(!timingSafeEqual('abc', 'abcd')); assert.ok(!timingSafeEqual('', 'x')); assert.ok(timingSafeEqual('', ''))
})

test('stripe signature: valid, tampered body, wrong secret, stale, malformed', async () => {
  const secret = 'whsec_test', body = '{"id":"evt_1","type":"invoice.paid"}', now = 1_800_000_000_000, t = Math.floor(now / 1000)
  const v1 = await hmacSha256Hex(secret, `${t}.${body}`)
  const header = `t=${t},v1=${v1}`
  assert.ok(await verifyStripeSignature(body, header, secret, 300, now))
  assert.ok(await verifyStripeSignature(body, `t=${t},v1=deadbeef,v1=${v1}`, secret, 300, now), 'any matching v1 is enough')
  assert.ok(!(await verifyStripeSignature(body + ' ', header, secret, 300, now)), 'tampered body')
  assert.ok(!(await verifyStripeSignature(body, header, 'whsec_other', 300, now)), 'wrong secret')
  assert.ok(!(await verifyStripeSignature(body, header, secret, 300, now + 301_000)), 'replay outside tolerance')
  assert.ok(!(await verifyStripeSignature(body, null, secret, 300, now)), 'missing header')
  assert.ok(!(await verifyStripeSignature(body, `v1=${v1}`, secret, 300, now)), 'missing timestamp')
  assert.ok(!(await verifyStripeSignature(body, `t=abc,v1=${v1}`, secret, 300, now)), 'bad timestamp')
  assert.ok(!(await verifyStripeSignature(body, header, '', 300, now)), 'empty secret')
})

test('emails: every template renders; unknown template returns null', () => {
  const app = 'https://everafter.example'
  for (const t of ['welcome', 'payment_receipt', 'subscription_renewal', 'payment_failed', 'trial_ending', 'trial_expired', 'subscription_expired', 'invitation_sent', 'rsvp_confirmation', 'guest_qr_pass', 'rsvp_reminder']) {
    const m = renderEmail(t, { name: 'Ann', guest: 'Bob', couple: 'Ann & Ben', slug: 'ann-and-ben', token: 'tok', pass_token: 'ptok', plan: 'Pro', amount: 699, invoice: 'EA-2026-000001', status: 'attending', count: 2, grace_until: '2027-01-01', ends: '2027-01-01', period_end: '2027-02-01', date: '2027-05-02', venue: 'Garden' }, app)
    assert.ok(m && m.subject && m.html.includes('EverAfter'), t)
  }
  assert.equal(renderEmail('nope', {}, app), null)
})
test('emails: HTML in user-supplied fields is escaped (no injection through names/couple/venue)', () => {
  const evil = '<script>alert(1)</script><img src=x onerror=alert(2)>"\''
  const m = renderEmail('invitation_sent', { guest: evil, couple: evil, venue: evil, slug: 'a"b', token: '"><x>' }, 'https://app.example')
  assert.ok(!m.html.includes('<script>')); assert.ok(!m.html.includes('<img src=x'))
  assert.ok(!m.html.includes('"><x>'), 'attribute breakout in link')
  assert.equal(esc('<&>"\''), '&lt;&amp;&gt;&quot;&#39;')
})
test('emails: links point at the configured app URL, invitation links carry the guest token', () => {
  const m = renderEmail('rsvp_reminder', { guest: 'Bob', couple: 'A & B', slug: 'a-and-b', token: 'abc123' }, 'https://app.example')
  assert.ok(m.html.includes('https://app.example/w/a-and-b/rsvp?g=abc123'))
})
