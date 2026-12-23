import files from '../../../scripts/browser-info.json'
import { modelIds, type Model } from './protocol'

export type Saved = 'none' | 'partial' | 'full'
export type CacheState = Record<Model, Saved>
export const emptyCache: CacheState = { quick: 'none', plus: 'none', phi: 'none', max: 'none' }
export type Capability = {
  fp16: boolean
  largeBuffers: boolean
  memoryHint: number | null
  sharedMemoryLikely: boolean
  sampleMs: number | null
  saveData: boolean
  mobile: boolean
}
export type Remaining = Partial<Record<Model, number>>
export type Choice = 'auto' | Model

function model(id: Model, name: string, description: string, memory: string) {
  const { bytes } = files[id]
  const size = bytes < 1e9 ? Math.ceil(bytes / 1e6) + ' MB' : (bytes / 1e9).toFixed(2) + ' GB'
  return { name, description, memory, bytes, size }
}
export const models = {
  quick: model('quick', 'Qwen2.5 · 0.5B', 'Quick replies and short notes', '1.1 GB'),
  plus: model('plus', 'Qwen2.5 · 1.5B', 'Everyday chat and translation', '1.6 GB'),
  phi: model('phi', 'Phi-4 Mini · 3.8B', 'Code and step-by-step tasks', '3.4 GB'),
  max: model('max', 'Qwen3 · 8B', 'Complex questions and writing', '5.7 GB'),
}

export function maxHeadroom(gpu: Capability) {
  // Shared or unidentified GPUs also need room for the OS and other apps.
  const threshold = gpu.sharedMemoryLikely ? 32 : 16
  return !gpu.mobile && gpu.memoryHint !== null && gpu.memoryHint >= threshold
}

export function requirement(
  id: Model,
  gpu: Capability,
  saved: CacheState,
  free: number | null,
  remaining: Remaining = {},
): string | null {
  if (id !== 'quick' && !gpu.fp16) return 'Requires shader-f16'
  // The 300+ MB embeddings need the larger buffer tier requested by WebLLM.
  if ((id === 'max' || id === 'phi') && !gpu.largeBuffers) return 'Requires larger GPU buffers'
  if (id === 'max' && (gpu.mobile || (gpu.memoryHint !== null && gpu.memoryHint <= 4)))
    return 'Needs a desktop with more memory'
  if (id === 'max' && gpu.sampleMs !== null && gpu.sampleMs > 10)
    return 'GPU check favors a smaller model'
  if (id === 'phi' && gpu.memoryHint !== null && gpu.memoryHint <= 4) return 'Needs more device memory'
  if (saved[id] !== 'full' && free !== null && free < (remaining[id] ?? models[id].bytes))
    return 'Free up browser storage'
  return null
}

// Hardware limits describe one allocation, not free VRAM. Use the short local
// test to distinguish tiers and reserve the biggest model for clear headroom.
export function recommend(
  gpu: Capability,
  saved: CacheState,
  free: number | null,
  remaining: Remaining = {},
  ceiling: Model = 'max',
) {
  const supported = (id: Model) => !requirement(id, gpu, saved, free, remaining)
  const ms = gpu.sampleMs
  const ram = gpu.memoryHint
  let preferred: Model = 'quick'
  if (gpu.fp16 && (ram === null || ram > 4) && ms !== null && ms <= 24) {
    preferred = 'plus'
    if (!gpu.mobile && gpu.largeBuffers && ram !== null && ram >= 8 && ms <= 10) preferred = 'phi'
    if (preferred === 'phi' && maxHeadroom(gpu) && ms <= 4) preferred = 'max'
  }
  const restricted = modelIds.indexOf(preferred) > modelIds.indexOf(ceiling)
  if (restricted) preferred = ceiling
  const candidates = modelIds
    .slice(0, modelIds.indexOf(preferred) + 1)
    .reverse()
    .filter(supported)
  const cached = candidates.find((id) => saved[id] === 'full')
  if (cached) return { id: cached, reason: 'Already saved and compatible with this device.' }
  if (gpu.saveData && supported('quick'))
    return { id: 'quick' as const, reason: 'Data saver is on. Auto favors the smallest download.' }
  const id = candidates[0] ?? 'quick'
  if (restricted && supported(id))
    return { id, reason: 'Keeping memory use lower after a GPU slowdown in this tab.' }
  const reason = !supported(id)
    ? 'Free up storage before downloading a model.'
    : id !== preferred
      ? 'A smaller model fits the reported storage limit.'
      : id === 'max'
        ? 'A fast GPU and enough estimated memory for the largest model.'
        : id === 'phi'
          ? 'Your GPU passed the compute and large buffer checks.'
          : id === 'plus'
            ? 'Your GPU supports 16-bit math. This model keeps memory use moderate.'
            : 'A lightweight choice for the capabilities this browser reports.'
  return { id, reason }
}
export function fallbackFor(
  from: Model,
  gpu: Capability,
  cache: CacheState,
  free: number | null,
  remaining: Remaining = {},
  ceiling: Model = 'max',
) {
  const index = Math.min(modelIds.indexOf(from) - 1, modelIds.indexOf(ceiling))
  if (index < 0) return null
  const next = recommend(gpu, cache, free, remaining, modelIds[index])
  if (requirement(next.id, gpu, cache, free, remaining)) return null
  return next
}
