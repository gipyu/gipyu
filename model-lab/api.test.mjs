import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rmdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { chat } from './api.mjs'

const route = '/v1/chat/completions'
const prompt = { model: 'fixture', messages: [{ role: 'user', content: 'Return a greeting.' }] }
const result = {
  choices: [{ message: { role: 'assistant', content: 'Hello' } }],
  usage: { completion_tokens: 1 },
  timings: { predicted_n: 1 },
}

async function fixture(t, answer, ensureReady) {
  await mkdir('.work', { recursive: true })
  const folder = await mkdtemp('.work/model-api-')
  const config = { model: 'fixture', context: 4096, socketPath: folder + '/infer.sock', ensureReady }
  const requests = []
  const backend = createServer(async (req, res) => {
    let data = ''
    req.setEncoding('utf8')
    for await (const part of req) data += part
    requests.push({ method: req.method, path: req.url, headers: req.headers, body: JSON.parse(data) })
    answer(res)
  })
  const proxy = createServer((req, res) => chat(req, res, config))
  t.after(async () => {
    for (const server of [proxy, backend]) {
      if (!server.listening) continue
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
    await rmdir(folder)
  })
  backend.listen(config.socketPath)
  await once(backend, 'listening')
  proxy.listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  const post = (body, opts = {}) =>
    fetch('http://127.0.0.1:' + proxy.address().port + route, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8', 'x-client': 'client-only' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
      ...opts,
    })
  return { post, requests }
}
const send = (res) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(result))
}

test('Local generation forwards JSON, token counts and timings', async (t) => {
  let ready = false
  const { post, requests } = await fixture(t, send, async (signal) => {
    assert.equal(signal.aborted, false)
    ready = true
  })
  const body = { ...prompt, temperature: 0, top_p: 1, response_format: { type: 'json_object' } }
  const reply = await post(body)
  assert.equal(reply.status, 200)
  assert.equal(reply.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await reply.json(), result)
  assert.ok(ready)
  assert.equal(requests.length, 1)
  const [upstream] = requests
  assert.equal(upstream.path, route)
  assert.equal(upstream.method, 'POST')
  assert.equal(upstream.headers['x-client'], undefined)
  assert.deepEqual(upstream.body, { ...body, stream: false, max_tokens: 256 })
})

test('Invalid chat options and oversized requests never start the runtime', async (t) => {
  let starts = 0
  const { post, requests } = await fixture(t, send, () => starts++)
  for (const [body, status] of [
    [{ model: 'another' }, 404],
    [{ messages: [] }, 400],
    [{ messages: [{ role: 'user', content: [] }] }, 400],
    [{ messages: [{ role: 'tool', content: 'test' }] }, 400],
    [{ tools: [] }, 400],
    [{ max_tokens: 1025 }, 400],
    [{ max_tokens: -1 }, 400],
    [{ stream: 1 }, 400],
    [{ stream_options: { include_usage: true } }, 400],
    [{ stream: true, stream_options: { include_usage: 'yes' } }, 400],
    [{ temperature: 3 }, 400],
    [{ top_p: -1 }, 400],
    [{ response_format: { type: 'json_object', schema: {} } }, 400],
    [{ messages: [{ role: 'user', content: 'é'.repeat(32768) }] }, 413],
  ]) {
    const reply = await post({ ...prompt, ...body })
    assert.equal(reply.status, status)
    assert.equal((await reply.json()).error.type, 'invalid_request_error')
  }
  for (const [opts, status] of [
    [{ body: '{' }, 400],
    [{ body: Buffer.from([0xff]) }, 400],
    [{ headers: { 'content-type': 'text/plain' } }, 415],
    [
      {
        body: (async function* () {
          yield ' '.repeat(40000)
          yield ' '.repeat(30000)
        })(),
        duplex: 'half',
      },
      413,
    ],
  ]) {
    const reply = await post(prompt, opts)
    assert.equal(reply.status, status)
    await reply.text()
  }
  assert.equal(starts, 0)
  assert.equal(requests.length, 0)
})

