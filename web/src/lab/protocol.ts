export const modelIds = ['quick', 'plus', 'phi', 'max'] as const
export type Model = (typeof modelIds)[number]
export const assetBase = (model: Model) =>
  new URL('/weights/resolve/v1/' + model + '/', location.origin).href
export type Message = { role: 'user' | 'assistant'; content: string }
export type Job = { model: Model; messages: Message[] }
export type FailureKind = 'gpu' | 'storage' | 'network' | 'context' | 'other' | 'busy'
export type Update =
  | { type: 'progress'; progress: number; preparing?: boolean; upload?: boolean }
  | { type: 'ready' }
  | { type: 'shortened' }
  | { type: 'text'; delta: string; rate?: number }
  | { type: 'done'; speed: number; count: number; truncated: boolean }
  | { type: 'error'; kind: FailureKind; message: string }
