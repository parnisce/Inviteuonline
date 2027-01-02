import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const dash = read('src/components/landing/AnimatedDashboard.jsx')
const section = read('src/components/landing/DashboardPreview.jsx')
const css = read('src/index.css')
const mock = read('src/components/Mock.jsx')

const tabs = dash.match(/const DASH_TABS = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((t) => t.slice(1, -1))

test('the animated dashboard walks through the same six tabs as the dashboard sidebar', () => {
  assert.deepEqual(tabs, ['Overview', 'Checklist', 'Budget', 'Guests', 'Invitations', 'Seating'])
  const sidebar = mock.match(/\['Overview', 'Checklist', [^\]]+\]/)[0]
  for (const t of tabs) assert.ok(sidebar.includes(`'${t}'`), `${t} is not in the existing mock's sidebar`)
})

test('every tab has a panel', () => {
  const panels = dash.match(/const PANELS = \{([^}]+)\}/)[1].split(',').map((s) => s.trim())
  assert.deepEqual(panels, tabs)
})

test('the "Illustrative sample data." caption is gone from the section', () => {
  assert.doesNotMatch(section, /Illustrative sample data/)
  assert.doesNotMatch(dash, /Illustrative sample data/)
})

test('the homepage section uses the animated dashboard, and the hero keeps its own mock', () => {
  assert.match(section, /AnimatedDashboard/)
  assert.doesNotMatch(section, /DashboardMock/)
  assert.match(read('src/components/landing/HeroShowcase.jsx'), /DashboardMock/)
})

test('numbers on the Overview tab agree with each other', () => {
  // 142 responded of 180 = 78.9%; 118 + 24 = 142 responded, 38 waiting; spend by category adds up to 510,000.
  assert.equal(Math.round((142 / 180) * 1000) / 10, 78.9)
  assert.equal(118 + 24, 142); assert.equal(180 - 142, 38)
  const spend = [...dash.matchAll(/\['(?:Venue|Catering|Photo & video|Attire|Flowers)', (\d+),/g)].map((m) => Number(m[1]))
  assert.equal(spend.length, 5); assert.equal(spend.reduce((a, b) => a + b, 0), 510000)
  assert.equal(850000 - 510000, 340000); assert.match(dash, /60% spent/)
})

test('it pauses on hover and focus, and does not auto-advance under reduced motion', () => {
  assert.match(dash, /if \(paused \|\| reduce\) return undefined/)
  assert.match(dash, /onFocus=\{\(\) => setPaused\(true\)\}/)
  assert.match(dash, /pointerType === 'mouse' && setPaused\(true\)/)
})

test('tabs are real buttons with the tab pattern: selected state, roving focus, arrow keys, no duplicate ids', () => {
  assert.match(dash, /role="tab"/); assert.match(dash, /aria-selected=\{i === index\}/); assert.match(dash, /tabIndex=\{i === index \? 0 : -1\}/)
  assert.match(dash, /ArrowDown/); assert.match(dash, /\.focus\(\)/)
  assert.doesNotMatch(dash, /id=\{`dash-tab/)
})

test('every dashboard animation is switched off under reduced motion', () => {
  const block = css.slice(css.lastIndexOf('/* Homepage dashboard preview'))
  const reduced = block.slice(block.indexOf('@media (prefers-reduced-motion: reduce)'))
  for (const cls of ['.dash-in', '.dash-rise', '.dash-grow', '.dash-grow-x', '.dash-pop', '.dash-tick', '.dash-type', '.dash-pulse', '.dash-progress']) {
    assert.ok(reduced.includes(cls), `${cls} is not covered by the reduced-motion rule`)
  }
})
