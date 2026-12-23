import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { inspectRequest, parseRequest, snippet } from './public/client.js'

const run = promisify(execFile)
const prompt = "Today's price is $10. \n''' \"quoted\" \\ tail 🎧"
const body = { model: 'pro-fixture', messages: [{ role: 'user', content: prompt }], stream: true }
const first = 'data: {"choices":[{"delta":{"content":"🎧"}}]}\n\n'
const last = 'data: [DONE]\n\n'
const env = { PATH: process.env.PATH, LANG: 'en_US.UTF-8', NO_PROXY: '127.0.0.1' }

test('The request editor checks UTF-8 bytes and preserves the API payload', () => {
  const source = JSON.stringify(body)
  assert.deepEqual(parseRequest(source), { value: body, size: Buffer.byteLength(source) })
  assert.throws(() => parseRequest('{'), /syntax/)
  for (const bad of ['null', '[]', '1']) assert.throws(() => parseRequest(bad), /one JSON object/)
  assert.throws(() => parseRequest(JSON.stringify({ content: 'é'.repeat(32768) })), /64 KiB/)
})

test('The API console sends the edited request and differentiates stream interruption, stop and failed HTTP', async (t) => {
  const calls = []
  const responses = [
    Response.json({ data: [{ id: 'pro-fixture' }] }),
    Response.json({ error: { message: 'Busy' } }, { status: 429 }),
    ...[first + last, first, 'data: {"error":{"message":"Runtime failed"}}\n\n', first + last].map(
      (text) => new Response(text, { headers: { 'content-type': 'text/event-stream; charset=utf-8' } }),
    ),
  ]
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push([path, options.method ?? 'GET', options.body])
    return responses.shift()
  })
  const status = [],
    parts = []
  const ctl = new AbortController()
  const inspect = (request, chunk = (s) => parts.push(s)) =>
    inspectRequest(request, ctl.signal, (...args) => status.push(args), chunk)
  assert.equal(await inspect(null), true)
  assert.deepEqual(calls.at(-1), ['/v1/models', 'GET', undefined])
  assert.equal(JSON.parse(parts.pop()).data[0].id, 'pro-fixture')
  assert.equal(await inspect(body), false)
  assert.deepEqual(status.at(-1), [429, false])
  assert.equal(JSON.parse(parts.pop()).error.message, 'Busy')
  assert.equal(await inspect(body), true)
  assert.deepEqual(calls.at(-1), ['/v1/chat/completions', 'POST', JSON.stringify(body)])
  assert.deepEqual(status.at(-1), [200, true])
  assert.deepEqual(parts, [first, last])
  await assert.rejects(inspect(body), /Incomplete/)
  assert.equal(await inspect(body), false)
  await assert.rejects(
    inspect(body, () => ctl.abort()),
    { name: 'AbortError' },
  )
})

async function fixture(t) {
  const calls = []
  const server = createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ data: [{ id: body.model }] }))
      return
    }
    if (req.url !== '/v1/chat/completions' || req.method !== 'POST') return res.writeHead(404).end()
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) raw += chunk
    const value = JSON.parse(raw)
    Object.defineProperty(value, 'wireBytes', { value: Buffer.byteLength(raw) })
    calls.push(value)
    const question = value.messages[0].content
    if (question === 'busy') {
      res.writeHead(429, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: { message: 'Busy' } }))
    } else if (value.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      const bytes = Buffer.from(first)
      const split = bytes.indexOf('🎧') + 1
      res.write(bytes.subarray(0, split))
      setTimeout(() => {
        res.write(bytes.subarray(split))
        res.end(question === 'interrupt' ? '' : last)
      }, 10)
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { content: '🎧' } }] }))
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const port = String(server.address().port)
  return { port, base: 'http://127.0.0.1:' + port + '/v1', calls }
}

test('All API snippets run against GET, POST and SSE on loopback', async (t) => {
  const { base, calls } = await fixture(t)
  for (const kind of ['curl', 'python', 'javascript', 'typescript']) {
    for (const request of [null, { ...body, stream: false }, body]) {
      const code = snippet(kind, base, request, { asWritten: true })
      const [bin, ...args] = {
        curl: ['/bin/sh', '-c'],
        python: ['python3', '-I', '-B', '-c'],
        javascript: [process.execPath, '--input-type=module', '--eval'],
        typescript: [
          process.execPath,
          '--experimental-strip-types',
          '--input-type=module-typescript',
          '--eval',
        ],
      }[kind]
      const { stdout } = await run(bin, [...args, code], { timeout: 8000, env })
      assert.ok(stdout.includes(request ? '🎧' : body.model))
      if (request) assert.deepEqual(calls.at(-1), request)
      if (request?.stream) assert.match(stdout, /\[DONE\]/)
    }
  }
  assert.equal(calls.length, 8)
  const boundary = { ...body, messages: [{ role: 'user', content: '' }] }
  boundary.messages[0].content = 'x'.repeat(65536 - Buffer.byteLength(JSON.stringify(boundary)))
  const code = snippet('curl', base, boundary, { asWritten: true })
  await run('/bin/sh', ['-c', code], { timeout: 8000, env })
  assert.equal(calls.at(-1).messages[0].content.length, boundary.messages[0].content.length)
  assert.equal(calls.at(-1).wireBytes, 65536)
})

test('Runnable Python and TypeScript discover the model and handle busy or incomplete responses', async (t) => {
  const { port, calls } = await fixture(t)
  for (const [bin, ...args] of [
    ['python3', '-I', '-B', 'examples/chat.py'],
    [process.execPath, '--import', 'tsx', 'examples/chat.ts'],
  ]) {
    const client = (question) => {
      const task = run(bin, [...args, '--port', port], { timeout: 8000, env })
      task.child.stdin.end(question)
      return task
    }
    const { stdout } = await client(prompt)
    assert.equal(stdout.trim(), '🎧')
    assert.equal(calls.at(-1).model, body.model)
    assert.deepEqual(calls.at(-1).messages, body.messages)
    await assert.rejects(client('busy'), /HTTP 429/)
    if (bin === process.execPath) await assert.rejects(client('interrupt'), /Incomplete event stream/)
  }
})
