import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { parseArgs, promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { runtime } from './runtime.mjs'
import { chat } from './api.mjs'

const { values } = parseArgs({
  options: {
    model: { type: 'string' },
    port: { type: 'string' },
    idle: { type: 'string' },
    background: { type: 'boolean' },
    stop: { type: 'boolean' },
    status: { type: 'boolean' },
    help: { type: 'boolean' },
  },
})
const port = Number(values.port ?? 4672)
const idle = Number(values.idle ?? 300)
const host = '127.0.0.1'
const origin = 'http://' + host + ':' + port
const api = origin + '/v1'
// Compile the existing GIPYU Three.js view only for clients requesting motion.
let graphic
async function bundle() {
  const { build } = await import('vite')
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'silent',
    build: {
      lib: {
        entry: fileURLToPath(new URL('../web/src/stage/viewer.ts', import.meta.url)),
        formats: ['es'],
      },
      write: false,
      target: 'es2022',
      minify: true,
    },
  })
  const source = Buffer.from(result[0].output[0].code)
  return { source, gzip: await promisify(gzip)(source) }
}
const assets = {
  '/identity/wordmark.svg': ['../web/public/identity/wordmark.svg', 'image/svg+xml'],
  '/identity/icon.svg': ['../web/public/identity/icon.svg', 'image/svg+xml'],
  '/device.js': ['public/device.js', 'text/javascript'],
  '/fins.avif': ['../web/public/hardware/fins.avif', 'image/avif'],
  '/': ['public/index.html', 'text/html'],
  '/app.js': ['public/app.js', 'text/javascript'],
  '/client.js': ['public/client.js', 'text/javascript'],
  '/checks.js': ['public/checks.js', 'text/javascript'],
  '/lab.css': ['public/lab.css', 'text/css'],
  '/favicon.svg': ['../web/public/identity/mark.svg', 'image/svg+xml'],
  '/brand.svg': ['../web/public/identity/wordmark.svg', 'image/svg+xml'],
  '/gpu.avif': ['public/pro-card.avif', 'image/avif'],
  '/hanken.woff2': ['../web/public/fonts/hanken-grotesk/variable.woff2', 'font/woff2'],
  '/dm.woff2': ['../web/public/fonts/dm-mono/regular.woff2', 'font/woff2'],
  '/serif.woff2': ['../web/public/fonts/source-serif-4/regular.woff2', 'font/woff2'],
}
function data(res, status, value) {
  if (!res.headersSent) res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(value))
}
function error(res, status, message) {
  if (res.headersSent) return res.destroy()
  data(res, status, { error: { message, type: 'server_error' } })
}
async function serve() {
  const engine = await runtime(values.model, idle)
  let busy = false,
    closing = false
  const status = () => ({
    service: 'gipyu-model-lab',
    ...engine.status(),
    busy,
  })
  const server = createServer({ requestTimeout: 20000, headersTimeout: 10000 }, (req, res) => {
    respond(req, res).catch(() => error(res, 500, 'Could not complete this local request.'))
  })
  async function respond(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    )
    const headers = req.headers
    const from = headers.origin
    if (
      headers.host !== host + ':' + port ||
      (from !== undefined && from !== origin) ||
      (headers['sec-fetch-site'] &&
        !['same-origin', 'none'].includes(headers['sec-fetch-site']) &&
        !(req.method === 'GET' && req.url === '/'))
    )
      return error(res, 403, 'Use the local GIPYU address.')
    const path = req.url
    if (req.method === 'GET' && path === '/graphic.js') {
      const script = await (graphic ??= bundle().catch((err) => {
        graphic = undefined
        throw err
      }))
      const compress = req.headers['accept-encoding']?.split(',').some((value) => {
        const [name, weight = '1'] = value
          .trim()
          .toLowerCase()
          .split(/\s*;\s*q=/)
        return name === 'gzip' && Number(weight) > 0
      })
      const body = compress ? script.gzip : script.source
      if (compress) res.setHeader('Content-Encoding', 'gzip')
      res.writeHead(200, {
        'content-type': 'text/javascript',
        'Content-Length': body.length,
        Vary: 'Accept-Encoding',
      })
      return res.end(body)
    }
    if (req.method === 'GET' && Object.hasOwn(assets, path)) {
      const [file, type] = assets[path]
      const content = await readFile(new URL(file, import.meta.url))
      res.writeHead(200, { 'Content-Type': type })
      return res.end(content)
    }
    if (req.method === 'GET' && path === '/healthz') return res.end('gipyu-lab/main')
    if (path === '/runtime' && req.method === 'GET') return data(res, 200, status())
    if (path === '/v1/models' && req.method === 'GET')
      return data(res, 200, {
        object: 'list',
        data: [{ id: engine.model, object: 'model', owned_by: 'local' }],
      })
    if (
      path === '/runtime/shutdown' &&
      req.method === 'POST' &&
      headers['x-gipyu-action'] === 'stop' &&
      from === undefined &&
      !headers['sec-fetch-site']
    ) {
      data(res, 200, { stopping: true })
      void close()
      return
    }
    const control = ['/runtime/load', '/runtime/unload'].includes(path)
    if (req.method !== 'POST' || (!control && path !== '/v1/chat/completions'))
      return error(res, 404, 'Unknown endpoint.')
    if (control && headers['x-gipyu-action'] !== 'runtime')
      return error(res, 403, 'Use the runtime controls.')
    if (busy || closing)
      return error(res, 429, 'One local generation is already active. Wait or stop it first.')
    busy = true
    engine.hold()
    try {
      if (!control) return await chat(req, res, engine)
      const controller = new AbortController()
      res.on('close', () => controller.abort())
      if (path === '/runtime/load') await engine.ensureReady(controller.signal)
      else await engine.unload()
      data(res, 200, { ...status(), busy: false })
    } finally {
      busy = false
      engine.schedule()
    }
  }
  async function close() {
    if (closing) return
    closing = true
    server.close()
    server.closeAllConnections()
    await engine.close()
  }
  process.once('exit', () => engine.off())
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void close())
  try {
    server.listen(port, host)
    await once(server, 'listening')
  } catch {
    await close()
    throw Error('Could not open this local port. Choose a different --port.')
  }
  process.send?.('ready')
  process.disconnect?.()
  console.log('GIPYU Model Lab · ' + origin + '/ · ' + api + ' · idle unload ' + idle + 's')
}
async function main() {
  if (values.help)
    return console.log(
      'npm run models -- [--model /path/to/model.gguf] [--port 4672] [--idle 300] [--background | --status | --stop]',
    )
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw Error('Choose a port from 1024 to 65535.')
  if (!Number.isInteger(idle) || idle < 5 || idle > 3600)
    throw Error('Idle timeout must be 5 to 3600 seconds.')
  if (values.status || values.stop) {
    const read = await fetch(origin + '/runtime', {
      signal: AbortSignal.timeout(2000),
      redirect: 'error',
    })
      .then((r) => r.json())
      .catch(() => null)
    if (read?.service !== 'gipyu-model-lab') throw Error('No managed GIPYU Model Lab at ' + origin + '.')
    if (values.status)
      return console.log(
        origin,
        read.phase,
        read.model,
        read.layers ? read.layers + '/' + read.total + ' GPU layers' : '',
      )
    const reply = await fetch(origin + '/runtime/shutdown', {
      method: 'POST',
      headers: { 'X-GIPYU-Action': 'stop' },
      redirect: 'error',
    })
    if (!reply.ok) throw Error('Local stop request failed.')
    return console.log('Stopping GIPYU Model Lab.')
  }
  if (!values.background) return serve()
  const child = spawn(
    process.execPath,
    [fileURLToPath(import.meta.url), ...process.argv.slice(2).filter((v) => v !== '--background')],
    { detached: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] },
  )
  await new Promise((resolve, reject) => {
    child.once('message', () => resolve())
    child.once('error', reject)
    child.once('exit', () => reject(Error('Start in the foreground to check the model path and port.')))
  })
  child.unref()
  console.log('GIPYU Model Lab ready at ' + origin + '/')
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
