import test from 'node:test'
import assert from 'node:assert/strict'
import { PAGES, FAQS, indexablePaths, pageFor, jsonLdFor, templatePage, DEFAULT_URL } from '../src/data/seo.js'
import { TEMPLATE_LIST } from '../src/data/templates.js'
import { buildLegal } from '../src/data/legal.js'

test('every indexable page has a distinct, correctly sized title and description', () => {
  const seenT = new Set(), seenD = new Set()
  for (const p of indexablePaths()) {
    const { title, description } = pageFor(p)
    assert.ok(title && title.length <= 70, `${p} title too long (${title?.length})`)
    assert.ok(description && description.length >= 70 && description.length <= 160, `${p} description length ${description?.length}`)
    assert.ok(!seenT.has(title), `duplicate title ${title}`); seenT.add(title)
    assert.ok(!seenD.has(description), `duplicate description for ${p}`); seenD.add(description)
  }
})

test('structured data is valid JSON, uses absolute URLs and FAQ answers match the page text', () => {
  for (const p of indexablePaths()) {
    const graph = jsonLdFor(p, { url: DEFAULT_URL })
    assert.ok(graph.length > 0, `${p} has structured data`)
    const text = JSON.stringify(graph)
    assert.doesNotThrow(() => JSON.parse(text))
    for (const m of text.matchAll(/"(?:url|item|@id)":"([^"]+)"/g)) assert.match(m[1], /^https:\/\//, `${p}: ${m[1]}`)
  }
  const faq = jsonLdFor('/', { url: DEFAULT_URL }).find((x) => x['@type'] === 'FAQPage')
  assert.equal(faq.mainEntity.length, FAQS.length)
  for (const [i, [q, a]] of FAQS.entries()) { assert.equal(faq.mainEntity[i].name, q); assert.equal(faq.mainEntity[i].acceptedAnswer.text, a) }
})

test('home structured data names the product, never invents prices', () => {
  const g = jsonLdFor('/', { url: DEFAULT_URL })
  assert.ok(g.some((x) => x['@type'] === 'Organization') && g.some((x) => x['@type'] === 'WebSite') && g.some((x) => x['@type'] === 'SoftwareApplication'))
  assert.ok(!/"price"/.test(JSON.stringify(g)), 'prices come from the plans table at runtime, not from code')
})

test('every template has its own page and the sitemap list covers all of them', () => {
  const paths = indexablePaths()
  for (const t of TEMPLATE_LIST) { assert.ok(paths.includes(`/templates/preview/${t.id}`)); assert.match(templatePage(t).title, new RegExp(t.name)) }
  assert.equal(paths.length, Object.keys(PAGES).length + TEMPLATE_LIST.length)
})

test('legal text uses the configured operator and contact, and says nothing when none is set', () => {
  const a = buildLegal('privacy', { company: 'Acme Events', contactEmail: 'hi@acme.test' })
  assert.match(a.intro, /Acme Events/)
  assert.ok(a.sections.some(([, ps]) => ps.some((p) => p.includes('hi@acme.test'))))
  const b = buildLegal('terms', { company: 'EverAfter', contactEmail: '' })
  assert.doesNotMatch(JSON.stringify(b), /undefined|mailto:/)
})
