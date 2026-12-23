import { spawn } from 'node:child_process'
import { get } from 'node:http'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { mkdtemp, rm, open } from 'node:fs/promises'
import { basename, resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'

export const sample = 'qwen2.5-coder-1.5b-instruct-q4_k_m.gguf'
export const samplePath = fileURLToPath(new URL('../.work/model-lab/weights/' + sample, import.meta.url))
export const context = 4096
function healthy(socketPath) {
  return new Promise((done) => {
    const request = get({ agent: false, socketPath, path: '/health', timeout: 800 }, (response) => {
      response.resume()
      done(response.statusCode === 200)
    })
    request.on('timeout', () => request.destroy())
    request.on('error', () => done(false))
  })
}

export async function runtime(path = samplePath, idle = 300) {
  const windowSize = context
  const file = resolve(path)
  const handle = await open(file, 'r').catch(() => null)
  if (!handle)
    throw Error(
      path === samplePath
        ? 'Run npm run model:sample first, or supply a local GGUF with --model.'
        : 'Cannot open this model. Check the GGUF path.',
    )
  let size
  try {
    const info = await handle.stat()
    const header = Buffer.alloc(8)
    if (!info.isFile() || !/\.gguf$/i.test(file)) throw Error('Choose a local .gguf text model.')
    await handle.read(header, 0, 8, 0)
    if (header.toString('ascii', 0, 4) !== 'GGUF') throw Error('The file has no GGUF header.')
    size = info.size
  } finally {
    await handle.close()
  }
  const model =
    basename(file)
      .slice(0, -5)
      .replace(/[^A-Za-z0-9_.-]/g, '-')
      .slice(0, 100) || 'local-model'
  const base = await mkdtemp(join(process.platform === 'darwin' ? '/private/tmp' : tmpdir(), 'gipyu-'))
  const socketPath = join(base, 'model.sock')
  let child,
    timer,
    phase = 'idle',
    problem = null,
    loadMs = null,
    gpu = null,
    layers = null,
    total = null,
    release
  let started = false
  const status = () => ({
    model,
    context: windowSize,
    phase,
    problem,
    loadMs,
    gpu,
    layers,
    total,
    size,
    idleSeconds: idle,
  })
  function off() {
    clearTimeout(timer)
    if (!child || !started || child.exitCode !== null || child.signalCode !== null) return
    child.kill('SIGTERM')
  }
  async function unload() {
    clearTimeout(timer)
    if (release) return release
    const processHandle = child
    if (!processHandle) {
      phase = 'idle'
      problem = null
      return
    }
    phase = 'stopping'
    release = (async () => {
      const end = once(processHandle, 'close').catch(() => {})
      const timeout = setTimeout(() => processHandle.kill('SIGKILL'), 4000)
      try {
        processHandle.kill('SIGTERM')
        await end
      } finally {
        clearTimeout(timeout)
        child = null
        started = false
        phase = 'idle'
        problem = null
        release = undefined
      }
    })()
    return release
  }
  function hold() {
    clearTimeout(timer)
  }
  function schedule() {
    hold()
    if (phase === 'ready') timer = setTimeout(() => void unload(), idle * 1000).unref()
  }
  // A cancelled HTTP request can finish before the child has exited. Queue
  // the next start behind its cleanup so only one model owns the GPU.
  let loading
  async function ensureReady(signal) {
    if (loading) await loading.catch(() => {})
    signal.throwIfAborted()
    if (phase === 'ready') return
    loading = startModel(signal)
    try {
      await loading
    } finally {
      loading = undefined
    }
  }
  async function startModel(signal) {
    hold()
    if (release) await release
    signal.throwIfAborted()
    if (phase === 'ready') return
    // llama-server leaves the socket inode behind on exit. The private
    // directory belongs to this process and the previous child is closed.
    await rm(socketPath, { force: true })
    signal.throwIfAborted()
    const begin = performance.now()
    phase = 'starting'
    problem = null
    layers = total = gpu = loadMs = null
    const args = [
      '--host',
      socketPath,
      '--model',
      file,
      '--alias',
      model,
      '--ctx-size',
      String(windowSize),
      '--parallel',
      '1',
      '--gpu-layers',
      'all',
      '--no-webui',
      '--no-slots',
      '--no-cache-prompt',
      '--cache-ram',
      '0',
      '--offline',
      '--no-mmproj',
      '--no-context-shift',
      '--perf',
      '-lv',
      '5',
    ]
    // Never forward app credentials, proxy configuration or server options from the shell.
    const env = Object.fromEntries(
      ['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL']
        .filter((k) => process.env[k])
        .map((k) => [k, process.env[k]]),
    )
    const proc = (child = spawn('llama-server', args, { stdio: ['ignore', 'pipe', 'pipe'], env }))
    let failure
    proc.on('spawn', () => {
      started = true
    })
    proc.on('error', () => {
      failure = 'Install a recent llama.cpp build with llama-server on PATH.'
    })
    proc.once('close', () => {
      if (proc !== child) return
      child = null
      started = false
      if (phase === 'ready') {
        phase = 'failed'
        problem = 'Runtime exited. Load the model to retry.'
      }
    })
    for (const stream of [proc.stdout, proc.stderr]) {
      // Read only startup facts. Drain and discard diagnostics before sending any prompts.
      const reader = createInterface({ input: stream })
      reader.on('line', (line) => {
        if (phase !== 'starting' || proc !== child) return
        const device = line.match(/using device ([A-Za-z0-9._-]+) \(([^)\r\n]{1,90})\)/)
        if (device)
          gpu = { name: device[2], backend: /^(MTL|Metal)/i.test(device[1]) ? 'Metal' : device[1] }
        const count = line.match(/offloaded (\d+)\/(\d+) layers to GPU/i)
        if (count) {
          layers = Number(count[1])
          total = Number(count[2])
        }
        if (line.includes('invalid argument'))
          failure = 'This llama.cpp build does not support the required server flags.'
      })
    }
    try {
      while (performance.now() - begin < 100000) {
        signal.throwIfAborted()
        if (failure || proc !== child)
          throw Error(failure || 'The model could not load. Check GGUF support and available memory.')
        if (await healthy(socketPath)) {
          if (!gpu || !layers || !total)
            throw Error('Could not verify GPU layer offload. Use a GPU-enabled llama.cpp build.')
          if (proc !== child || phase !== 'starting') throw Error('Model loading was interrupted.')
          signal.throwIfAborted()
          phase = 'ready'
          loadMs = Math.round(performance.now() - begin)
          return
        }
        await sleep(120, undefined, { signal })
      }
      throw Error('Model loading timed out. Try a smaller GGUF.')
    } catch (e) {
      await unload()
      if (!signal.aborted) {
        phase = 'failed'
        problem = e.message
      }
      throw e
    }
  }
  async function close() {
    await unload()
    await rm(base, { recursive: true, force: true })
  }
  return { model, context, socketPath, ensureReady, hold, schedule, status, unload, close, off }
}
