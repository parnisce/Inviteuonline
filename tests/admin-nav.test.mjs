import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GROUPS, ITEMS, titleFor } from '../src/admin/nav.js'

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const layout = readFileSync(new URL('../src/admin/AdminLayout.jsx', import.meta.url), 'utf8')
const sql = readFileSync(new URL('../supabase/migrations/017_admin_attention.sql', import.meta.url), 'utf8')

test('every sidebar item points at a real admin route', () => {
  for (const [to, label] of ITEMS) {
    if (to === '') continue
    assert.match(app, new RegExp(`path="${to}"`), `${label} (/admin/${to}) has no route`)
  }
})

test('no item appears twice and every group has a name or is the lone top entry', () => {
  const paths = ITEMS.map(([to]) => to)
  assert.equal(new Set(paths).size, paths.length)
  GROUPS.forEach((g, i) => assert.ok(g.label || i === 0, 'only the first group may be unlabelled'))
})

test('the top bar title follows the address, including a single couple page', () => {
  assert.equal(titleFor('/admin'), 'Dashboard')
  assert.equal(titleFor('/admin/'), 'Dashboard')
  assert.equal(titleFor('/admin/inquiries'), 'Inquiries')
  assert.equal(titleFor('/admin/clients'), 'Couples')
  assert.equal(titleFor('/admin/clients/some-id'), 'Couple')
  assert.equal(titleFor('/admin/does-not-exist'), 'Admin')
})

test('badge keys all exist in the admin_attention report', () => {
  for (const [, , , key] of ITEMS.filter((i) => i[3])) assert.match(sql, new RegExp(`'${key}'`), `${key} missing from admin_attention()`)
})

test('the attention report is super-admin only and returns counts only', () => {
  assert.match(sql, /is_super_admin\(\)/)
  assert.match(sql, /revoke all on function public\.admin_attention\(\) from public, anon/)
  assert.doesNotMatch(sql, /\bemail\b\s*,|full_name|message\s*,/, 'must not select personal data')
})

test('the layout takes its badge counts from admin_attention and signs out to the admin login', () => {
  assert.match(layout, /rpc\('admin_attention'\)/)
  assert.match(layout, /navigate\('\/admin\/login'/)
})
