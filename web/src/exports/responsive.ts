import type { Asset } from './types.ts'

// Both the browser worker and the CLI generate the same markup and asset names.
// The host supplies an encoder so this module never imports a platform codec.
export type WebRecipe = { widths: number[]; quality: number; alt: string; sizes: string }
export const defaultRecipe: WebRecipe = {
  widths: [480, 768, 1280, 1920],
  quality: 82,
  alt: '',
  sizes: '100vw',
}

function normalizeWidths(widths: unknown): number[] {
  if (
    !Array.isArray(widths) ||
    !widths.length ||
    widths.length > 6 ||
    Array.from(widths).some((w) => !Number.isInteger(w) || w < 32 || w > 3840)
  )
    throw new Error('Choose 1 to 6 whole pixel widths from 32 to 3840.')
  return [...new Set<number>(widths)].sort((a, b) => a - b)
}

export function validateRecipe(value: unknown): WebRecipe {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Use an image recipe with widths, quality, alt and sizes.')
  const { widths, quality, alt, sizes } = value as Record<string, unknown>
  if (typeof quality !== 'number' || !Number.isInteger(quality) || quality < 40 || quality > 95)
    throw new Error('Choose a whole quality value from 40 to 95.')
  if (typeof alt !== 'string' || alt.length > 2048 || alt.includes('\0'))
    throw new Error('Use up to 2048 characters of alt text.')
  if (typeof sizes !== 'string' || !sizes.trim() || sizes.length > 2048 || sizes.includes('\0'))
    throw new Error('Enter a sizes value such as 100vw, up to 2048 characters.')
  return { widths: normalizeWidths(widths), quality, alt, sizes: sizes.trim() }
}

export function webWidths(sourceWidth: number, widths: number[]): number[] {
  if (!Number.isSafeInteger(sourceWidth) || sourceWidth < 1) throw new Error('Invalid image width.')
  return [...new Set(normalizeWidths(widths).map((w) => Math.min(w, sourceWidth)))]
}

export function imageBase(filename: string) {
  const stem = filename
    .split(/[\\/]/)
    .at(-1)!
    .replace(/\.[^.]+$/, '')
  const slug = stem
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 64)
    .replace(/^-|-$/g, '')
  if (!slug) return 'image'
  return /^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug) ? 'image-' + slug : slug
}

function attr(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

type Format = 'webp' | 'jpeg' | 'png'
type Render = (width: number, height: number, format: Format, quality: number) => Promise<Blob>

export async function buildWebKit(
  base: string,
  width: number,
  height: number,
  alpha: boolean,
  recipe: WebRecipe,
  render: Render,
): Promise<Asset[]> {
  if (!Number.isSafeInteger(height) || height < 1) throw new Error('Invalid image height.')
  const settings = validateRecipe(recipe)
  const widths = webWidths(width, settings.widths)
  const stem = imageBase(base)
  const assets: Asset[] = []
  const files: { name: string; format: Format; width: number; height: number; bytes: number }[] = []
  const fallback = alpha ? 'png' : 'jpeg'
  for (const format of ['webp', fallback] as const) {
    for (const w of widths) {
      const h = Math.max(1, Math.round((w * height) / width))
      const name = stem + '-' + w + '.' + (format === 'jpeg' ? 'jpg' : format)
      const file = await render(w, h, format, settings.quality)
      if (!file.size || file.type !== 'image/' + format)
        throw new Error('Could not encode ' + name + '.')
      assets.push({ name, file, width: w, height: h })
      files.push({ name, format, width: w, height: h, bytes: file.size })
    }
  }
  const srcset = (type: Format) =>
    files
      .filter((f) => f.format === type)
      .map((f) => f.name + ' ' + f.width + 'w')
      .join(', ')
  const src = files.at(-1)!
  const sizes = attr(settings.sizes)
  const markup = `<picture>
  <source type="image/webp" srcset="${srcset('webp')}" sizes="${sizes}">
  <img src="${src.name}"
       srcset="${srcset(fallback)}"
       sizes="${sizes}"
       width="${src.width}" height="${src.height}"
       style="max-width: 100%; height: auto"
       alt="${attr(settings.alt)}">
</picture>
`
  const json = (value: unknown) =>
    new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' })
  assets.push(
    { name: 'picture.html', file: new Blob([markup], { type: 'text/html' }) },
    { name: 'manifest.json', file: json({ source: { width, height, alpha }, files }) },
    { name: 'recipe.json', file: json(settings) },
  )
  return assets
}
