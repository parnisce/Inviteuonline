import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DEFAULT_MODELS, ProviderError, fromOpenAiResponse, isModelFor, openRouterProvider, resolveModel, selectProvider, toOpenAiMessages, toOpenAiTools } from '../supabase/functions/_shared/ai/provider.ts'
import { runAgent } from '../supabase/functions/_shared/ai/loop.ts'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const choice = (message, finish = 'stop', usage = { prompt_tokens: 11, completion_tokens: 7 }) => ({ choices: [{ message, finish_reason: finish }], usage })
const req = { model: 'anthropic/claude-sonnet-5.6', system: 'sys', messages: [{ role: 'user', content: 'hi' }], tools: [] }

// ---------- translation ----------
test('messages: system first, then plain text, tool calls and tool results in the OpenAI shape', () => {
  const out = toOpenAiMessages('SYS', [
    { role: 'user', content: 'How much is left?' },
    { role: 'assistant', content: [{ type: 'text', text: 'Let me check.' }, { type: 'tool_use', id: 'c1', name: 'get_wedding_budget', input: { a: 1 } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c1', content: '{"left":5}' }] },
  ])
  assert.deepEqual(out[0], { role: 'system', content: 'SYS' })
  assert.deepEqual(out[1], { role: 'user', content: 'How much is left?' })
  assert.equal(out[2].role, 'assistant'); assert.equal(out[2].content, 'Let me check.')
  assert.deepEqual(out[2].tool_calls, [{ id: 'c1', type: 'function', function: { name: 'get_wedding_budget', arguments: '{"a":1}' } }])
  assert.deepEqual(out[3], { role: 'tool', tool_call_id: 'c1', content: '{"left":5}' })
  assert.equal(out.length, 4)
})
test('an assistant turn with only a tool call has null content, and results for two calls become two tool messages', () => {
  const out = toOpenAiMessages('s', [
    { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name: 'x', input: {} }, { type: 'tool_use', id: 'b', name: 'y', input: {} }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: '1' }, { type: 'tool_result', tool_use_id: 'b', content: '2', is_error: true }] },
  ])
  assert.equal(out[1].content, null); assert.equal(out[1].tool_calls.length, 2)
  assert.deepEqual(out.slice(2).map((m) => [m.role, m.tool_call_id]), [['tool', 'a'], ['tool', 'b']])
})
test('tools are sent as functions with their JSON schema', () => {
  assert.deepEqual(toOpenAiTools([{ name: 't', description: 'd', input_schema: { type: 'object', properties: {} } }]),
    [{ type: 'function', function: { name: 't', description: 'd', parameters: { type: 'object', properties: {} } } }])
})

// ---------- reading a response ----------
test('a text answer becomes a text block and ends the turn, with usage and the real cost', () => {
  const r = fromOpenAiResponse(choice({ content: 'Hello' }, 'stop', { prompt_tokens: 11, completion_tokens: 7, cost: 0.0042 }))
  assert.deepEqual(r.content, [{ type: 'text', text: 'Hello' }]); assert.equal(r.stopReason, 'end_turn')
  assert.equal(r.inputTokens, 11); assert.equal(r.outputTokens, 7); assert.equal(r.costUsd, 0.0042)
})
test('tool calls become tool_use blocks with parsed arguments, and the turn continues', () => {
  const r = fromOpenAiResponse(choice({ content: null, tool_calls: [{ id: 'c9', type: 'function', function: { name: 'get_tasks', arguments: '{"status":"todo"}' } }] }, 'tool_calls'))
  assert.equal(r.stopReason, 'tool_use'); assert.deepEqual(r.content, [{ type: 'tool_use', id: 'c9', name: 'get_tasks', input: { status: 'todo' } }])
})
test('broken or non-object tool arguments become an empty object instead of crashing', () => {
  for (const args of ['{not json', '[1,2]', '"str"', '', null, undefined]) {
    const r = fromOpenAiResponse(choice({ tool_calls: [{ id: 'c', function: { name: 'x', arguments: args } }] }, 'tool_calls'))
    assert.deepEqual(r.content[0].input, {}, String(args))
  }
})
test('a tool call with no name is ignored, and text split into parts is joined', () => {
  assert.deepEqual(fromOpenAiResponse(choice({ content: [{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }], tool_calls: [{ id: 'c', function: { name: '', arguments: '{}' } }] })).content, [{ type: 'text', text: 'AB' }])
})
test('finish_reason length is reported, and a missing cost is left out rather than zero', () => {
  const r = fromOpenAiResponse(choice({ content: 'cut off' }, 'length'))
  assert.equal(r.stopReason, 'max_tokens'); assert.ok(!('costUsd' in r))
})
test('an error body is an error even with HTTP 200, retryable only for rate limits and server errors', () => {
  const e = (code) => { try { fromOpenAiResponse({ error: { code, message: 'secret detail' } }) } catch (x) { return x } }
  assert.ok(e(429) instanceof ProviderError && e(429).retryable && e(429).message === 'provider_http_429')
  assert.equal(e(503).retryable, true); assert.equal(e(402).retryable, false); assert.equal(e(400).retryable, false)
  assert.ok(!e(402).message.includes('secret'))
  assert.throws(() => fromOpenAiResponse({ choices: [{ error: { code: 502 }, message: {} }] }), /provider_http_502/)
  assert.throws(() => fromOpenAiResponse({ choices: [] }), /provider_empty/)
})

