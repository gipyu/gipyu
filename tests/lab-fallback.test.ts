import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  type Capability,
  emptyCache,
  recommend,
  requirement,
  fallbackFor,
} from '../web/src/lab/recommend'
import {
  classifyFailure,
  compactHistory,
  limitsFor,
  restoreHistory,
  thinkPrefix,
} from '../web/src/lab/runtime'
const gpu: Capability = {
  fp16: true,
  largeBuffers: true,
  mobile: false,
  sampleMs: 2,
  memoryHint: 16,
  sharedMemoryLikely: false,
  saveData: false,
}

test('a GPU failure strictly lowers the model tier, preferring saved models and respecting cooldown', () => {
  assert.equal(fallbackFor('max', gpu, emptyCache, null)?.id, 'phi')
  assert.equal(fallbackFor('phi', gpu, emptyCache, null)?.id, 'plus')
  assert.equal(fallbackFor('plus', gpu, emptyCache, null)?.id, 'quick')
  assert.equal(fallbackFor('quick', gpu, emptyCache, null), null)
  assert.equal(fallbackFor('phi', gpu, emptyCache, 0), null)
  const saved = { ...emptyCache, quick: 'full', max: 'full' } as const
  assert.equal(fallbackFor('max', gpu, saved, null)?.id, 'quick')
  assert.equal(recommend(gpu, { ...emptyCache, max: 'full' }, null, {}, 'plus').id, 'plus')
  assert.equal(recommend({ ...gpu, mobile: true }, { ...emptyCache, max: 'full' }, null).id, 'plus')
  assert.equal(fallbackFor('max', gpu, emptyCache, null, {}, 'quick')?.id, 'quick')
  assert.equal(fallbackFor('max', { ...gpu, sampleMs: 30 }, emptyCache, null)?.id, 'quick')
})

test('8B checks before download also apply to manual, cached models', () => {
  for (const hints of [{ memoryHint: 4 }, { mobile: true }, { sampleMs: 22 }]) {
    assert.ok(requirement('max', { ...gpu, ...hints }, { ...emptyCache, max: 'full' }, null))
  }
  assert.equal(requirement('max', gpu, emptyCache, null), null)
})
test('device loss, memory failures and unrelated errors stay distinct', () => {
  for (const detail of [
    'DeviceLostError',
    'GPU device was lost',
    'out of memory',
    'Allocation failed',
    'WebGPU device unavailable',
    'Failed to create buffer',
  ])
    assert.equal(classifyFailure(new Error(detail)), 'gpu')
  for (const [detail, kind] of [
    ['ContextWindowSizeExceededError', 'context'],
    ['NetworkError on GPU download', 'network'],
    ['QuotaExceededError', 'storage'],
    ['unsupported format', 'other'],
  ])
    assert.equal(classifyFailure(new Error(detail)), kind)
})
test('the smaller 8B context keeps complete recent pairs and preserves multibyte input', async () => {
  assert.equal(limitsFor('max').context, 2048)
  assert.equal(limitsFor('phi').context, 4096)
  const input = [
    { role: 'user', content: '1'.repeat(900) },
    { role: 'assistant', content: '2'.repeat(900) },
    { role: 'user', content: '3' },
    { role: 'assistant', content: '4' },
    { role: 'user', content: '東京' },
  ] as const
  const count = async (text: string) => text.length
  const result = await compactHistory([...input], count)
  assert.deepEqual(result, input.slice(2))
  assert.equal(input.length, 5)
  await assert.rejects(
    () => compactHistory([{ role: 'user', content: 'x'.repeat(2000) }], count),
    /context/i,
  )
  const next = restoreHistory(
    [...input],
    [
      { role: 'user', content: '3' },
      { role: 'assistant', content: thinkPrefix + '4' },
    ],
  )
  assert.equal(next.at(-2)?.content, thinkPrefix + '4')
  assert.equal(input[3].content, '4')
})
