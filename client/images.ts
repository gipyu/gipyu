import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { limits, Problem } from '../web/src/core.ts'
import { inspect } from '../web/src/gpu/header.ts'
import { exportDimensions } from '../web/src/exports/dimensions.ts'
import { checkPng } from '../web/src/exports/png.ts'
import {
  buildWebKit,
  defaultRecipe,
  imageBase,
  validateRecipe,
  type WebRecipe,
} from '../web/src/exports/responsive.ts'

const help = `GIPYU · responsive images
npm run images -- --input photo.jpg --out new-folder [--recipe recipe.json]
Use one JPG, PNG or WebP file or a folder of still images. A directory produces
one kit per image. The output folder must be new. All encoding runs locally.`
const mime = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
])
const mimeFor = (file: string) => mime.get(extname(file).toLowerCase())

async function getRecipe(path: string) {
  const info = await stat(path)
  if (!info.isFile() || info.size > 65536) throw new Error('Choose a recipe file up to 64 KiB.')
  const text = await readFile(path, 'utf8')
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('Check the JSON syntax of your image recipe.')
  }
  return validateRecipe(value)
}

async function encode(path: string, base: string, recipe: WebRecipe) {
  const type = mimeFor(path)
  if (!type) throw new Error('Choose a still JPG, PNG or WebP file.')
  const info = await stat(path)
  if (!info.isFile() || !info.size || info.size > limits.input)
    throw new Error('Choose a nonempty image up to 32 MiB.')
  const bytes = await readFile(path)
  const blob = new Blob([bytes], { type })
  await inspect(blob, exportDimensions)
  if (type === 'image/png') await checkPng(blob)
  const input = sharp(bytes, { limitInputPixels: limits.upscalePixels })
  const meta = await input.metadata()
  if ((meta.pages ?? 1) > 1) throw new Error('Choose a single-frame image.')
  const { width, height } = meta.autoOrient
  exportDimensions(width, height)
  const alpha = meta.hasAlpha && !(await input.stats()).isOpaque
  return buildWebKit(base, width, height, alpha, recipe, async (w, h, format, quality) => {
    const resized = input.clone().autoOrient().resize(w, h, { fit: 'fill' })
    const result =
      format === 'png'
        ? resized.png()
        : format === 'jpeg'
          ? resized.jpeg({ quality })
          : resized.webp({ quality })
    return new Blob([new Uint8Array(await result.toBuffer())], { type: 'image/' + format })
  })
}

async function main() {
  const args = parseArgs({
    options: {
      input: { type: 'string' },
      out: { type: 'string' },
      recipe: { type: 'string' },
      help: { type: 'boolean' },
    },
  }).values
  if (args.help) return console.log(help)
  if (!args.input || !args.out) throw new Error(help)
  const input = resolve(args.input)
  const out = resolve(args.out)
  const recipe = args.recipe === undefined ? defaultRecipe : await getRecipe(args.recipe)
  const batch = (await stat(input)).isDirectory()
  const paths = batch
    ? (await readdir(input, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && mimeFor(entry.name))
        .map((entry) => join(input, entry.name))
        .sort()
    : [input]
  if (!paths.length) throw new Error('No JPG, PNG or WebP files found in the input folder.')
  await mkdir(dirname(out), { recursive: true })
  await mkdir(out)
  const used = new Set<string>()
  let completed = 0
  for (const path of paths) {
    const stem = imageBase(basename(path))
    let base = stem
    for (let n = 2; used.has(base); n++) {
      const suffix = '-' + n
      base = stem.slice(0, 64 - suffix.length).replace(/-$/, '') + suffix
    }
    used.add(base)
    const dir = batch ? join(out, base) : out
    try {
      const assets = await encode(path, base, recipe)
      if (batch) await mkdir(dir)
      let bytes = 0
      for (const { file, name } of assets) {
        await writeFile(join(dir, name), new Uint8Array(await file.arrayBuffer()), { flag: 'wx' })
        bytes += file.size
      }
      console.log(
        JSON.stringify({ input: basename(path), kit: batch ? base : '.', files: assets.length, bytes }),
      )
      completed++
    } catch (error) {
      console.error('GIPYU · ' + JSON.stringify(basename(path)) + ' · ' + message(error))
      process.exitCode = 1
    }
  }
  console.log(JSON.stringify({ completed, total: paths.length, out }))
}

function message(error: unknown) {
  if (error instanceof Problem)
    return error.code === 'dimensions'
      ? 'Maximum input is 40 MP and 12000 pixels per side.'
      : 'Check the image format and extension.'
  if (error instanceof Error) {
    if ('code' in error) {
      if (error.code === 'EEXIST') return 'Destination exists. Choose a new folder.'
      return 'Check the arguments, file paths and permissions.'
    }
    return error.message
  }
  return 'Could not create web images.'
}
main().catch((error) => {
  console.error('GIPYU · ' + message(error))
  process.exitCode = 1
})
