import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SUGGEST_PROMPT, profileSuggestions } from '../src/lib/aiSuggest.js'
import { KIND_LABEL, buildActivity } from '../src/lib/aiActivity.js'
import { AGENT_IDS, AGENT_TOOLS, SAFETY_RULES } from '../supabase/functions/_shared/ai/agents.ts'
import { clientErrorFor } from '../supabase/functions/_shared/ai/provider.ts'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const W = { wedding_style: 'Garden', venue: 'Garden Hive Events Place Antipolo', estimated_guests: 120, total_budget: 500000 }

test('profile suggestions come only from the wedding profile and each contains its own value', () => {
  const s = profileSuggestions(W, [])
  assert.deepEqual(s.map((x) => x.key), ['style', 'venue', 'guests', 'budget'])
  assert.ok(s[0].content.includes('Garden') && s[1].content.includes('Garden Hive Events Place Antipolo') && s[2].content.includes('120') && s[3].content.includes('₱500,000'))
})

test('a note that is already saved is not suggested again, whatever its case or wording around the value', () => {
  const left = profileSuggestions(W, [{ content: 'we want a GARDEN feel' }, { content: 'Budget is ₱500,000 max' }]).map((x) => x.key)
  assert.deepEqual(left, ['venue', 'guests'])
  assert.deepEqual(profileSuggestions(W, profileSuggestions(W, []).map((x) => ({ content: x.content }))), [])   // saving all empties the list
})

test('missing, blank or zero profile values produce no suggestion', () => {
  assert.deepEqual(profileSuggestions(null), [])
  assert.deepEqual(profileSuggestions({ wedding_style: '  ', venue: null, estimated_guests: 0, total_budget: '0' }), [])
  assert.deepEqual(profileSuggestions({ venue: 'Hall' }).map((x) => x.key), ['venue'])
})

test('the ask-for-notes prompt tells the assistant to use its tool, skip saved notes and say what it suggested', () => {
  assert.match(SUGGEST_PROMPT, /save-to-memory tool/); assert.match(SUGGEST_PROMPT, /skip anything already saved/); assert.match(SUGGEST_PROMPT, /up to three/)
})

const NOW = Date.parse('2027-01-02T12:00:00Z'), iso = (mins) => new Date(NOW - mins * 60000).toISOString()
const agents = [{ id: 'nia', name: 'Nora' }, { id: 'lumi', name: 'Lumi' }]

test('activity merges chats, suggestions, decisions, memory and briefings, newest first', () => {
  const items = buildActivity({
    now: NOW, agents,
    convs: [{ id: 'c1', agent_id: 'lumi', title: 'Give me decoration ideas', updated_at: iso(5) }],
    actions: [{ id: 'a1', agent_id: 'nia', title: 'Add task: call caterer', status: 'pending', expires_at: iso(-60), created_at: iso(10) },
              { id: 'a2', agent_id: 'nia', title: 'Remember: sage and gold', status: 'executed', expires_at: iso(-60), created_at: iso(30) },
              { id: 'a3', agent_id: 'nia', title: 'Add task: old one', status: 'pending', expires_at: iso(60), created_at: iso(90) }],
    memory: [{ id: 'm1', content: 'We want sage green and gold', source: 'ai', created_at: iso(20) }, { id: 'm2', content: 'Budget is tight', source: 'user', created_at: iso(200) }],
    recs: [{ id: 'r1', kind: 'briefing', severity: 'urgent', title: 'Good morning', created_at: iso(1) }],
  })
  assert.deepEqual(items.map((i) => i.id), ['r-r1', 'c-c1', 'a-a1', 'm-m1', 'a-a2', 'a-a3', 'm-m2'])
  const by = Object.fromEntries(items.map((i) => [i.id, i]))
  assert.equal(by['c-c1'].text, 'Chat with Lumi: Give me decoration ideas')
  assert.deepEqual([by['a-a1'].text, by['a-a1'].tag, by['a-a1'].tone], ['Nora suggested: Add task: call caterer', 'waiting', 'gold'])
  assert.deepEqual([by['a-a2'].tag, by['a-a2'].tone], ['executed', 'green'])
  assert.deepEqual([by['a-a3'].tag, by['a-a3'].tone], ['expired', 'gray'])                  // pending but past its expiry
  assert.deepEqual([by['m-m1'].text, by['m-m1'].tag], ['Saved to memory: We want sage green and gold', 'AI suggestion'])
  assert.equal(by['m-m2'].tag, 'you')
  assert.deepEqual([by['r-r1'].text, by['r-r1'].tone], ['Daily briefing: Good morning', 'red'])
})

test('activity is capped, tolerates missing parts and bad dates, and shortens long text', () => {
  assert.deepEqual(buildActivity(), [])
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, content: 'x'.repeat(200), source: 'user', created_at: iso(i + 1) }))
  const items = buildActivity({ memory: many, now: NOW })
  assert.equal(items.length, 10); assert.ok(items[0].text.length < 90 && items[0].text.endsWith('…'))
  assert.equal(buildActivity({ memory: [{ id: 'z', content: 'a', created_at: 'not a date' }] }).length, 0)
  assert.equal(buildActivity({ actions: [{ id: 'q', agent_id: 'gone', title: 'T', status: 'pending', expires_at: iso(-5), created_at: iso(1) }], now: NOW })[0].text, 'An assistant suggested: T')
  assert.equal(KIND_LABEL.weekly_report, 'Weekly report')
})

test('every assistant can propose memory and is told to do so on its own, with limits and approval', () => {
  for (const id of AGENT_IDS) assert.ok(AGENT_TOOLS[id].includes('propose_save_memory'), id)
  assert.match(SAFETY_RULES, /Suggest memory notes yourself/); assert.match(SAFETY_RULES, /propose_save_memory/)
  assert.match(SAFETY_RULES, /at most three per reply/); assert.match(SAFETY_RULES, /skip anything already in the saved memory/); assert.match(SAFETY_RULES, /approve or reject it in the Approvals panel/)
  assert.match(SAFETY_RULES, /small talk/)
})

test('timeouts and rate limits get their own message; every other failure keeps the generic one', () => {
  assert.equal(clientErrorFor('provider_timeout'), 'ai_timeout'); assert.equal(clientErrorFor('provider_http_429'), 'ai_busy')
  for (const c of ['provider_http_402', 'provider_http_401', 'provider_http_500', 'provider_empty', 'provider_network', 'ai_failed']) assert.equal(clientErrorFor(c), 'ai_unavailable', c)
  assert.match(read('supabase/functions/ai-chat/index.ts'), /json\(\{ error: clientErrorFor\(code\)/)
  const page = read('src/app/pages/AiCenter.jsx'); assert.match(page, /ai_timeout:/); assert.match(page, /ai_busy:/)
})

test('the page saves profile notes as the couple\'s own, asks the assistant through the normal chat, and lists real activity', () => {
  const page = read('src/app/pages/AiCenter.jsx')
  assert.match(page, /const askForSuggestions = \(\) => \{[^}]*send\(SUGGEST_PROMPT\)/)
  assert.equal((page.match(/source: 'user', created_by/g) ?? []).length >= 3, true)          // manual add, save one, save all
  assert.match(page, /buildActivity\(\{ convs: data\?\.convs, actions: data\?\.actions, memory: data\?\.memory, recs: data\?\.recs/)
  assert.match(page, /disabled=\{!usable \|\| busy \|\| !writable\} onClick=\{askForSuggestions\}/)
  assert.equal(page.includes('Decisions you make will be listed here'), false)
})
