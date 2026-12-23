import { emptyCache, models, recommend, type Capability } from '../web/src/lab/recommend'

// Keep everything except the named variable constant. These inputs are fixtures.
const desktop: Capability = {
  fp16: true,
  largeBuffers: true,
  memoryHint: 16,
  sharedMemoryLikely: false,
  sampleMs: 3,
  saveData: false,
  mobile: false,
}

const cases = [
  ['Desktop', desktop],
  ['Shared memory', { ...desktop, sharedMemoryLikely: true }],
  ['Phone', { ...desktop, mobile: true, sharedMemoryLikely: true, memoryHint: 8 }],
  ['Data saver', { ...desktop, saveData: true }],
] as const

console.log('Browser Mode · example inputs only')
for (const [label, device] of cases) {
  const { id } = recommend(device, emptyCache, null)
  const { name, size } = models[id]
  console.log(`${label.padEnd(16)} ${name.padEnd(21)} ${size}`)
}
