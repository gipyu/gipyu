import { matchSoftware, safeLabel } from '../core'
import { assetBase, modelIds, type Model } from './protocol'
import { sampleGPU } from './sample'
import { emptyCache, type Capability, type CacheState, type Remaining } from './recommend'
import files from '../../../scripts/browser-info.json'

export type Device =
  | { state: 'checking' }
  | { state: 'unsupported'; reason: string }
  | { state: 'ready'; label: string; gpu: Capability }

export async function detectDevice(): Promise<Device> {
  const unavailable = (reason: string): Device => ({ state: 'unsupported', reason })
  if (!isSecureContext) return unavailable('Open GIPYU over HTTPS or on localhost to use WebGPU.')
  if (!navigator.gpu || !window.Worker)
    return unavailable(
      'This browser does not offer WebGPU here. Try a current browser with hardware acceleration enabled.',
    )
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
    const info = adapter?.info
    if (
      !adapter ||
      info?.isFallbackAdapter ||
      ('isFallbackAdapter' in adapter && adapter.isFallbackAdapter) ||
      matchSoftware([info?.vendor, info?.description, info?.architecture].join(' '))
    )
      return unavailable(
        'No hardware GPU was found. Enable hardware acceleration and reopen the browser.',
      )
    const limits = adapter.limits
    if (
      limits.maxBufferSize < 268435456 ||
      limits.maxStorageBufferBindingSize < 134217728 ||
      limits.maxComputeWorkgroupStorageSize < 32768 ||
      limits.maxStorageBuffersPerShaderStage < 10
    )
      return unavailable('This GPU does not expose enough WebGPU resources to load these models.')
    try {
      await caches.open('webllm/model')
    } catch {
      return unavailable(
        'Model files need browser storage. Allow site data and try again in a regular tab.',
      )
    }
    const vendor = info?.vendor || ''
    const backend = info?.architecture?.replace(/^metal-/, 'Metal ') || ''
    const label = info?.description || [vendor, backend].filter(Boolean).join(' / ')

    const hints = navigator as Navigator & {
      deviceMemory?: number
      connection?: { saveData?: boolean }
      userAgentData?: { mobile: boolean }
    }
    const gpu: Capability = {
      fp16: adapter.features.has('shader-f16'),
      largeBuffers: limits.maxBufferSize >= 2 ** 30 && limits.maxStorageBufferBindingSize >= 2 ** 30,
      memoryHint: hints.deviceMemory ?? null,
      // The vendor is a conservative hint, never a VRAM measurement.
      sharedMemoryLikely: !/nvidia|geforce|radeon rx|intel arc/i.test(
        [vendor, info?.description].join(' '),
      ),
      mobile: !!hints.userAgentData?.mobile || matchMedia('(pointer:coarse) and (hover:none)').matches,
      saveData: !!hints.connection?.saveData,
      sampleMs: null,
    }
    if (gpu.fp16 && !gpu.saveData) gpu.sampleMs = await sampleGPU(adapter)
    return {
      state: 'ready',
      gpu,
      label: safeLabel(label.charAt(0).toUpperCase() + label.slice(1), 'Hardware GPU'),
    }
  } catch {
    return unavailable('GPU access failed. Check your browser settings and try again.')
  }
}

export async function storageSnapshot(remove?: Model) {
  const cache: CacheState = { ...emptyCache }
  const found = new Set<string>()
  const remaining: Remaining = {}
  const root = remove ? assetBase(remove) : null
  for (const name of ['webllm/model', 'webllm/config', 'webllm/wasm']) {
    const store = await caches.open(name)
    const keys = await store.keys()
    for (const key of keys) {
      if (root && key.url.startsWith(root) && (await store.delete(key))) continue
      found.add(key.url)
    }
  }
  for (const id of modelIds) {
    const base = assetBase(id)
    const record = files[id]
    let missing = 0,
      saved = false
    record.files.forEach((name, index) => {
      if (name === 'model.wasm' && location.hostname === 'localhost') return
      if (found.has(base + name)) saved = true
      else missing += record.sizes[index]
    })
    remaining[id] = missing
    cache[id] = missing === 0 ? 'full' : saved ? 'partial' : 'none'
  }
  const { quota, usage } =
    (await navigator.storage?.estimate?.().catch(() => ({}) as StorageEstimate)) ?? {}
  const free = quota && usage != null ? Math.max(0, quota - usage) : null
  return { cache, free, remaining }
}
