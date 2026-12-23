import test from 'node:test'
import assert from 'node:assert/strict'
import { sampleCases, parseCases, judge, expected } from './public/checks.js'

test('three starter prompts exercise all rules', () => {
  const rows = parseCases(sampleCases)
  assert.equal(rows.length, 3)
  assert.ok(judge(rows[0], 'The code is 404.'))
  assert.ok(judge(rows[1], '{"quantity":3, "city":"Oslo"}'))
  assert.ok(judge(rows[2], '  billing\n'))
  assert.deepEqual(rows.map(expected), [
    'Contains "404"',
    'JSON {"city":"Oslo","quantity":3}',
    'Exact "billing"',
  ])
})

test('JSON Lines preserves escaped text, skips blanks and reports physical lines', () => {
  const row = JSON.stringify({ prompt: 'one\ntwo 🌿', exact: 'ok' })
  const rows = parseCases('  ' + row + '\r\n  \r\n' + row + '\n')
  assert.deepEqual(rows, [JSON.parse(row), JSON.parse(row)])
  assert.throws(() => parseCases(row + '\r\n\r\ninvalid'), /Line 3/)
  assert.doesNotThrow(() => parseCases(Array(12).fill(row).join('\n')))
  assert.throws(() => parseCases(Array(13).fill(row).join('\n')), /Line 13/)
  assert.throws(() => parseCases(' \n  '), /at least one/)
  assert.throws(() => parseCases('x'.repeat(64_001)), /64,000/)
  assert.throws(() => parseCases('x'.repeat(8001)), /Line 1/)
})

test('invalid cases fail before local inference', () => {
  for (const obj of [
    null,
    [],
    {},
    { prompt: 'a' },
    { prompt: '', exact: 'a' },
    { prompt: 'a'.repeat(4001), exact: 'a' },
    { prompt: 12, contains: 'a' },
    { prompt: 'a', exact: 'a', contains: 'a' },
    { prompt: 'a', matches: 'a' },
    { prompt: 'a', exact: ' ' },
    { prompt: 'a', contains: ' '.repeat(10) },
    { prompt: 'a', contains: 27 },
    { prompt: 'a', contains: 'z'.repeat(2049) },
    { prompt: 'a', json: null },
    { prompt: 'a', json: [] },
    { prompt: 'a', json: '{}' },
    { prompt: 'a', json: {}, unrecognized: 1 },
  ])
    assert.throws(() => parseCases(JSON.stringify(obj)), /Line 1/)
  assert.throws(() => parseCases('{"prompt":"a","json":{"n":1e999}}'), /finite/)
  assert.throws(
    () => parseCases('{"prompt":"a","json":{"a":' + '['.repeat(32) + ']'.repeat(32) + '}}'),
    /16 levels/,
  )
})

test('text checks are literal and case sensitive', () => {
  const [needle, full] = parseCases('{"prompt":"a","contains":"a.*b"}\n{"prompt":"b","exact":" hi "}')
  assert.ok(judge(needle, 'literal a.*b here'))
  assert.equal(judge(needle, 'ab'), false)
  assert.equal(judge(needle, 'A.*B'), false)
  assert.equal(judge(full, 'hi!'), false)
  assert.equal(judge(full, 'HI'), false)
  assert.equal(judge(full, null), false)
  assert.equal(judge(full, ' hi\r\n'), true)
})

test('JSON accepts exact nested structure without Markdown, coercion, omissions or extras', () => {
  const testCase = { json: { values: [{ name: 'café', price: 2 }, true, null], active: false } }
  const good = '{"active":false,"values":[{"price":2,"name":"café"},true,null]}'
  assert.ok(judge(testCase, good))
  for (const bad of [
    '',
    'null',
    '{}',
    '[]',
    'invalid',
    '```json\n' + good + '\n```',
    good + ' more',
    good.replace('2', '"2"'),
    good.replace('2', '3'),
    good.replace(',true,null', ',null,true'),
    good.replace(',null', ''),
    good.replace('"price":2,', ''),
    good.replace('"price"', '"other"'),
    good.replace('"active"', '"extra":0,"active"'),
    good.replace('true', '1'),
  ])
    assert.equal(judge(testCase, bad), false)
  assert.equal(judge({ json: {} }, '[]'), false)
  assert.equal(judge({ json: { toString: 'x' } }, '{"other":"x"}'), false)
})