// ---------- the provider ----------
test('sends the key only in the Authorization header, and the tools, cost and privacy options in the body', async () => {
  let seen
  const p = openRouterProvider({ apiKey: 'KEY123', fetchImpl: async (url, init) => { seen = { url, init }; return res(200, choice({ content: 'ok' })) } })
  await p({ ...req, tools: [{ name: 't', description: 'd', input_schema: { type: 'object' } }] })
  assert.equal(seen.url, 'https://openrouter.ai/api/v1/chat/completions')
  assert.equal(seen.init.headers.authorization, 'Bearer KEY123'); assert.equal(seen.init.headers['X-Title'], 'Nuptera'); assert.ok(seen.init.headers['HTTP-Referer'])
  assert.ok(!seen.init.body.includes('KEY123'))
  const b = JSON.parse(seen.init.body)
  assert.equal(b.model, 'anthropic/claude-sonnet-5.6'); assert.equal(b.tools[0].function.name, 't'); assert.equal(b.tool_choice, 'auto')
  assert.deepEqual(b.usage, { include: true }); assert.deepEqual(b.provider, { require_parameters: true, data_collection: 'deny' })
  assert.equal(b.messages[0].role, 'system')
})
test('data collection is denied by default and only allowed when the operator opts in; no tools means no tool fields', async () => {
  const bodies = []
  const f = async (_u, init) => { bodies.push(JSON.parse(init.body)); return res(200, choice({ content: 'ok' })) }
  await openRouterProvider({ apiKey: 'k', fetchImpl: f })(req)
  await openRouterProvider({ apiKey: 'k', allowDataCollection: true, fetchImpl: f })(req)
  assert.equal(bodies[0].provider.data_collection, 'deny'); assert.ok(!('data_collection' in bodies[1].provider)); assert.equal(bodies[1].provider.require_parameters, true)
  assert.ok(!('tools' in bodies[0]) && !('tool_choice' in bodies[0]))
})
test('retries 429 and 5xx (and an error body with HTTP 200) with backoff, then succeeds', async () => {
  let n = 0; const waits = []
  const p = openRouterProvider({ apiKey: 'k', sleepImpl: async (ms) => { waits.push(ms) },
    fetchImpl: async () => (++n === 1 ? res(429, {}) : n === 2 ? res(200, { error: { code: 503 } }) : res(200, choice({ content: 'finally' }))) })
  const r = await p(req)
  assert.equal(n, 3); assert.deepEqual(waits, [500, 1000]); assert.equal(r.content[0].text, 'finally')
})
test('does not retry 401, 402 or 400, and never leaks the key or the response', async () => {
  for (const status of [400, 401, 402]) {
    let n = 0
    const p = openRouterProvider({ apiKey: 'SECRET', sleepImpl: async () => {}, fetchImpl: async () => { n++; return res(status, { error: { message: 'bad SECRET' } }) } })
    await assert.rejects(p(req), (e) => e instanceof ProviderError && e.message === `provider_http_${status}` && !e.message.includes('SECRET') && e.retryable === false)
    assert.equal(n, 1)
  }
})
test('gives up after the retry budget on network errors and on timeouts', async () => {
  let n = 0
  await assert.rejects(openRouterProvider({ apiKey: 'k', retries: 2, sleepImpl: async () => {}, fetchImpl: async () => { n++; throw new TypeError('network') } })(req), /provider_network/)
  assert.equal(n, 3)
  const abort = Object.assign(new Error('aborted'), { name: 'AbortError' })
  await assert.rejects(openRouterProvider({ apiKey: 'k', retries: 0, fetchImpl: async () => { throw abort } })(req), /provider_timeout/)
})

