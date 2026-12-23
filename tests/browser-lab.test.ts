import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conversation, type Turn } from '../web/src/lab/turns'
import { models, recommend, requirement, emptyCache, type Capability } from '../web/src/lab/recommend'
function turn(prompt: string, text: string, stopped = false): Turn {
  return { prompt, text, stopped, shortened: false, model: 'quick' }
}
test('Browser Mode keeps completed questions and answers together', () => {
  const turns = [turn('Ask', 'Reply'), turn('Stop', 'Partial', true), turn('Pending', '')]
  assert.deepEqual(conversation(turns, 'Next'), [
    { role: 'user', content: 'Ask' },
    { role: 'assistant', content: 'Reply' },
    { role: 'user', content: 'Next' },
  ])
})
test('Browser Mode checks the UTF-8 budget before allocating a worker', () => {
  assert.equal(conversation([], '日'.repeat(1067)), null)
  assert.equal(conversation([], '😃'.repeat(800))?.length, 1)
  assert.equal(conversation([turn('x', 'y'.repeat(3199))], 'z')?.length, 1)
})
test('Browser Mode bounds follow-up context without mutating the transcript', () => {
  const history = Array.from({ length: 15 }, (_, i) => turn(String(i), 'hello'))
  const result = conversation(history, 'last')!
  assert.equal(result.length, 13)
  assert.equal(result[0].content, '9')
  assert.equal(result.at(-1)?.content, 'last')
  assert.equal(history.length, 15)
})
const desktop: Capability = {
  fp16: true,
  largeBuffers: true,
  sampleMs: 2,
  memoryHint: 16,
  sharedMemoryLikely: false,
  mobile: false,
  saveData: false,
}
function pick(overrides: Partial<Capability> = {}, free: number | null = null) {
  return recommend({ ...desktop, ...overrides }, emptyCache, free).id
}

test('Auto combines measured GPU work with memory and buffer tiers', () => {
  assert.equal(pick(), 'max')
  assert.equal(pick({ sharedMemoryLikely: true }), 'phi')
  assert.equal(pick({ sharedMemoryLikely: true, memoryHint: 32 }), 'max')
  assert.equal(pick({ sampleMs: 8 }), 'phi')
  assert.equal(pick({ memoryHint: 8 }), 'phi')
  assert.equal(pick({ largeBuffers: false }), 'plus')
  assert.equal(pick({ fp16: false }), 'quick')
  assert.equal(pick({ sampleMs: 28 }), 'quick')
  assert.equal(pick({ memoryHint: 4 }), 'quick')
})

test('Missing signals, coarse pointers and data saver avoid large automatic downloads', () => {
  assert.equal(pick({ mobile: true }), 'plus')
  assert.equal(pick({ sampleMs: null }), 'quick')
  assert.equal(pick({ memoryHint: null }), 'plus')
  assert.equal(pick({ saveData: true }), 'quick')
  assert.match(requirement('max', { ...desktop, mobile: true }, emptyCache, null)!, /desktop/)
})

test('Auto respects the storage budget and compatible cached files', () => {
  assert.equal(pick({}, models.max.bytes - 1), 'phi')
  assert.equal(pick({}, models.phi.bytes - 1), 'plus')
  assert.equal(pick({}, models.plus.bytes - 1), 'quick')
  const saved = { ...emptyCache, plus: 'full' as const, max: 'partial' as const }
  assert.equal(recommend(desktop, saved, null).id, 'plus')
  assert.equal(recommend(desktop, saved, 0).id, 'plus')
  assert.equal(recommend({ ...desktop, fp16: false }, saved, null).id, 'quick')
  assert.ok(requirement('quick', desktop, emptyCache, 0))
  assert.equal(requirement('plus', desktop, saved, 0), null)
})

test('Unsupported manual choices fail even when their weights have been cached', () => {
  const saved = { ...emptyCache, max: 'full' as const }
  for (const id of ['phi', 'max'] as const) {
    assert.match(requirement(id, { ...desktop, largeBuffers: false }, saved, null)!, /buffers/)
    assert.match(requirement(id, { ...desktop, fp16: false }, saved, null)!, /shader-f16/)
  }
  assert.equal(requirement('quick', { ...desktop, fp16: false, largeBuffers: false }, saved, null), null)
})
test('Partial downloads count only the uncached shards against the free space estimate', () => {
  const partial = { ...emptyCache, max: 'partial' as const }
  const remaining = { max: 990_000_000 }
  assert.ok(requirement('max', desktop, partial, 500_000_000, remaining))
  assert.equal(recommend(desktop, partial, 500_000_000, remaining).id, 'quick')
  assert.equal(recommend(desktop, partial, 1_000_000_000, remaining).id, 'max')
})
