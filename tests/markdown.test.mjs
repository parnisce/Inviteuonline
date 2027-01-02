import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseInline, parseMarkdown } from '../src/lib/markdown.js'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const plain = (nodes) => nodes.map((n) => n.t === 'text' ? n.v : n.t === 'br' ? '\n' : n.t === 'code' ? n.v : plain(n.c)).join('')
const texts = (blocks) => JSON.stringify(blocks)

test('bold becomes a bold node and the asterisks are gone', () => {
  const n = parseInline('**First, please check your wedding date.** Your profile says **31 December 2026**.')
  assert.deepEqual(n.map((x) => x.t), ['b', 'text', 'b', 'text'])
  assert.equal(plain(n), 'First, please check your wedding date. Your profile says 31 December 2026.')
  assert.ok(!plain(n).includes('**'))
})
test('italic, underscore bold, and code', () => {
  assert.deepEqual(parseInline('a *soft* launch').map((x) => x.t), ['text', 'i', 'text'])
  assert.deepEqual(parseInline('__Note__ this').map((x) => x.t), ['b', 'text'])
  assert.deepEqual(parseInline('use `APP_URL` here').map((x) => [x.t, x.v]), [['text', 'use '], ['code', 'APP_URL'], ['text', ' here']])
  assert.equal(parseInline('**bold and *italic* inside**')[0].c.map((x) => x.t).join(), 'text,i,text')
})
test('things that only look like markers are left alone', () => {
  for (const s of ['5 * 3 * 2', 'snake_case_name and other_name', 'price is ₱5*10', '2 ** 3', 'a lone ** marker', 'unclosed **bold', 'file_name_here.txt']) {
    assert.equal(plain(parseInline(s)), s, s)
    assert.ok(parseInline(s).every((x) => x.t === 'text'), s)
  }
})
test('links are shown as text with the address, never as clickable anchors', () => {
  const n = parseInline('see [our site](https://example.com/a?b=1) now and [bad](javascript:alert(1))')
  assert.equal(plain(n), 'see our site (https://example.com/a?b=1) now and [bad](javascript:alert(1))')
  assert.ok(n.every((x) => ['text', 'b', 'i', 'code', 'br'].includes(x.t)))
})
test('HTML in a reply stays as plain text for React to escape', () => {
  const b = parseMarkdown('<script>alert(1)</script> and <img src=x onerror=alert(1)>')
  assert.equal(b.length, 1); assert.equal(plain(b[0].inline), '<script>alert(1)</script> and <img src=x onerror=alert(1)>')
})

test('the reply from the screenshot: paragraphs, bold lead-ins and a numbered list', () => {
  const reply = `**First, please check your wedding date.** Your profile says **31 December 2026**, which was two days ago.

**If the wedding has been moved, or the date is wrong**

Update the date in your wedding profile first. Then focus on these:

1. **Confirm the venue.** Garden Hive Events Place Antipolo is on your profile.
2. **Set your total budget.** It's currently ₱0.
3. **Draft the guest list.** You estimate 100 guests.
4. **Check the marriage licence requirements** with your local civil registry.
5. **Line up key vendors**, starting with the caterer.

**If you've already celebrated, congratulations!** This week, I'd:

1. Check with your officiant.`
  const b = parseMarkdown(reply)
  assert.deepEqual(b.map((x) => x.type), ['p', 'p', 'p', 'list', 'p', 'list'])
  assert.equal(b[3].ordered, true); assert.equal(b[3].items.length, 5); assert.equal(b[3].start, 1)
  assert.equal(b[3].items[0].inline[0].t, 'b'); assert.equal(plain(b[3].items[0].inline[0].c), 'Confirm the venue.')
  assert.ok(!texts(b).includes('**'), 'no asterisks survive')
  assert.equal(b[5].items.length, 1)
})
test('a blank line between numbered items keeps them in one list; a gap before other text ends it', () => {
  const b = parseMarkdown('1. one\n\n2. two\n\n3. three\n\nDone.')
  assert.deepEqual(b.map((x) => x.type), ['list', 'p']); assert.equal(b[0].items.length, 3)
})
test('bullets with -, * and •, and a numbered list that starts at 3', () => {
  for (const mark of ['-', '*', '•']) { const b = parseMarkdown(`${mark} a\n${mark} b`); assert.equal(b[0].type, 'list'); assert.equal(b[0].ordered, false); assert.equal(b[0].items.length, 2) }
  const b = parseMarkdown('3. c\n4. d'); assert.equal(b[0].start, 3); assert.equal(b[0].items.length, 2)
})
test('a line that starts with bold is a paragraph, not a bullet', () => {
  const b = parseMarkdown('**Note:** the venue is booked.'); assert.equal(b[0].type, 'p'); assert.equal(b[0].inline[0].t, 'b')
})
test('nested bullets, and an indented line continues the item above', () => {
  const b = parseMarkdown('1. Venue\n   - check date\n   - check deposit\n2. Food\n   continues here')
  assert.equal(b[0].items.length, 2); assert.equal(b[0].items[0].children[0].items.length, 2); assert.equal(b[0].items[0].children[0].ordered, false)
  assert.equal(plain(b[0].items[1].inline), 'Food\ncontinues here')
})
test('single newlines inside a paragraph are kept as line breaks', () => {
  assert.equal(plain(parseMarkdown('Line one\nLine two')[0].inline), 'Line one\nLine two')
})
test('headings become bold lines, rules become rules, and tables stay as text', () => {
  assert.deepEqual(parseMarkdown('## Budget\n\n---\n\n| a | b |\n| - | - |').map((x) => x.type), ['h', 'hr', 'p'])
})
test('empty, null and very long input do not throw, and deep nesting is capped', () => {
  assert.deepEqual(parseMarkdown(''), []); assert.deepEqual(parseMarkdown(null), []); assert.deepEqual(parseMarkdown(undefined), [])
  assert.doesNotThrow(() => parseMarkdown('**a** '.repeat(5000)))
  assert.doesNotThrow(() => parseMarkdown('*'.repeat(20000)))
  const deep = Array.from({ length: 12 }, (_, i) => `${'  '.repeat(i)}- level ${i}`).join('\n')
  let depth = 0; let l = parseMarkdown(deep)[0]; while (l) { depth++; l = l.items.at(-1)?.children[0] }
  assert.ok(depth <= 3, `list depth ${depth}`)
  assert.doesNotThrow(() => parseInline('**'.repeat(200) + 'x' + '**'.repeat(200)))
})

test('the chat renders only the assistants\' replies as markdown, and users\' own messages stay as typed', () => {
  const src = read('src/app/pages/AiCenter.jsx')
  assert.match(src, /m\.role === 'user' \? m\.content : <Markdown text=\{m\.content\} \/>/)
  const md = read('src/components/Markdown.jsx')
  assert.doesNotMatch(md, /dangerouslySetInnerHTML|innerHTML|<a\b|href=/)
})
test('the assistants are told which formatting the chat supports', () => {
  assert.match(read('supabase/functions/_shared/ai/agents.ts'), /Formatting: short paragraphs\. You may use \*\*bold\*\*[^\n]*Do not use tables, headings, code blocks or links/)
})
