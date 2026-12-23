function modelError(value, fallback) {
  const message = typeof value === 'string' ? value : value?.message
  return new Error(typeof message === 'string' && message.trim() ? message.slice(0, 300) : fallback)
}

// Keep partial UTF-8 characters, lines and events separate. TCP reads need not
// end at any of those boundaries. An unfinished reply never counts as a success.
async function* events(body, signal) {
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const abort = () => void reader.cancel().catch(() => {})
  signal?.addEventListener('abort', abort, { once: true })
  let buffer = ''
  let fields = []
  try {
    signal?.throwIfAborted()
    for (;;) {
      const { value, done } = await reader.read()
      signal?.throwIfAborted()
      buffer += decoder.decode(value, { stream: !done })
      let start = 0
      for (let i = 0; i < buffer.length; i++) {
        const c = buffer[i]
        if (c !== '\r' && c !== '\n') continue
        if (c === '\r' && i + 1 === buffer.length && !done) break
        const line = buffer.slice(start, i)
        if (c === '\r' && buffer[i + 1] === '\n') i++
        start = i + 1
        if (line === '' && fields.length) {
          yield fields.join('\n')
          fields = []
          signal?.throwIfAborted()
        } else if (line === 'data') fields.push('')
        else if (line.startsWith('data:')) fields.push(line.slice(5).replace(/^ /, ''))
      }
      buffer = buffer.slice(start)
      if (done) {
        if (buffer.startsWith('data:')) fields.push(buffer.slice(5))
        if (fields.length) yield fields.join('\n')
        return
      }
    }
  } finally {
    signal?.removeEventListener('abort', abort)
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

export async function generate(payload, signal, onToken = () => {}, endpoint = '/v1/chat/completions') {
  signal?.throwIfAborted()
  const started = performance.now()
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ ...payload, stream: true, stream_options: { include_usage: true } }),
    redirect: 'error',
    signal,
  })
  if (
    !response.ok ||
    !response.body ||
    response.headers.get('content-type')?.includes('application/json')
  ) {
    const detail = await response.json().catch(() => null)
    signal?.throwIfAborted()
    throw modelError(detail?.error, 'The model could not stream a reply (HTTP ' + response.status + ').')
  }
  const result = {
    text: '',
    promptTokens: null,
    completionTokens: null,
    tokensPerSecond: null,
    firstTokenMs: null,
    elapsedMs: null,
    finishReason: null,
  }
  for await (const data of events(response.body, signal)) {
    signal?.throwIfAborted()
    if (!data.trim()) continue
    if (data.trim() === '[DONE]') {
      result.elapsedMs = performance.now() - started
      return result
    }
    let frame
    try {
      frame = JSON.parse(data)
    } catch {
      throw new Error('The model returned invalid stream data.')
    }
    if (frame?.error) throw modelError(frame.error, 'The model stopped unexpectedly.')
    const { prompt_tokens: prompt, completion_tokens: completion } = frame?.usage ?? {}
    if (Number.isSafeInteger(prompt) && prompt >= 0) result.promptTokens = prompt
    if (Number.isSafeInteger(completion) && completion >= 0) result.completionTokens = completion
    const rate = frame?.timings?.predicted_per_second
    if (Number.isFinite(rate) && rate >= 0) result.tokensPerSecond = rate
    const choice = frame?.choices?.[0]
    if (typeof choice?.finish_reason === 'string') result.finishReason = choice.finish_reason
    const delta = choice?.delta?.content
    if (typeof delta === 'string' && delta.length) {
      result.firstTokenMs ??= performance.now() - started
      result.text += delta
      onToken(delta)
    }
  }
  throw new Error('The stream ended before the model finished. Try again.')
}

