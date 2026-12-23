import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv } from '../src/app/csvParse.js'

test('csv: quotes, commas, escaped quotes, CRLF, blank lines, header normalisation', () => {
  const rows = parseCsv('First Name,Last-Name,Email\r\n"Smith, Jr.",Ann,"a@b.co"\n\n"Quote ""x""",Bob,\n')
  assert.deepEqual(rows, [{ first_name: 'Smith, Jr.', last_name: 'Ann', email: 'a@b.co' }, { first_name: 'Quote "x"', last_name: 'Bob', email: '' }])
})
test('csv: empty input', () => { assert.deepEqual(parseCsv(''), []); assert.deepEqual(parseCsv('a,b\n'), []) })
