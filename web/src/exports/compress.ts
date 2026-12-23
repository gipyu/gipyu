import type { Asset, Options } from './types'

export type Render = (
  width: number,
  height: number,
  format: 'webp' | 'jpeg' | 'png',
  quality: number,
) => Promise<Blob>

/** Probe actual encoded bytes. A lower quality alone cannot shrink the lossless
 * alpha plane of a WebP, so scale the original and measure again if necessary. */
export async function compress(
  base: string,
  source: ImageBitmap,
  { limitKB, format }: Options,
  render: Render,
): Promise<Asset> {
  if (!Number.isInteger(limitKB) || limitKB < 20 || limitKB > 5000)
    throw Error('Choose a whole number from 20 to 5000 KB.')
  if (format !== 'jpeg' && format !== 'webp') throw Error('Choose JPEG or WebP.')
  const limit = limitKB * 1000
  const name = base + '-' + limitKB + 'kb.' + (format === 'jpeg' ? 'jpg' : 'webp')
  const longest = Math.max(source.width, source.height)
  let edge = longest
  for (let i = 0; i < 10; i++) {
    const width = Math.max(1, Math.round((source.width * edge) / longest))
    const height = Math.max(1, Math.round((source.height * edge) / longest))
    const encode = (quality: number) => render(width, height, format, quality)
    let low = 60,
      high = 95
    let file = await encode(low)
    if (file.size > limit) {
      const ratio = Math.min(0.9, Math.sqrt(limit / file.size) * 0.95)
      edge = Math.max(1, Math.floor(edge * ratio))
      continue
    }
    // A generous budget often fits the top setting outright. On a large image
    // this avoids five extra full-frame WebP passes.
    if (file.size * 4 <= limit) {
      const best = await encode(high)
      if (best.size <= limit) return { name, file: best, width, height }
      high--
    }
    // Keep the best verified fit, including if encoded size is not strictly monotonic.
    while (low < high) {
      const quality = Math.ceil((low + high) / 2)
      const trial = await encode(quality)
      if (trial.size <= limit) {
        file = trial
        low = quality
      } else high = quality - 1
    }
    return { name, file, width, height }
  }
  throw Error('Could not fit this image. Increase the size limit and try again.')
}
