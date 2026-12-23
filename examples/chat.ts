// Stream the local companion's single-line data events. Run with tsx.
import { parseArgs } from 'node:util'
import { text } from 'node:stream/consumers'

type Event = {
  error?: { message: string }
  choices?: { delta?: { content?: string }; finish_reason?: string }[]
}

async function* events(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let pending = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      pending += decoder.decode(value, { stream: !done })
      const lines = pending.split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) if (line.startsWith('data:')) yield line.slice(5).trim()
      if (done) return
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

async function ask(port: number, question: string) {
  const base = 'http://127.0.0.1:' + port + '/v1'
  const options = { signal: AbortSignal.timeout(200_000), redirect: 'error' } as const
  const list = await fetch(base + '/models', options)
  if (!list.ok) throw Error('Model discovery failed with HTTP ' + list.status)
  const model: string = (await list.json()).data[0].id
  const response = await fetch(base + '/chat/completions', {
    ...options,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: question }],
      max_tokens: 128,
      temperature: 0,
      stream: true,
    }),
  })
  if (!response.ok) {
    const detail = (await response.json()).error?.message ?? 'Request failed'
    throw Error('HTTP ' + response.status + ' · ' + detail)
  }
  if (!response.body) throw Error('Missing response body.')
  let truncated = false
  for await (const raw of events(response.body)) {
    if (raw === '[DONE]') {
      process.stdout.write('\n')
      if (truncated) throw Error('Output truncated. Increase max_tokens or shorten your question.')
      return
    }
    const event: Event = JSON.parse(raw)
    if (event.error) throw Error(event.error.message)
    const choice = event.choices?.[0]
    if (choice?.finish_reason === 'length') truncated = true
    if (choice?.delta?.content) process.stdout.write(choice.delta.content)
  }
  throw Error('Incomplete event stream.')
}

async function main() {
  const { values } = parseArgs({ options: { port: { type: 'string', default: '4672' } } })
  const port = Number(values.port)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid loopback port.')
  if (process.stdin.isTTY) process.stderr.write('Enter a question, press Enter, then Ctrl+D.\n')
  const question = (await text(process.stdin)).trim()
  if (!question) throw Error('Enter a question.')
  await ask(port, question)
}

main().catch((error) => {
  console.error('GIPYU · ' + error.message)
  process.exitCode = 1
})
