import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const SRC = read('public/heal.js')

// Runs the real script against a fake browser. `responses` are consumed one per fetch (a single value repeats).
function boot({ responses = [], storage = {}, blocked = false } = {}) {
  const timers = [], fetched = [], log = { reloads: 0 }
  let handler = null, i = 0
  const store = { ...storage }
  const sessionStorage = blocked ? { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
    : { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v } }
  const ctx = {
    URL, Number, String, Promise,
    window: { addEventListener: (type, fn, capture) => { assert.equal(type, 'error'); assert.equal(capture, true); handler = fn } },
    location: { origin: 'https://site.test', href: 'https://site.test/w/a-b', reload: () => { log.reloads++ } },
    sessionStorage,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length },
    fetch: (url, opts) => {
      fetched.push({ url, opts })
      const r = Array.isArray(responses) ? responses[Math.min(i++, responses.length - 1)] : responses
      if (r === 'network-error') return Promise.reject(new Error('offline'))
      return Promise.resolve({ ok: r.ok ?? true, headers: { get: (h) => (h.toLowerCase() === 'content-type' ? r.type : null) } })
    },
  }
  vm.runInNewContext(SRC, ctx)
  const fail = (el) => handler({ target: el })
  const flush = async () => { for (let k = 0; k < 6; k++) await Promise.resolve() }
  return { fail, flush, timers, fetched, log, store, has: () => handler !== null }
}
const css = (href = 'https://site.test/assets/index-ABC.css') => ({ tagName: 'LINK', rel: 'stylesheet', href })
const js = (src = 'https://site.test/assets/index-ABC.js') => ({ tagName: 'SCRIPT', src })
const OK_CSS = { type: 'text/css; charset=utf-8' }, HTML = { type: 'text/html; charset=utf-8' }

test('a stylesheet that fails to load is fetched fresh, and the page reloads once the real file arrives', async () => {
  const b = boot({ responses: [OK_CSS] }); b.fail(css()); await b.flush()
  assert.equal(JSON.stringify(b.fetched), JSON.stringify([{ url: 'https://site.test/assets/index-ABC.css', opts: { cache: 'reload' } }]))   // plain-data compare: objects made inside the sandbox have another prototype
  assert.equal(b.log.reloads, 1); assert.equal(b.store['nuptera.heal'], '1')
})

test('while the server still answers with HTML it waits 2s, 5s and 10s, tries four times in all, then stops without reloading', async () => {
  const b = boot({ responses: [HTML] }); b.fail(css()); await b.flush()
  for (let k = 0; k < 3; k++) { assert.equal(b.timers.length, k + 1); b.timers[k].fn(); await b.flush() }
  assert.deepEqual(b.timers.map((t) => t.ms), [2000, 5000, 10000]); assert.equal(b.fetched.length, 4)
  assert.equal(b.timers.length, 3); assert.equal(b.log.reloads, 0)
})

test('it keeps trying after a network error and reloads when the file finally arrives', async () => {
  const b = boot({ responses: ['network-error', HTML, OK_CSS] }); b.fail(css()); await b.flush()
  b.timers[0].fn(); await b.flush(); b.timers[1].fn(); await b.flush()
  assert.equal(b.fetched.length, 3); assert.equal(b.log.reloads, 1)
})

test('a failed built script is healed too, but only a JavaScript answer counts', async () => {
  const bad = boot({ responses: [{ type: 'text/css' }] }); bad.fail(js()); await bad.flush(); assert.equal(bad.log.reloads, 0)
  const good = boot({ responses: [{ type: 'text/javascript; charset=utf-8' }] }); good.fail(js()); await good.flush(); assert.equal(good.log.reloads, 1)
  const alt = boot({ responses: [{ type: 'application/javascript' }] }); alt.fail(js()); await alt.flush(); assert.equal(alt.log.reloads, 1)
})

test('it ignores everything that is not a built file of this site', async () => {
  const b = boot({ responses: [OK_CSS] })
  for (const el of [
    css('https://fonts.googleapis.com/css2?family=Inter'), css('https://other.test/assets/x.css'), css('https://site.test/favicon.svg'),
    { tagName: 'LINK', rel: 'icon', href: 'https://site.test/assets/icon.png' }, { tagName: 'LINK', rel: 'preconnect', href: 'https://site.test/assets/' },
    { tagName: 'IMG', src: 'https://site.test/assets/photo.png' }, js('https://challenges.cloudflare.com/turnstile/v0/api.js'), null, undefined, {},
  ]) b.fail(el)
  await b.flush(); assert.equal(b.fetched.length, 0); assert.equal(b.log.reloads, 0)
})

test('it never reloads more than twice per visit, and the same file is only handled once', async () => {
  const done = boot({ responses: [OK_CSS], storage: { 'nuptera.heal': '2' } }); done.fail(css()); await done.flush()
  assert.equal(done.fetched.length, 0); assert.equal(done.log.reloads, 0)
  const once = boot({ responses: [HTML] }); once.fail(css()); once.fail(css()); once.fail(css('https://site.test/assets/index-ABC.css?x=1')); await once.flush()
  assert.equal(once.fetched.length, 2)          // the repeat of the first address is skipped; a different address is its own file
  const one = boot({ responses: [OK_CSS], storage: { 'nuptera.heal': '1' } }); one.fail(css()); await one.flush(); assert.equal(one.log.reloads, 1); assert.equal(one.store['nuptera.heal'], '2')
})

test('it still works when the browser blocks storage', async () => {
  const b = boot({ responses: [OK_CSS], blocked: true }); b.fail(css()); await b.flush(); assert.equal(b.log.reloads, 1)
})

test('every page loads it, ahead of the app, and the content policy allows it', () => {
  const html = read('index.html')
  assert.match(html, /<script src="\/heal\.js"><\/script>/)
  assert.ok(html.indexOf('/heal.js') < html.indexOf('/src/main.jsx'))
  assert.match(read('public/_headers'), /script-src 'self'/)
  assert.equal(read('public/heal.js').includes('eval('), false)
})