// ---------- choosing a provider and a model ----------
test('OpenRouter is used when its key is set, Anthropic direct otherwise, and nothing when neither is set', () => {
  assert.equal(selectProvider((k) => ({ OPENROUTER_API_KEY: 'a', ANTHROPIC_API_KEY: 'b' })[k]).kind, 'openrouter')
  assert.equal(selectProvider((k) => ({ ANTHROPIC_API_KEY: 'b' })[k]).kind, 'anthropic')
  assert.equal(selectProvider((k) => ({ OPENROUTER_API_KEY: '   ', ANTHROPIC_API_KEY: 'b' })[k]).kind, 'anthropic')
  assert.equal(selectProvider(() => undefined), null); assert.equal(selectProvider(() => ''), null)
})
test('model names: OpenRouter needs vendor/model, Anthropic direct does not, and the other provider\'s name is ignored', () => {
  assert.ok(isModelFor('openrouter', 'anthropic/claude-sonnet-5.6')); assert.ok(isModelFor('openrouter', 'deepseek/deepseek-v4.1-flash-1214:tee')); assert.ok(isModelFor('openrouter', 'openrouter/auto'))
  assert.ok(!isModelFor('openrouter', 'claude-sonnet-5-6')); assert.ok(isModelFor('anthropic', 'claude-sonnet-5-6')); assert.ok(!isModelFor('anthropic', 'anthropic/claude-sonnet-5.6'))
  for (const bad of ['', '  ', 'a b/c', 'x/y;drop', 'a/' + 'b'.repeat(120), null, undefined, 42, {}]) assert.ok(!isModelFor('openrouter', bad), String(bad))
  assert.equal(resolveModel('openrouter', [null, '', 'claude-sonnet-5-6', ' openai/gpt-6.2-sol ', 'anthropic/x']), 'openai/gpt-6.2-sol')
  assert.equal(resolveModel('openrouter', ['claude-sonnet-5-6', undefined]), DEFAULT_MODELS.openrouter)   // the old seeded default falls through
  assert.equal(resolveModel('anthropic', ['anthropic/claude-sonnet-5.6']), DEFAULT_MODELS.anthropic)
  assert.match(DEFAULT_MODELS.openrouter, /^[^/]+\/[^/]+$/)
})

// ---------- end to end through the agent loop ----------
test('the agent loop works over OpenRouter: tool call, tool result, final answer, tokens and cost added up', async () => {
  const sent = []
  const responses = [
    choice({ content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'get_x', arguments: '{}' } }] }, 'tool_calls', { prompt_tokens: 5, completion_tokens: 2, cost: 0.001 }),
    choice({ content: 'You have 42 left.' }, 'stop', { prompt_tokens: 9, completion_tokens: 4, cost: 0.002 }),
  ]
  const provider = openRouterProvider({ apiKey: 'k', fetchImpl: async (_u, init) => { sent.push(JSON.parse(init.body)); return res(200, responses.shift()) } })
  const r = await runAgent({ provider, model: 'anthropic/claude-sonnet-5.6', system: 's', history: [{ role: 'user', content: 'q' }],
    tools: [{ def: { name: 'get_x', description: '', input_schema: {} }, run: async () => ({ n: 42 }) }] })
  assert.equal(r.text, 'You have 42 left.'); assert.equal(r.inputTokens, 14); assert.equal(r.outputTokens, 6); assert.ok(Math.abs(r.costUsd - 0.003) < 1e-9)
  assert.deepEqual(r.toolTrace, [{ name: 'get_x', ok: true }])
  const second = sent[1].messages.map((m) => m.role)
  assert.deepEqual(second, ['system', 'user', 'assistant', 'tool']); assert.equal(sent[1].messages[3].tool_call_id, 'c1'); assert.match(sent[1].messages[3].content, /"n":42/)
})
test('with a provider that reports no cost the loop reports none, so the price settings are used', async () => {
  const provider = async () => ({ content: [{ type: 'text', text: 'hi' }], stopReason: 'end_turn', inputTokens: 1, outputTokens: 1 })
  assert.equal((await runAgent({ provider, model: 'm', system: 's', history: [{ role: 'user', content: 'q' }], tools: [] })).costUsd, undefined)
})