// Snippets run in a local process. Keep prompt data separate from executable
// source, including when it contains quotes, shell syntax or several lines.
export function snippet(kind, base, payload, { asWritten = false } = {}) {
  const get = payload == null
  const endpoint = base.replace(/\/+$/, '') + (get ? '/models' : '/chat/completions')
  const url = JSON.stringify(endpoint)
  const body = asWritten ? payload : { ...payload, stream: false }
  if (!asWritten) delete body.stream_options
  const formatted = JSON.stringify(body, null, 2)
  // The shell here-document adds a newline. curl --data strips it at the exact byte cap.
  const json = new TextEncoder().encode(formatted).byteLength < 65536 ? formatted : JSON.stringify(body)
  const stream = !get && body.stream === true
  const curl =
    'curl -sS --noproxy "*" ' + (stream ? '-N ' : '') + "'" + endpoint.replaceAll("'", "'\\''") + "'"
  switch (kind) {
    case 'curl':
      if (get) return curl
      return [
        curl + ' \\',
        "  -H 'Content-Type: application/json' \\",
        new TextEncoder().encode(json).byteLength === 65536
          ? "  --data @- <<'JSON'"
          : "  --data-binary @- <<'JSON'",
        json,
        'JSON',
      ].join('\n')
    case 'python':
      return [
        'import json',
        'from urllib.request import Request, ProxyHandler, build_opener',
        '',
        'urlopen = build_opener(ProxyHandler({})).open',
        ...(get
          ? ['request = Request(' + url + ')']
          : [
              "data = r'''" + json.replaceAll("'", '\\u0027') + "'''.encode('utf-8')",
              'request = Request(' + url + ', data=data,',
              '                  headers={"Content-Type": "application/json"})',
            ]),
        'with urlopen(request, timeout=200) as response:',
        ...(stream
          ? ['    for line in response:', '        print(line.decode("utf-8"), end="", flush=True)']
          : [
              get
                ? '    print(json.load(response)["data"])'
                : '    print(json.load(response)["choices"][0]["message"]["content"])',
            ]),
      ].join('\n')
    case 'typescript':
    case 'javascript': {
      const ts = kind === 'typescript'
      return [
        ...(ts ? ['export {}', ''] : []),
        ...(!get ? ['const payload' + (ts ? ': Record<string, unknown>' : '') + ' = ' + json] : []),
        'const response = await fetch(' + url + ', {',
        ...(!get
          ? [
              "  method: 'POST',",
              "  headers: { 'Content-Type': 'application/json' },",
              '  body: JSON.stringify(payload),',
            ]
          : []),
        "  redirect: 'error',",
        '  signal: AbortSignal.timeout(200000),',
        '})',
        'if (!response.ok) throw new Error(await response.text())',
        ...(stream
          ? [
              "if (!response.body) throw new Error('No stream')",
              'const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()',
              'for (;;) {',
              '  const { done, value } = await reader.read()',
              '  if (done) break',
              '  process.stdout.write(value)',
              '}',
            ]
          : [
              'const result = await response.json()',
              get ? 'console.log(result.data)' : 'console.log(result.choices[0].message.content)',
            ]),
      ].join('\n')
    }
    default:
      throw new Error('Choose curl, python, typescript or javascript.')
  }
}

// Expose only the two documented routes. The editor supplies JSON data,
// never URLs, headers or executable code.
export async function inspectRequest(body, signal, onHeaders, onChunk) {
  const get = body == null
  const reply = await fetch(get ? '/v1/models' : '/v1/chat/completions', {
    signal,
    redirect: 'error',
    ...(!get
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  })
  const stream = reply.headers.get('content-type')?.split(';')[0] === 'text/event-stream'
  onHeaders(reply.status, stream)
  if (!stream) {
    const result = await reply.json()
    signal.throwIfAborted()
    onChunk(JSON.stringify(result, null, 2))
    return reply.ok && !result?.error
  }
  for await (const data of events(reply.body, signal)) {
    onChunk('data: ' + data + '\n\n')
    if (data.trim() === '[DONE]') return reply.ok
    if (JSON.parse(data)?.error) return false
  }
  throw Error('Incomplete event stream.')
}

export function parseRequest(raw) {
  let value
  try {
    value = JSON.parse(raw)
  } catch {
    throw Error('Check the JSON syntax.')
  }
  if (!value || Array.isArray(value) || typeof value !== 'object') throw Error('Use one JSON object.')
  const size = new TextEncoder().encode(JSON.stringify(value)).byteLength
  if (size > 65536) throw Error('Body exceeds 64 KiB.')
  return { value, size }
}
