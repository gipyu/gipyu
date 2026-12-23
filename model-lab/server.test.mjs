import { strict as assert } from 'node:assert'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'

test(
  'The companion serves the UI, GPU viewer and model discovery without loading weights',
  { timeout: 45000 },
  async (t) => {
    // Discovery checks the GGUF magic. No inference request is made against this fixture.
    await mkdir('.work', { recursive: true })
    const folder = await mkdtemp('.work/serve-')
    const model = join(folder, 'discovery.gguf')
    t.after(() => rm(folder, { recursive: true, force: true }))
    await writeFile(model, Buffer.from([71, 71, 85, 70, 3, 0, 0, 0]))
    const lease = createServer()
    lease.listen(0, '127.0.0.1')
    await once(lease, 'listening')
    const { port } = lease.address()
    await new Promise((resolve) => lease.close(resolve))
    const base = 'http://127.0.0.1:' + port
    const child = fork(
      new URL('./server.mjs', import.meta.url),
      ['--port', String(port), '--model', model],
      { silent: true },
    )
    t.after(() => {
      if (child.exitCode === null) child.kill('SIGTERM')
    })
    const ready = once(child, 'message')
    const exited = once(child, 'exit')
    assert.equal((await Promise.race([ready, exited]))[0], 'ready')
    const get = async (resource, init) => {
      const res = await fetch(base + resource, { signal: AbortSignal.timeout(25000), ...init })
      assert.equal(res.status, 200, resource)
      return res
    }
    const html = await (await get('/')).text()
    for (const page of ['playground', 'checks', 'api']) assert.ok(html.includes('id="' + page + '"'))
    for (const file of [
      '/app.js',
      '/lab.css',
      '/device.js',
      '/brand.svg',
      '/favicon.svg',
      '/identity/wordmark.svg',
      '/identity/icon.svg',
      '/gpu.avif',
      '/graphic.js',
      '/hanken.woff2',
      '/dm.woff2',
      '/serif.woff2',
      '/fins.avif',
    ]) {
      const reply = await get(file)
      assert.ok((await reply.arrayBuffer()).byteLength > 0, file)
    }
    const discovery = await (await get('/v1/models')).json()
    assert.equal(discovery.data[0].id, 'discovery')
    assert.equal((await (await get('/runtime')).json()).phase, 'idle')
    assert.equal(
      (await fetch(base + '/runtime', { headers: { Origin: 'https://example.org' } })).status,
      403,
    )
    assert.equal((await fetch(base + '/runtime/load', { method: 'POST' })).status, 403)
    await get('/runtime/shutdown', { method: 'POST', headers: { 'X-GIPYU-Action': 'stop' } })
    assert.equal((await exited)[0], 0)
  },
)
