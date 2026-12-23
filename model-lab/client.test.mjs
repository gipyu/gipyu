import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { generate, snippet } from './public/client.js'

const run = promisify(execFile)
const payload = {
  model: 'local-test',
  messages: [{ role: 'user', content: "It's \"Wednesday\"\nLine two. ''' \\ $HOME `var` — 🌱 漢字" }],
  max_tokens: 48,
  temperature: 0,
  response_format: { type: 'json_object' },
}
function stream(text, step = Infinity) {
  const bytes = new TextEncoder().encode(text)
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += step) controller.enqueue(bytes.slice(i, i + step))
        controller.close()
      },
    }),
    { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } },
  )
}
const frame = (delta) => 'data: ' + JSON.stringify({ choices: [{ delta: { content: delta } }] }) + '\n\n'

test('Fragmented UTF-8 stream preserves metrics, multiline events and first content latency', async (t) => {
  let now = 10
  t.mock.method(performance, 'now', () => now)
  const request = Object.freeze({ ...payload, stream: false, stream_options: { include_usage: false } })
  const controller = new AbortController()
  const chunks = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    assert.equal(path, '/v1/chat/completions')
    assert.equal(init.method, 'POST')
    assert.equal(init.signal, controller.signal)
    assert.deepEqual(JSON.parse(init.body), {
      ...payload,
      stream: true,
      stream_options: { include_usage: true },
    })
    assert.equal(init.headers['Content-Type'], 'application/json')
    now += 12
    return stream(
      [
        ': keep-alive',
        '',
        'event: message',
        'data: {"choices":[{"delta":{"role":"assistant","content":""}}]}',
        '',
        'data: {"choices":',
        'data:[{"delta":{"content":"Hi 🌱"}}]}',
        '',
        'data: {"choices":[{"delta":{"content":" 漢字"}}]}',
        '',
        'data: {"choices":[{"delta":{},"finish_reason":"length"}],"timings":{"predicted_per_second":31.52}}',
        '',
        'data: {"choices":[],"usage":{"prompt_tokens":23,"completion_tokens":7}}',
        '',
        'data: [DONE]',
        '',
        '',
      ].join('\r\n'),
      1,
    )
  })
  const result = await generate(request, controller.signal, (piece) => {
    chunks.push(piece)
    now += 20
  })
  assert.deepEqual(chunks, ['Hi 🌱', ' 漢字'])
  assert.deepEqual(result, {
    text: 'Hi 🌱 漢字',
    promptTokens: 23,
    completionTokens: 7,
    tokensPerSecond: 31.52,
    firstTokenMs: 12,
    elapsedMs: 52,
    finishReason: 'length',
  })
})

test('Missing usage stays unknown and empty completions have no first token', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    stream('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]'),
  )
  const result = await generate(payload)
  for (const key of ['firstTokenMs', 'tokensPerSecond', 'promptTokens', 'completionTokens'])
    assert.equal(result[key], null)
  assert.equal(result.text, '')
  assert.equal(result.finishReason, 'stop')
})

test('Stop before dispatch, within a chunk and during a pending read', async (t) => {
  const c = new AbortController()
  const seen = []
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    stream(frame('one') + frame('two') + 'data: [DONE]\n\n'),
  )
  await assert.rejects(generate(payload, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(fetch.mock.callCount(), 0)
  await assert.rejects(
    generate(payload, c.signal, (text) => {
      seen.push(text)
      c.abort()
    }),
    { name: 'AbortError' },
  )
  assert.deepEqual(seen, ['one'])
  const waiting = new AbortController()
  let cancelled = false
  fetch.mock.mockImplementation(
    async () =>
      new Response(
        new ReadableStream({
          cancel() {
            cancelled = true
          },
        }),
      ),
  )
  const pending = generate(payload, waiting.signal)
  await new Promise((resolve) => setImmediate(resolve))
  waiting.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.ok(cancelled)
})

test('HTTP failures, midstream errors, malformed events and interrupted replies reject', async (t) => {
  const samples = [
    [Response.json({ error: { message: 'Busy' } }, { status: 429 }), /Busy/],
    [new Response('private upstream details', { status: 502 }), /HTTP 502/],
    [stream(frame('partial') + 'data: {"error":{"message":"Too long"}}\n\n'), /Too long/],
    [stream('data: not JSON\n\n'), /invalid stream/],
    [stream(frame('partial')), /ended before/],
  ]
  const fetch = t.mock.method(globalThis, 'fetch')
  for (const [response, expected] of samples) {
    fetch.mock.mockImplementation(async () => response)
    await assert.rejects(generate(payload), expected)
  }
})

test('All three snippets send the same non-streaming request to a local mock', async (t) => {
  const calls = []
  const server = createServer(async (req, res) => {
    let json = ''
    req.setEncoding('utf8')
    for await (const chunk of req) json += chunk
    calls.push([req.method, req.url, req.headers['content-type'], JSON.parse(json)])
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { content: 'Success' } }] }))
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port + '/v1/'
  const request = { ...payload, stream: true, stream_options: { include_usage: true } }
  const opts = {
    timeout: 8000,
    env: { PATH: process.env.PATH, LANG: 'en_US.UTF-8', NO_PROXY: '127.0.0.1' },
  }
  for (const kind of ['curl', 'python', 'javascript']) {
    const source = snippet(kind, base, request)
    const [bin, ...args] =
      kind === 'curl'
        ? ['/bin/sh', '-c', source]
        : kind === 'python'
          ? ['python3', '-I', '-B', '-c', source]
          : [process.execPath, '--input-type=module', '--eval', source]
    const { stdout } = await run(bin, args, opts)
    assert.match(stdout, /Success/)
    assert.deepEqual(calls.at(-1), [
      'POST',
      '/v1/chat/completions',
      'application/json',
      { ...payload, stream: false },
    ])
  }
  assert.equal(calls.length, 3)
  assert.equal(request.stream_options.include_usage, true)
  assert.throws(() => snippet('unsupported', base, request), /Choose/)
})
