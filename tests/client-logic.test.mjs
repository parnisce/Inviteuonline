import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv } from '../src/app/csvParse.js'

test('csv: quotes, commas, escaped quotes, CRLF, blank lines, header normalisation', () => {
  const rows = parseCsv('First Name,Last-Name,Email\r\n"Smith, Jr.",Ann,"a@b.co"\n\n"Quote ""x""",Bob,\n')
  assert.deepEqual(rows, [{ first_name: 'Smith, Jr.', last_name: 'Ann', email: 'a@b.co' }, { first_name: 'Quote "x"', last_name: 'Bob', email: '' }])
})
test('csv: empty input', () => { assert.deepEqual(parseCsv(''), []); assert.deepEqual(parseCsv('a,b\n'), []) })

import { fitSize } from '../src/lib/image.js'
test('fitSize shrinks the longest side and keeps the ratio', () => {
  assert.deepEqual(fitSize(4800, 3200, 2400), { width: 2400, height: 1600 })
  assert.deepEqual(fitSize(3000, 6000, 2400), { width: 1200, height: 2400 })
})
test('fitSize never scales a small picture up', () => {
  assert.deepEqual(fitSize(800, 600, 2400), { width: 800, height: 600 })
})
