import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cleanCompany, cleanEmail, cleanToken, ignoredSettings } from '../src/data/siteEnv.js'
import { buildLegal } from '../src/data/legal.js'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('a company name or email left over from before the rename is never published', () => {
  for (const v of ['EverAfter', 'Everafter', 'ever-after', ' EVERAFTER Weddings ']) assert.equal(cleanCompany(v), '')
  for (const v of ['support@everafter.com', 'hello@EverAfter.app', 'team@ever-after.ph']) assert.equal(cleanEmail(v), '')
  assert.equal(cleanCompany('  Nuptera Inc.  '), 'Nuptera Inc.')
  assert.equal(cleanEmail(' hello@nuptera.ph '), 'hello@nuptera.ph')
})

test('an email that is not an email, or empty settings, become empty', () => {
  for (const v of ['', '  ', undefined, null, 'support', 'a@b', 'two words@x.com', 'a@b@c.com']) assert.equal(cleanEmail(v), '')
  assert.equal(cleanCompany(undefined), ''); assert.equal(cleanCompany('   '), '')
})

test('only a 32-character token turns analytics on', () => {
  const ok = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
  assert.equal(cleanToken(ok), ok); assert.equal(cleanToken(` ${ok} `), ok)
  for (const v of ['', 'short', ok + 'x', ok.slice(1), 'zz-zz-zz-zz-zz-zz-zz-zz-zz-zz-zz-zz', undefined]) assert.equal(cleanToken(v), '')
})

test('the build is told which settings were ignored', () => {
  assert.deepEqual(ignoredSettings({}), [])
  assert.deepEqual(ignoredSettings({ VITE_COMPANY_NAME: 'EverAfter', VITE_CONTACT_EMAIL: 'support@everafter.com', VITE_CF_ANALYTICS_TOKEN: 'nope' }), ['VITE_COMPANY_NAME', 'VITE_CONTACT_EMAIL', 'VITE_CF_ANALYTICS_TOKEN'])
  assert.deepEqual(ignoredSettings({ VITE_COMPANY_NAME: 'Nuptera Inc.', VITE_CONTACT_EMAIL: 'hello@nuptera.ph' }), [])
})

test('the privacy text mentions analytics only when they are on', () => {
  const on = buildLegal('privacy', { company: 'Nuptera', contactEmail: '', analytics: true })
  const off = buildLegal('privacy', { company: 'Nuptera', contactEmail: '', analytics: false })
  const text = (d) => JSON.stringify(d)
  assert.match(text(on), /Cloudflare Web Analytics/)
  assert.doesNotMatch(text(off), /Web Analytics/)
})

test('the analytics script and its content-policy allowances are wired together', () => {
  const headers = read('public/_headers')
  assert.match(headers, /script-src [^;]*https:\/\/static\.cloudflareinsights\.com/)
  assert.match(headers, /connect-src [^;]*https:\/\/cloudflareinsights\.com/)
  assert.match(read('src/main.jsx'), /initAnalytics\(\)/)
  const a = read('src/lib/analytics.js')
  assert.match(a, /admin\|app\|checkin\|coordinator\|auth/) // never on signed-in or admin areas
  assert.match(a, /if \(!SITE\.analyticsToken/)            // no token, no script
  assert.match(read('src/lib/site.js'), /cleanCompany\(env\.VITE_COMPANY_NAME\)/)
  assert.match(read('scripts/prerender.mjs'), /cleanEmail\(env\.VITE_CONTACT_EMAIL\)/)
})
