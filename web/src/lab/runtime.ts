import type { FailureKind, Message, Model } from './protocol'

export function limitsFor(id: Model) {
  return id === 'max' ? { context: 2048, reply: 384 } : { context: 4096, reply: 512 }
}

export function classifyFailure(error: unknown): FailureKind {
  const detail =
    error instanceof Error ? error.name + ' ' + error.message : typeof error === 'string' ? error : ''
  if (/context.?window|context length|exceed.*token|too many tokens/i.test(detail)) return 'context'
  if (/quota|storage is full|cache.*denied/i.test(detail)) return 'storage'
  if (/failed to fetch|network|HTTP|404|download|cache\.add/i.test(detail)) return 'network'
  if (
    /memory|device.*lost|gpu|adapter|allocat.*fail|creat.*buffer|shader.?f16|no model loaded|modelnotloaded/i.test(
      detail,
    )
  )
    return 'gpu'
  return 'other'
}

// Keep the runtime's exact assistant header out of the UI. Restoring it on a
// matching prompt and reply lets WebLLM reuse the previous conversation cache.
export const thinkPrefix = '<think>\n\n</think>\n\n'
export function restoreHistory(messages: Message[], history: Message[]) {
  return messages.map((msg, i) => {
    if (msg.role !== 'assistant') return msg
    const at = history.length - (messages.length - 1) + i
    if (
      history[at - 1]?.content !== messages[i - 1]?.content ||
      history[at]?.content !== thinkPrefix + msg.content
    )
      return msg
    return history[at]
  })
}

export async function compactHistory(messages: Message[], count: (text: string) => Promise<number>) {
  // Leave 192 tokens for the system message, role separators and chat template.
  const { context, reply } = limitsFor('max')
  let free = context - reply - 192
  let first = messages.length - 1
  free -= await count(messages[first].content)
  if (free < 0) throw Error('Message exceeds context window')
  while (first >= 2) {
    free -= (await count(messages[first - 2].content)) + (await count(messages[first - 1].content))
    if (free < 0) break
    first -= 2
  }
  return messages.slice(first)
}