test('A startup failure is retryable without reporting private runtime details', async (t) => {
  const { post, requests } = await fixture(t, send, async () => {
    throw Error('private')
  })
  const res = await post(prompt)
  assert.equal(res.status, 503)
  assert.equal(
    (await res.json()).error.message,
    'Could not start this model on the GPU. Check the runtime panel or local setup.',
  )
  assert.equal(requests.length, 0)
})

test('SSE handles a split UTF-8 sequence and multiple frames, including final usage', async (t) => {
  const first = { choices: [{ delta: { content: 'Hi ✨' } }] }
  const last = { ...result, choices: [] }
  const text =
    'data: ' + JSON.stringify(first) + '\n\ndata: ' + JSON.stringify(last) + '\n\ndata: [DONE]\n\n'
  const { post, requests } = await fixture(t, (res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const bytes = Buffer.from(text.replaceAll('\n', '\r\n'))
    const split = bytes.indexOf('✨') + 1
    res.write(bytes.subarray(0, split))
    setTimeout(() => res.end(bytes.subarray(split)), 5)
  })
  const body = { ...prompt, stream: true, max_tokens: 1024, stream_options: { include_usage: true } }
  const reply = await post(body)
  assert.match(reply.headers.get('content-type'), /^text\/event-stream/)
  assert.equal(await reply.text(), text)
  assert.deepEqual(requests[0].body, body)
})

test('Upstream failures are sanitized, including after SSE starts', async (t) => {
  let i = 0
  const { post } = await fixture(t, (res) => {
    if (i++ === 0) {
      res.writeHead(400)
      res.end('private')
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.end('data: {"choices":[]}\n\ndata: {"error":"private"}\n\n')
  })
  const rejected = await post(prompt)
  assert.equal(rejected.status, 400)
  assert.doesNotMatch(await rejected.text(), /private/)
  const reply = await post({ ...prompt, stream: true })
  const text = await reply.text()
  assert.match(text, /server_error/)
  assert.doesNotMatch(text, /private|DONE/)
})

test(
  'Closing a pending or streaming client releases its runtime request',
  { timeout: 8000 },
  async (t) => {
    const active = Promise.withResolvers()
    const cancelled = Promise.withResolvers()
    const closed = Promise.withResolvers()
    let first = true
    const { post, requests } = await fixture(
      t,
      (res) => {
        res.once('close', () => closed.resolve())
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.write('data: {"choices":[]}\n\n')
      },
      (signal) => {
        if (!first) return
        first = false
        active.resolve()
        signal.addEventListener('abort', () => cancelled.resolve(), { once: true })
        return new Promise(() => {})
      },
    )
    const startup = new AbortController()
    const call = post(prompt, { signal: startup.signal })
    await active.promise
    startup.abort()
    await assert.rejects(call, { name: 'AbortError' })
    await cancelled.promise
    assert.equal(requests.length, 0)
    const stream = new AbortController()
    const response = await post({ ...prompt, stream: true }, { signal: stream.signal })
    assert.equal((await response.body.getReader().read()).done, false)
    stream.abort()
    await closed.promise
    assert.equal(requests.length, 1)
  },
)

test('Multiline data and a terminal marker at EOF survive SSE transport', async (t) => {
  const { post } = await fixture(t, (res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
    res.end(': heartbeat\n\ndata: {"choices":\ndata: []}\n\ndata: [DONE]')
  })
  const res = await post({ ...prompt, stream: true })
  assert.equal(await res.text(), 'data: {"choices": []}\n\ndata: [DONE]\n\n')
})

test('A stalled model startup gets a bounded wait and an abort signal', async (t) => {
  const schedule = globalThis.setTimeout
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) =>
    schedule(fn, ms === 180000 ? 25 : ms, ...args),
  )
  let aborted = false
  const { post, requests } = await fixture(t, send, (signal) => {
    signal.addEventListener(
      'abort',
      () => {
        aborted = true
      },
      { once: true },
    )
    return new Promise(() => {})
  })
  const res = await post(prompt)
  assert.equal(res.status, 504)
  assert.equal((await res.json()).error.type, 'server_error')
  assert.ok(aborted)
  assert.equal(requests.length, 0)
})
