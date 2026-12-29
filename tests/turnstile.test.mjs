import test from 'node:test'
import assert from 'node:assert/strict'
import { verifyTurnstile, visitorIp } from '../supabase/functions/_shared/turnstile.ts'

const reply = (status, body) => async () => new Response(JSON.stringify(body), { status })
const req = (headers) => new Request('https://x.test/', { headers })

test('Turnstile: passes only when Cloudflare says success is exactly true', async () => {
  assert.equal(await verifyTurnstile('tok', 'secret', '1.2.3.4', reply(200, { success: true })), true)
  assert.equal(await verifyTurnstile('tok', 'secret', '1.2.3.4', reply(200, { success: false })), false)
  assert.equal(await verifyTurnstile('tok', 'secret', '1.2.3.4', reply(200, { success: 'true' })), false)
  assert.equal(await verifyTurnstile('tok', 'secret', '1.2.3.4', reply(200, {})), false)
})

test('Turnstile: never fails open (network error, bad status, bad JSON, missing token or secret)', async () => {
  assert.equal(await verifyTurnstile('tok', 'secret', 'x', async () => { throw new Error('offline') }), false)
  assert.equal(await verifyTurnstile('tok', 'secret', 'x', reply(500, { success: true })), false)
  assert.equal(await verifyTurnstile('tok', 'secret', 'x', async () => new Response('not json', { status: 200 })), false)
  assert.equal(await verifyTurnstile('', 'secret', 'x', reply(200, { success: true })), false)
  assert.equal(await verifyTurnstile('tok', '', 'x', reply(200, { success: true })), false)
  assert.equal(await verifyTurnstile('t'.repeat(3000), 'secret', 'x', reply(200, { success: true })), false)
})

test('Turnstile: sends the secret, token and visitor address to Cloudflare, and omits an unknown address', async () => {
  let sent
  const spy = async (url, init) => { sent = { url: String(url), body: init.body, method: init.method }; return new Response('{"success":true}') }
  await verifyTurnstile('tok1', 'sec1', '9.9.9.9', spy)
  assert.equal(sent.url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
  assert.equal(sent.method, 'POST')
  assert.equal(sent.body.get('secret'), 'sec1'); assert.equal(sent.body.get('response'), 'tok1'); assert.equal(sent.body.get('remoteip'), '9.9.9.9')
  await verifyTurnstile('tok2', 'sec1', 'unknown', spy)
  assert.equal(sent.body.has('remoteip'), false)
})

test('visitor address: Cloudflare header first, then the first forwarded address, else unknown', () => {
  assert.equal(visitorIp(req({ 'cf-connecting-ip': '5.5.5.5', 'x-forwarded-for': '6.6.6.6' })), '5.5.5.5')
  assert.equal(visitorIp(req({ 'x-forwarded-for': ' 6.6.6.6 , 7.7.7.7' })), '6.6.6.6')
  assert.equal(visitorIp(req({ 'x-real-ip': '8.8.8.8' })), '8.8.8.8')
  assert.equal(visitorIp(req({})), 'unknown')
  assert.ok(visitorIp(req({ 'cf-connecting-ip': 'a'.repeat(200) })).length <= 64)
})

test('guest-photo-slot function and migration 015: CAPTCHA checked before the database, slot function server-only', async () => {
  const { readFileSync } = await import('node:fs')
  const fn = readFileSync(new URL('../supabase/functions/guest-photo-slot/index.ts', import.meta.url), 'utf8')
  assert.ok(fn.indexOf('verifyTurnstile(') < fn.indexOf("rpc('request_guest_photo_upload'"))
  assert.match(fn, /captcha_required/); assert.match(fn, /captcha_failed/)
  const sql = readFileSync(new URL('../supabase/migrations/015_guest_upload_captcha.sql', import.meta.url), 'utf8')
  assert.match(sql, /revoke all on function public\.request_guest_photo_upload\(text, text\) from public, anon, authenticated;/)
  assert.match(sql, /grant execute on function public\.request_guest_photo_upload\(text, text\) to service_role;/)
  assert.doesNotMatch(sql, /grant execute[^;]*to[^;]*\banon\b/)
  assert.match(readFileSync(new URL('../supabase/config.toml', import.meta.url), 'utf8'), /\[functions\.guest-photo-slot\]\nverify_jwt = false/)
})
