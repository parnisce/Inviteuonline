import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv } from '../src/app/csvParse.js'

test('csv: quotes, commas, escaped quotes, CRLF, blank lines, header normalisation', () => {
  const rows = parseCsv('First Name,Last-Name,Email\r\n"Smith, Jr.",Ann,"a@b.co"\n\n"Quote ""x""",Bob,\n')
  assert.deepEqual(rows, [{ first_name: 'Smith, Jr.', last_name: 'Ann', email: 'a@b.co' }, { first_name: 'Quote "x"', last_name: 'Bob', email: '' }])
})
test('csv: empty input', () => { assert.deepEqual(parseCsv(''), []); assert.deepEqual(parseCsv('a,b\n'), []) })

import { fitSize } from '../src/lib/image.js'
test('fitSize shrinks the longest side and keeps the ratio', () => {
  assert.deepEqual(fitSize(4800, 3200, 2400), { width: 2400, height: 1600 })
  assert.deepEqual(fitSize(3000, 6000, 2400), { width: 1200, height: 2400 })
})
test('fitSize never scales a small picture up', () => {
  assert.deepEqual(fitSize(800, 600, 2400), { width: 800, height: 600 })
})

import { normalizeDesign, normalizeLayer, resizeKeepCorner, snapCentre, starterDesign, MAX_LAYERS } from '../src/lib/customDesign.js'
test('custom design: untrusted JSON is clamped and whitelisted', () => {
  assert.equal(normalizeDesign(null), null)
  assert.equal(normalizeDesign({ layers: 'nope' }), null)
  const d = normalizeDesign({ ratio: 'weird', bg: { color: 'javascript:alert(1)', overlay: 9 }, layers: [
    { type: 'text', text: 'x'.repeat(5000), x: 9999, size: -3, font: 'comic-sans', color: 'url(evil)', anim: 'spin' },
    { type: 'script', src: 'x' }, null, 'str',
    { type: 'image', src: 'p/a.jpg', radius: 400 },
  ] })
  assert.equal(d.ratio, '3:4'); assert.equal(d.bg.color, '#FBF8F3'); assert.equal(d.bg.overlay, 0.85)
  assert.equal(d.layers.length, 2)
  const t = d.layers[0]
  assert.equal(t.text.length, 600); assert.equal(t.x, 150); assert.equal(t.size, 1); assert.equal(t.font, 'serif'); assert.equal(t.color, '#2B2B2B'); assert.equal(t.anim, 'none')
  assert.equal(d.layers[1].radius, 50)
})
test('custom design: layer count is capped and starters are valid', () => {
  const many = { layers: Array.from({ length: 200 }, () => ({ type: 'text', text: 'a' })) }
  assert.equal(normalizeDesign(many).layers.length, MAX_LAYERS)
  for (const k of ['classic', 'minimal', 'photo', 'blank']) assert.ok(normalizeDesign(starterDesign(k, { couple: 'A & B', date: '2027-05-02', venue: 'Hall' })))
  assert.equal(normalizeLayer({ type: 'shape', kind: 'nope' }).kind, 'rect')
})
test('custom design: snapping to centre and resize keeps the top-left corner fixed', () => {
  const s = snapCentre(29.5, 10, 40, 10)
  assert.equal(s.x, 30); assert.equal(s.gx, true); assert.equal(s.gy, false)
  const r = resizeKeepCorner({ x: 100, y: 100, w: 200, h: 100, rot: 0 }, 50, 25)
  assert.deepEqual([r.x, r.y, r.w, r.h], [100, 100, 250, 125])
  const q = resizeKeepCorner({ x: 100, y: 100, w: 200, h: 100, rot: 90 }, 40, 20)
  const corner = (b, rot) => { const a = rot * Math.PI / 180, cx = b.x + b.w / 2, cy = b.y + b.h / 2; return [cx + (-b.w / 2) * Math.cos(a) - (-b.h / 2) * Math.sin(a), cy + (-b.w / 2) * Math.sin(a) + (-b.h / 2) * Math.cos(a)] }
  const before = corner({ x: 100, y: 100, w: 200, h: 100 }, 90), after = corner(q, 90)
  assert.ok(Math.abs(before[0] - after[0]) < 1e-6 && Math.abs(before[1] - after[1]) < 1e-6)
})
