import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readSource, withSource } from '../web/src/lab/document'
import { conversation } from '../web/src/lab/turns'
test('Questions retain the matching passage late in a multilingual PDF without breaking a character', () => {
  const text = '星'.repeat(8000) + ' cobalt: 4921 ' + '星'.repeat(1024)
  for (const model of ['quick', 'max'] as const) {
    const input = withSource('Identify cobalt.', { name: 'confidential.pdf', text }, model)!
    assert(input.excerpt)
    assert.match(input.prompt, /cobalt: 4921/)
    assert.doesNotMatch(input.prompt, /�|confidential/)
    assert(conversation([], input.prompt))
    assert(Buffer.byteLength(input.prompt) <= (model === 'max' ? 1400 : 3200))
  }
})
test('A question cannot silently displace the attached document', () => {
  assert.equal(withSource('q'.repeat(3200), { name: 'x.md', text: 'Must be visible' }, 'plus'), null)
  const attached = withSource('Summarize', { name: 'x.md', text: 'Workshop at 10' }, 'phi')!
  assert.equal(attached.excerpt, false)
  assert.match(attached.prompt, /Workshop at 10/)
  assert.deepEqual(withSource('Hello', null, 'quick'), { prompt: 'Hello', excerpt: false })
})
test('The text reader rejects empty and oversized documents, unsupported formats and malformed UTF-8', async () => {
  for (const file of [
    new File(['  '], 'x.txt'),
    new File(['a'.repeat(250001)], 'x.tsv'),
    new File(['a'], 'x.pages'),
    new File([new Uint8Array([255, 253])], 'x.csv'),
    new File([new Uint8Array(8388609)], 'x.md'),
  ])
    await assert.rejects(readSource(file))
  assert.equal((await readSource(new File(['one\r\ntwo'], 'list.TXT'))).text, 'one\ntwo')
})

test('Large attachments keep the previous question and answer together when they fit', () => {
  const previous = { model: 'quick' as const, prompt: 'Which month?', text: 'April', shortened: false }
  const current = withSource('Which week?', { name: 'x.txt', text: 'notes '.repeat(900) }, 'quick', [
    previous,
  ])!
  assert.deepEqual(conversation([previous], current.prompt)?.slice(0, 2), [
    { role: 'user', content: 'Which month?' },
    { role: 'assistant', content: 'April' },
  ])
})
