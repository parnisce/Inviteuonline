import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AGENT_IDS, buildSystemPrompt } from '../supabase/functions/_shared/ai/agents.ts'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('the internal ids did not change, so saved conversations and settings keep working', () => {
  assert.deepEqual([...AGENT_IDS], ['nia', 'budget', 'vera', 'gia', 'lumi', 'eli'])
})
test('the prompts introduce the two renamed assistants by their new names and never by the old ones', () => {
  const src = read('supabase/functions/_shared/ai/agents.ts')
  assert.match(src, /You are Nora, the Wedding Planner at Nuptera/); assert.match(src, /You are Penny, the Financial Planner at Nuptera/)
  assert.doesNotMatch(src, /You are NIA\b/); assert.doesNotMatch(src, /You are Budget\b/)
  assert.match(buildSystemPrompt({ id: 'nia' }, { today: '2027-01-10', coupleName: 'A & B', weddingDate: null, venue: null, memories: [] }), /Nora/)
})
test('the page falls back to Nora, not NIA, while the agent list loads', () => {
  const src = read('src/app/pages/AiCenter.jsx')
  assert.ok(!src.includes("'NIA'")); assert.equal((src.match(/\?\? 'Nora'/g) ?? []).length, 3)
})
test('migration 020 renames only rows that still have the original name, and is in the combined and upgrade files', () => {
  const sql = read('supabase/migrations/020_rename_assistants.sql')
  assert.match(sql, /set name = 'Nora'\s+where id = 'nia'\s+and name = 'NIA'/); assert.match(sql, /set name = 'Penny' where id = 'budget' and name = 'Budget'/)
  for (const f of ['supabase/ALL_IN_ORDER.sql', 'supabase/UPGRADE_009_TO_021.sql']) {
    const all = read(f), m = '-- ===== supabase/migrations/020_rename_assistants.sql =====\n'
    assert.ok(all.includes(m), f)
    const rest = all.slice(all.indexOf(m) + m.length), next = rest.indexOf('\n-- ===== supabase/migrations/')
    assert.equal((next === -1 ? rest : rest.slice(0, next)).trim(), sql.trim(), f)   // unchanged, up to the next migration's marker
  }
})
