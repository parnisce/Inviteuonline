import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chatKey, loadSavedChat, pickRestore, saveChat } from '../src/lib/aiChatState.js'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const fakeStorage = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)) }, _m: m } }
const agents = [{ id: 'nia', enabled: true }, { id: 'budget', enabled: true }, { id: 'eli', enabled: false }]
const convs = [{ id: 'c3', agent_id: 'budget' }, { id: 'c2', agent_id: 'nia' }, { id: 'c1', agent_id: 'nia' }]   // newest first

test('what is saved is read back, per wedding', () => {
  const s = fakeStorage()
  saveChat(s, 'w1', 'c2', 'nia'); saveChat(s, 'w2', 'c9', 'budget')
  assert.deepEqual(loadSavedChat(s, 'w1'), { c: 'c2', a: 'nia' }); assert.deepEqual(loadSavedChat(s, 'w2'), { c: 'c9', a: 'budget' })
  assert.equal(loadSavedChat(s, 'w3'), null)
  assert.notEqual(chatKey('w1'), chatKey('w2'))
})
test('a new chat is saved as an empty conversation, which is different from nothing saved', () => {
  const s = fakeStorage(); saveChat(s, 'w1', null, 'budget')
  assert.deepEqual(loadSavedChat(s, 'w1'), { c: '', a: 'budget' })
})
test('corrupt, wrong-shaped and blocked storage never throw', () => {
  for (const v of ['{not json', '42', '"x"', 'null', '[]', '{"c":5,"a":{}}']) {
    const r = loadSavedChat(fakeStorage({ [chatKey('w')]: v }), 'w'); assert.ok(r === null || (r.c === null && r.a === null) || typeof r === 'object', v)
  }
  const blocked = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
  assert.equal(loadSavedChat(blocked, 'w'), null); assert.doesNotThrow(() => saveChat(blocked, 'w', 'c1', 'nia'))
  assert.equal(loadSavedChat(undefined, 'w'), null); assert.doesNotThrow(() => saveChat(undefined, 'w', 'c1', 'nia'))
})

test('after a refresh the conversation that was open comes back, with its assistant', () => {
  const r = pickRestore({ c: 'c1', a: 'nia' }, convs, agents)
  assert.equal(r.conv.id, 'c1'); assert.equal(r.agent, 'nia')
  assert.equal(pickRestore({ c: 'c3', a: 'nia' }, convs, agents).agent, 'budget')   // the conversation's own assistant wins over the saved one
})
test('with nothing saved, the most recent conversation reopens', () => {
  assert.equal(pickRestore(null, convs, agents).conv.id, 'c3')
  assert.equal(pickRestore({ c: null, a: null }, convs, agents).conv.id, 'c3')
})
test('if the saved conversation no longer exists, the most recent one reopens', () => {
  assert.equal(pickRestore({ c: 'gone', a: 'nia' }, convs, agents).conv.id, 'c3')
})
test('after "new chat" or "clear chat" the page stays empty, even though older conversations exist', () => {
  const r = pickRestore({ c: '', a: 'budget' }, convs, agents)
  assert.equal(r.conv, null); assert.equal(r.agent, 'budget')
})
test('a saved assistant that is off or unknown is ignored', () => {
  assert.equal(pickRestore({ c: '', a: 'eli' }, convs, agents).agent, null)
  assert.equal(pickRestore({ c: '', a: 'hacker' }, convs, agents).agent, null)
})
test('no conversations at all gives an empty chat, and missing lists do not throw', () => {
  assert.deepEqual(pickRestore(null, [], agents), { conv: null, agent: null })
  assert.deepEqual(pickRestore({ c: 'x', a: 'nia' }, [], agents), { conv: null, agent: 'nia' })
  assert.doesNotThrow(() => pickRestore(undefined, undefined, undefined))
})

test('the page restores once on load, remembers every change, and offers New chat and Clear chat', () => {
  const src = read('src/app/pages/AiCenter.jsx')
  assert.match(src, /pickRestore\(loadSavedChat\(localStorage, wedding\.id\), data\.convs, data\.agents\)/)
  assert.match(src, /if \(restored\.current \|\| !data\) return/)
  assert.equal((src.match(/saveChat\(localStorage, wedding\.id,/g) ?? []).length, 3)   // opening a chat, sending, starting a new one
  assert.match(src, /newChat\(a\.id\)/); assert.match(src, /newChat\(e\.target\.value\)/)   // picking another assistant starts a new chat for that assistant
  assert.match(src, /onClick=\{clearChat\}/); assert.match(src, /window\.confirm\('Clear this chat\?/)
  assert.match(src, /onClick=\{\(\) => newChat\(\)\}/); assert.doesNotMatch(src, /onClick=\{newChat\}/)   // a click event must never be passed as the assistant
  assert.match(src, /!messages\.length && !loading && !restoring/)   // no flash of the empty chat while a saved one loads
})
test('clearing deletes only the conversation, never the memory notes', () => {
  const src = read('src/app/pages/AiCenter.jsx')
  const fn = src.slice(src.indexOf('const clearChat'), src.indexOf('const banner'))
  assert.match(fn, /delConv\(convId\)/); assert.doesNotMatch(fn, /ai_memory/)
})
