import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isInlineImage } from '../src/lib/inlineImage.js'

const ok = 'data:image/svg+xml;base64,PHN2Zy8+'

test('accepts small embedded images of the usual types', () => {
  assert.equal(isInlineImage(ok), true)
  for (const t of ['png', 'jpeg', 'webp', 'gif']) assert.equal(isInlineImage(`data:image/${t};base64,AAAA`), true)
})

test('never passes a web address, a script or a storage path through', () => {
  for (const bad of ['https://example.com/a.png', 'http://example.com/a.png', '//example.com/a.png', 'javascript:alert(1)',
    'data:text/html;base64,PGgxPg==', 'data:image/svg+xml;utf8,<svg/>', 'data:image/svg+xml;base64,AA"onload="x', 'abc/def.jpg', '', null, undefined, 42]) {
    assert.equal(isInlineImage(bad), false, String(bad))
  }
})

test('the public media helper uses it, and ordinary storage paths still go to storage', () => {
  const lib = readFileSync(new URL('../src/app/lib.js', import.meta.url), 'utf8')
  assert.match(lib, /isInlineImage\(path\) \? path : supabase\.storage\.from\('wedding-media'\)/)
})
