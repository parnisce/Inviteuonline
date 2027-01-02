import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('TemplateDemo declares t before any hook uses it (it crashed every template demo page when it did not)', () => {
  const src = read('src/pages/TemplateDemo.jsx')
  const declared = src.indexOf('const t = TEMPLATES.find')
  const used = src.indexOf('useSeo(t ?')
  assert.ok(declared > 0 && used > 0, 'expected both lines to exist')
  assert.ok(declared < used, 'const t must come before useSeo(t ? ...)')
})

test('the linter refuses code that uses a value before it is declared, and a failing lint stops the build', () => {
  const rules = JSON.parse(read('.oxlintrc.json')).rules
  assert.equal(rules['no-use-before-define'][0], 'error')
  assert.equal(rules['no-use-before-define'][1].variables, false) // ignores harmless hoisting; still flags same-scope use before declaration
  assert.equal(JSON.parse(read('package.json')).scripts.prebuild, 'oxlint --quiet src')
})
