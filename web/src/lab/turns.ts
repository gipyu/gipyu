import type { Message, Model } from './protocol'
export type Turn = {
  model: Model
  prompt: string
  text: string
  shortened: boolean
  document?: 'full' | 'excerpt'
  speed?: number
  count?: number
  stopped?: boolean
  truncated?: boolean
}
// Leave room in the 4,096-token context for role markers, instructions and
// up to 512 generated tokens. Bytes give a safe bound for byte-level BPE.
const encoder = new TextEncoder()
export function conversation(turns: Turn[], prompt: string) {
  let remaining = 3200 - encoder.encode(prompt).length
  if (remaining < 0) return null
  const messages: Message[] = [{ role: 'user', content: prompt }]
  for (const turn of turns.slice(-6).reverse()) {
    if (turn.stopped || !turn.text) continue
    remaining -= encoder.encode(turn.prompt + turn.text).length
    if (remaining < 0) break
    messages.unshift({ role: 'user', content: turn.prompt }, { role: 'assistant', content: turn.text })
  }
  return messages
}