// ---------- wiring ----------
test('ai-chat picks the provider and model through the shared helpers, and the key is never logged or returned', () => {
  const src = read('supabase/functions/ai-chat/index.ts')
  assert.match(src, /selectProvider\(\(k\) => env\(k, false\)\)/); assert.match(src, /resolveModel\(chosen\.kind, \[agent\.model, env\('AI_MODEL', false\), setting\?\.value\]\)/)
  assert.match(src, /est_cost_usd: result\.costUsd \?\?/); assert.doesNotMatch(src, /anthropicProvider/)
  assert.doesNotMatch(src, /console\.(log|error)/); assert.doesNotMatch(src, /env\('(OPENROUTER|ANTHROPIC)_API_KEY'/)   // the keys are read only inside selectProvider
})
test('migration 019 allows vendor/model names, keeps the length and character limits, and is in the combined and upgrade files', () => {
  const sql = read('supabase/migrations/019_ai_model_names.sql')
  assert.match(sql, /\^\[A-Za-z0-9\._:\/-\]\{1,100\}\$/); assert.match(sql, /drop constraint if exists ai_agents_model_format/)
  assert.match(sql, /where key = 'ai_default_model' and value = '"claude-sonnet-5-6"'::jsonb/)   // only replaces the untouched seeded default
  for (const f of ['supabase/ALL_IN_ORDER.sql', 'supabase/UPGRADE_009_TO_021.sql']) {
    const all = read(f), m = '-- ===== supabase/migrations/019_ai_model_names.sql =====\n'
    const from = all.indexOf(m) + m.length, next = all.indexOf('\n-- ===== supabase/migrations/', from)   // up to the next migration, if any
    assert.ok(all.includes(m), f); assert.equal(all.slice(from, next === -1 ? undefined : next).trim(), sql.trim(), f)
  }
})
test('the single-paste upgrade file is exactly migrations 009 to 021, in order, unchanged', () => {
  const up = read('supabase/UPGRADE_009_TO_021.sql')
  const files = readFileSync(new URL('../supabase/ALL_IN_ORDER.sql', import.meta.url), 'utf8').match(/-- ===== supabase\/migrations\/(\d{3}_[a-z_]+\.sql) =====/g).map((m) => m.match(/migrations\/(.+?) =/)[1]).filter((n) => +n.slice(0, 3) >= 9)
  assert.equal(files.length, 13); assert.equal(files[0], '009_ai_foundation.sql'); assert.equal(files.at(-1), '021_admin_wedding_detail.sql')
  const expected = files.map((n) => `-- ===== supabase/migrations/${n} =====\n${read(`supabase/migrations/${n}`).replace(/\n+$/, '')}`).join('\n\n')
  assert.ok(up.endsWith(expected + '\n'))
})
test('the admin page accepts vendor/model names and points to the OpenRouter key', () => {
  const src = read('src/admin/pages/AiAdmin.jsx')
  assert.match(src, /\[A-Za-z0-9\._:\/-\]\{1,100\}/); assert.match(src, /OPENROUTER_API_KEY/); assert.doesNotMatch(src, /ANTHROPIC_API_KEY/)
})
