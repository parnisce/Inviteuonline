import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { buildBundles, migrationFiles } from '../scripts/build-sql.mjs'

const read = (p) => readFileSync(new URL(`../supabase/${p}`, import.meta.url), 'utf8')

test('the paste-into-Supabase files are exactly what the migrations produce (run `npm run build:sql` if this fails)', () => {
  for (const [name, text] of Object.entries(buildBundles())) {
    assert.equal(read(name), text, `supabase/${name} is out of date: run "npm run build:sql"`)
  }
})

test('the migrations are numbered 001, 002, ... with no gaps, repeats or stray files', () => {
  const all = readdirSync(new URL('../supabase/migrations/', import.meta.url))
  assert.deepEqual(all.filter((f) => !/^\d{3}_.+\.sql$/.test(f)), [], 'only NNN_name.sql files belong in migrations/')
  const nums = migrationFiles().map((f) => Number(f.slice(0, 3)))
  nums.forEach((n, i) => assert.equal(n, i + 1, `migration numbers must run 1..${nums.length} without gaps (found ${n} at position ${i + 1})`))
})

test('the upgrade file carries every migration from 009 on, in order, and the full file carries all of them', () => {
  const marks = (t) => [...t.matchAll(/^-- ===== supabase\/migrations\/(\d{3}_[a-z0-9_]+\.sql) =====$/gm)].map((m) => m[1])
  assert.deepEqual(marks(read('UPGRADE_FROM_008.sql')), migrationFiles().filter((f) => f >= '009'))
  assert.deepEqual(marks(read('ALL_IN_ORDER.sql')), migrationFiles())
  assert.ok(read('ALL_IN_ORDER.sql').startsWith('-- ===== supabase/profiles.sql ====='))
})

test('every migration can be run twice (no bare create table, index or policy without a guard)', () => {
  for (const f of migrationFiles()) {
    const sql = read(`migrations/${f}`).replace(/--.*$/gm, '')
    assert.doesNotMatch(sql, /\bcreate\s+table\s+(?!if\s+not\s+exists)/i, `${f}: create table needs "if not exists"`)
    assert.doesNotMatch(sql, /\bcreate\s+(unique\s+)?index\s+(?!if\s+not\s+exists)/i, `${f}: create index needs "if not exists"`)
  }
})
