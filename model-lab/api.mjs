import { once } from 'node:events'
import { request } from 'node:http'

const maxRequest = 64 * 1024
const maxReply = 4 * 1024 * 1024
const route = '/v1/chat/completions'
const keys = [
  'model',
  'messages',
  'max_tokens',
  'temperature',
  'top_p',
  'stream',
  'stream_options',
  'response_format',
]

class RequestError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

function only(obj, fields) {
  return (
    obj !== null &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    Object.keys(obj).every((key) => fields.includes(key))
  )
}

function validate(body, { model, context }) {
  if (!only(body, keys)) throw new RequestError('Use only supported chat fields.')
  if (typeof body.model !== 'string' || body.model !== model)
    throw new RequestError('Choose the local model listed by GET /v1/models.', 404)
  if (
    !Array.isArray(body.messages) ||
    !body.messages.length ||
    !body.messages.every(
      (item) =>
        only(item, ['role', 'content']) &&
        ['system', 'user', 'assistant'].includes(item.role) &&
        typeof item.content === 'string' &&
        item.content.trim().length > 0,
    ) ||
    !body.messages.some((item) => item.role === 'user')
  )
    throw new RequestError(
      'Use text messages with system, user or assistant roles and at least one user message.',
    )

  const { max_tokens = 256, temperature, top_p, stream = false, stream_options, response_format } = body
  if (!Number.isInteger(max_tokens) || max_tokens < 1 || max_tokens > 1024 || max_tokens >= context)
    throw new RequestError('Choose 1 to 1024 output tokens within the model context.')
  if (
    temperature !== undefined &&
    !(Number.isFinite(temperature) && temperature >= 0 && temperature <= 2)
  )
    throw new RequestError('Choose a temperature from 0 to 2.')
  if (top_p !== undefined && !(Number.isFinite(top_p) && top_p >= 0 && top_p <= 1))
    throw new RequestError('Choose top_p from 0 to 1.')
  if (typeof stream !== 'boolean') throw new RequestError('Set stream to true or false.')
  if (
    stream_options !== undefined &&
    (!stream ||
      !only(stream_options, ['include_usage']) ||
      typeof stream_options.include_usage !== 'boolean')
  )
    throw new RequestError('Use stream_options.include_usage only with streaming enabled.')
  if (
    response_format !== undefined &&
    (!only(response_format, ['type']) || !['json_object', 'text'].includes(response_format.type))
  )
    throw new RequestError('Choose text or json_object for response_format.type.')
  return { ...body, max_tokens, stream }
}

async function parse(req) {
  if (req.method !== 'POST') throw new RequestError('Use POST for chat completions.', 405)
  if (
    req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
    (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')
  )
    throw new RequestError('Send uncompressed application/json.', 415)
  const tooLarge = new RequestError('Limit the JSON request to 64 KiB.', 413)
  if (+req.headers['content-length'] > maxRequest) throw tooLarge
  let size = 0
  const chunks = []
  // A chunked request can exceed the cap without a Content-Length header.
  // Keep the socket intact long enough to return the validation error.
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    size += part.length
    if (size > maxRequest) throw tooLarge
    chunks.push(part)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  } catch {
    throw new RequestError('Send valid UTF-8 JSON.')
  }
}

function infer(socketPath, body, signal) {
  const data = Buffer.from(JSON.stringify(body))
  return new Promise((resolve, reject) => {
    const out = request(
      {
        agent: false,
        socketPath,
        signal,
        method: 'POST',
        path: route,
        headers: { 'Content-Type': 'application/json', 'Content-Length': data.length },
      },
      resolve,
    )
    out.once('error', reject)
    out.end(data)
  })
}

function writeError(res, status, message) {
  if (res.destroyed || res.writableEnded) return
  const payload = JSON.stringify({
    error: { message, type: status >= 500 ? 'server_error' : 'invalid_request_error' },
  })
  if (res.headersSent) {
    res.end('data: ' + payload + '\n\n')
  } else {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      Connection: 'close',
    })
    res.end(payload)
  }
}

// Keep native usage and timings. Runtime diagnostics must never be sent to callers.
function completion(data) {
  const value = JSON.parse(data)
  if (value?.error || !Array.isArray(value?.choices)) throw Error()
  return data
}

async function reply(upstream, res, stream, signal) {
  const kind = upstream.headers['content-type']?.split(';')[0].trim()
  if (upstream.statusCode !== 200) {
    if ([400, 413, 422].includes(upstream.statusCode))
      throw new RequestError(
        'The model rejected this request. Try a shorter prompt or fewer output tokens.',
      )
    if ([429, 503].includes(upstream.statusCode))
      throw new RequestError('The model is busy or loading. Try again shortly.', 503)
    throw Error()
  }
  if (kind !== (stream ? 'text/event-stream' : 'application/json')) throw Error()
  const headers = { 'Content-Type': kind + '; charset=utf-8', 'Cache-Control': 'no-store' }
  let pending = ''
  for await (const text of decoded(upstream, stream)) {
    pending += text
    if (!stream) continue
    // TCP chunks may split characters or contain several events.
    const events = pending.split(/\r?\n\r?\n/)
    pending = events.pop()
    for (const event of events) {
      const data = event
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .join(' ')
      if (!data) continue
      const done = data === '[DONE]'
      if (!done) completion(data)
      if (!res.headersSent) res.writeHead(200, headers)
      if (!res.write('data: ' + data + '\n\n')) await once(res, 'drain', { signal })
      if (done) {
        res.end()
        return
      }
    }
  }
  if (stream) throw Error()
  const payload = completion(pending)
  res.writeHead(200, headers)
  res.end(payload)
}

async function* decoded(upstream, stream) {
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  for await (const part of upstream) {
    size += part.length
    if (size > maxReply) throw Error()
    yield decoder.decode(part, { stream: true })
  }
  // A final event may omit the blank line before the socket closes.
  yield decoder.decode() + (stream ? '\n\n' : '')
}

async function start(ensureReady, signal) {
  if (!ensureReady) return
  // Release the request even if a slow startup hasn't observed an abort yet.
  let cancel
  const interrupted = new Promise((_, reject) => {
    cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
  })
  try {
    await Promise.race([ensureReady(signal), interrupted])
  } catch {
    throw new RequestError(
      'Could not start this model on the GPU. Check the runtime panel or local setup.',
      503,
    )
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}

export async function chat(req, res, { model, socketPath, context, ensureReady }) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  res.once('close', cancel)
  let upstream
  let timer = setTimeout(() => writeError(res, 408, 'The request body timed out.'), 15000)
  try {
    const body = validate(await parse(req), { model, context })
    clearTimeout(timer)
    if (res.destroyed || res.writableEnded) return
    timer = setTimeout(() => {
      writeError(res, 504, 'The model took too long to respond.')
      cancel()
    }, 180000)
    if (typeof socketPath !== 'string' || !socketPath) throw Error()
    await start(ensureReady, controller.signal)
    controller.signal.throwIfAborted()
    upstream = await infer(socketPath, body, controller.signal)
    await reply(upstream, res, body.stream, controller.signal)
  } catch (error) {
    if (error instanceof RequestError) writeError(res, error.status, error.message)
    else writeError(res, 502, 'Could not finish the local model response. Try again.')
  } finally {
    clearTimeout(timer)
    res.off('close', cancel)
    upstream?.destroy()
    if (!req.complete) req.resume()
  }
}
