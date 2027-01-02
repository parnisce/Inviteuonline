import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DATA_REQUESTS } from '../src/lib/dataRequests.js'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('the checks workflow runs lint, tests, the build, the audit and the database tests on pull requests and main', () => {
  const ci = read('.github/workflows/ci.yml')
  for (const step of ['npm ci', 'npm run lint', 'npm test', 'npm run build', 'npm audit --omit=dev', 'python tests/db/run.py', 'pip install pgserver']) assert.ok(ci.includes(step), `missing: ${step}`)
  assert.match(ci, /pull_request:/); assert.match(ci, /branches: \[main\]/)
  assert.match(ci, /node-version-file: \.node-version/)
  assert.doesNotMatch(ci, /secrets\./, 'the checks need no secrets')
})

test('dependency updates are grouped weekly and never jump a major version on their own', () => {
  const d = read('.github/dependabot.yml')
  assert.match(d, /package-ecosystem: npm/); assert.match(d, /interval: weekly/)
  assert.match(d, /version-update:semver-major/)
})

test('account deletion and data copies go to support as tickets, after a confirmation, and nothing is deleted automatically', () => {
  for (const k of ['export', 'delete']) {
    const r = DATA_REQUESTS[k]
    assert.match(r.subject, /^Data request:/)
    assert.match(r.body('a@b.ph'), /a@b\.ph/)
  }
  assert.match(DATA_REQUESTS.delete.done, /confirm with you by email before anything is deleted/)
  const page = read('src/app/pages/AccountSettings.jsx')
  assert.match(page, /DATA_REQUESTS/); assert.match(page, /<Confirm danger/)
  assert.doesNotMatch(page, /auth\.admin|deleteUser|\.delete\(\)/)
})
