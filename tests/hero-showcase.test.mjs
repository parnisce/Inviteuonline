import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const hero = read('src/components/landing/HeroShowcase.jsx')
const css = read('src/index.css')
const tpl = read('src/data/templates.js')

test('every slide in the hero is a real template id', () => {
  const ids = [...hero.match(/SLIDE_IDS = \[([^\]]+)\]/)[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1])
  assert.ok(ids.length >= 5, 'needs enough slides to feel like a show')
  for (const id of ids) assert.match(tpl, new RegExp(`id: '${id}'`), `unknown template id ${id}`)
})

test('the card is centred once, by the inline transform (a second translate class shifts it sideways)', () => {
  assert.match(hero, /translateX\(-50%\)/)
  assert.doesNotMatch(hero, /-translate-x-1\/2/)
})

test('autoplay respects reduced motion and pauses on hover and focus', () => {
  assert.match(hero, /prefers-reduced-motion: reduce/)
  assert.match(hero, /if \(paused \|\| reduce/)
  assert.match(hero, /onFocus=\{\(\) => setPaused\(true\)\}/)
  assert.match(hero, /pointerType === 'mouse' && setPaused\(true\)/)
})

test('the carousel is operable by keyboard and labelled for screen readers', () => {
  assert.match(hero, /aria-roledescription="carousel"/)
  assert.match(hero, /ArrowRight/); assert.match(hero, /ArrowLeft/)
  assert.match(hero, /aria-label="Previous design"/); assert.match(hero, /aria-label="Next design"/)
  assert.match(hero, /role="tablist"/)
})

test('every hero animation is switched off under reduced motion', () => {
  const block = css.slice(css.lastIndexOf('/* Homepage hero motion */'))
  const reduced = block.slice(block.indexOf('@media (prefers-reduced-motion: reduce)'))
  for (const cls of ['.hero-petal', '.hero-bob', '.hero-float', '.hero-sheen', '.hero-blob', '.hero-sway', '.hero-progress', '.hero-shimmer']) {
    assert.ok(reduced.includes(cls), `${cls} is not covered by the reduced-motion rule`)
  }
})
