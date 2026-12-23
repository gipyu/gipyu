import type { WebRecipe } from './responsive'

export type Tool = 'compress' | 'web'
export type Options = {
  tool: Tool
  limitKB: number
  format: 'jpeg' | 'webp'
  recipe: WebRecipe
  focusX: number
  focusY: number
}
export type Asset = { name: string; file: Blob; width?: number; height?: number }
export type Job = { input: File; options: Options }
