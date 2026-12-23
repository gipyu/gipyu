import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { promisify } from 'node:util'
import sharp from 'sharp'
import {
  buildWebKit,
  defaultRecipe,
  imageBase,
  validateRecipe,
  webWidths,
} from '../web/src/exports/responsive.ts'

const run = promisify(execFile)
const cli = (input: string, out: string, ...options: string[]) =>
  run(process.execPath, [
    '--import',
    'tsx',
    'client/images.ts',
    '--input',
    input,
    '--out',
    out,
    ...options,
  ])

async function fixtures(t: TestContext) {
  await mkdir('.work', { recursive: true })
  const dir = await mkdtemp('.work/web-images-')
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

test('Web recipes keep real widths without enlarging the source', () => {
  assert.deepEqual(
    validateRecipe({ ...defaultRecipe, widths: [800, 320, 800, 480] }).widths,
    [320, 480, 800],
  )
  assert.deepEqual(webWidths(512, defaultRecipe.widths), [480, 512])
  assert.deepEqual(webWidths(13, defaultRecipe.widths), [13])
  for (const widths of [[], [31], [32.3], [3841], ['64'], [32, 33, 34, 35, 36, 37, 38], {}])
    assert.throws(() => validateRecipe({ ...defaultRecipe, widths }), /width/)
  for (const quality of [39, 96, 80.3, '85', null])
    assert.throws(() => validateRecipe({ ...defaultRecipe, quality }), /quality/)
  assert.throws(() => validateRecipe({ ...defaultRecipe, sizes: '  ' }), /sizes/)
  assert.throws(() => validateRecipe({ ...defaultRecipe, alt: 0 }), /alt/)
  assert.equal(imageBase('folder/Été • 2026.JPG'), 'ete-2026')
  assert.equal(imageBase('🌿.png'), 'image')
  assert.equal(imageBase('CON.png'), 'image-con')
})

test('Web kits escape caption and layout text and catch unsupported encoders', async () => {
  const recipe = {
    ...defaultRecipe,
    alt: 'A "glass" <lens> & camera',
    sizes: '(width < 35em) 100vw, 540px',
  }
  const kit = await buildWebKit(
    'A folder/Lens 17.jpg',
    634,
    454,
    false,
    recipe,
    async (_w, _h, format, q) => {
      assert.equal(q, 82)
      return new Blob(['test'], { type: 'image/' + format })
    },
  )
  const html = await kit.find((f) => f.name === 'picture.html')!.file.text()
  assert.match(html, /alt="A &quot;glass&quot; &lt;lens&gt; &amp; camera"/)
  assert.match(html, /sizes="\(width &lt; 35em\) 100vw, 540px"/)
  assert.match(html, /srcset="lens-17-480.webp 480w, lens-17-634.webp 634w"/)
  assert.match(html, /srcset="lens-17-480.jpg 480w, lens-17-634.jpg 634w"/)
  assert.match(html, /width="634" height="454"/)
  await assert.rejects(
    buildWebKit('bad', 1, 1, true, recipe, async () => new Blob(['oops'], { type: 'image/png' })),
    /encode/,
  )
})

test('Image CLI saves a reusable recipe and preserves transparency, names and image dimensions', async (t) => {
  const root = await fixtures(t)
  const input = join(root, 'Lens Cover.png')
  const out = join(root, 'site', 'lens')
  await sharp({
    create: { width: 519, height: 257, channels: 4, background: { r: 20, g: 105, b: 210, alpha: 0.5 } },
  })
    .png()
    .toFile(input)
  const { stdout } = await cli(input, out)
  assert.match(stdout, /"completed":1/)
  const manifest = await readFile(join(out, 'manifest.json'), 'utf8')
  const { source, files } = JSON.parse(manifest)
  assert.deepEqual(source, { width: 519, height: 257, alpha: true })
  assert.equal(files.length, 4)
  const html = await readFile(join(out, 'picture.html'), 'utf8')
  for (const file of files) {
    assert.ok(html.includes(file.name + ' ' + file.width + 'w'))
    assert.ok(['webp', 'png'].includes(file.format))
    assert.equal(file.name, 'lens-cover-' + file.width + '.' + file.format)
    assert.equal(file.height, file.width === 480 ? 238 : 257)
    const bytes = await readFile(join(out, file.name))
    assert.equal(bytes.length, file.bytes)
    const image = sharp(bytes)
    const meta = await image.metadata()
    assert.deepEqual([meta.width, meta.height, meta.format], [file.width, file.height, file.format])
    assert.ok(meta.hasAlpha)
    const pixel = await image.extract({ left: 4, top: 7, width: 1, height: 1 }).raw().toBuffer()
    assert.ok(Math.abs(pixel[3] - 128) <= 1)
  }
  const config = join(out, 'recipe.json')
  assert.deepEqual(JSON.parse(await readFile(config, 'utf8')), defaultRecipe)
  const repeat = join(root, 'second')
  await cli(input, repeat, '--recipe', config)
  assert.equal(await readFile(join(repeat, 'manifest.json'), 'utf8'), manifest)
  await assert.rejects(cli(input, out), /Destination exists/)
  assert.equal(await readFile(join(out, 'manifest.json'), 'utf8'), manifest)
})

test('Image CLI applies EXIF orientation and separates colliding file names in a folder', async (t) => {
  const root = await fixtures(t)
  const folder = join(root, 'photos')
  const out = join(root, 'site')
  const config = join(root, 'options.json')
  await mkdir(folder)
  await writeFile(config, JSON.stringify({ ...defaultRecipe, widths: [64, 320], quality: 74 }))
  await writeFile(join(folder, 'ignored.txt'), 'not a photo')
  const pixels = sharp({ create: { width: 224, height: 105, channels: 3, background: '#44ff84' } })
  await pixels.clone().withMetadata({ orientation: 6 }).jpeg().toFile(join(folder, 'Photo A.JPG'))
  await pixels.clone().webp().toFile(join(folder, 'Photo-A.webp'))
  await sharp({ create: { width: 77, height: 34, channels: 4, background: '#11ff44ff' } })
    .png()
    .toFile(join(folder, 'Plain.png'))
  await cli(folder, out, '--recipe', config)
  assert.deepEqual((await readdir(out)).sort(), ['photo-a', 'photo-a-2', 'plain'])
  const plain = JSON.parse(await readFile(join(out, 'plain', 'manifest.json'), 'utf8'))
  assert.equal(plain.source.alpha, false)
  assert.ok(plain.files.some((f: { name: string }) => f.name.endsWith('.jpg')))
  const kit = join(out, 'photo-a')
  const { files, source } = JSON.parse(await readFile(join(kit, 'manifest.json'), 'utf8'))
  assert.deepEqual(source, { width: 105, height: 224, alpha: false })
  assert.equal(files.length, 4)
  for (const file of files) {
    const meta = await sharp(join(kit, file.name)).metadata()
    assert.deepEqual([meta.width, meta.height, meta.format], [file.width, file.height, file.format])
    assert.equal(meta.height, meta.width === 64 ? 137 : 224)
    assert.ok(meta.format === 'webp' || meta.format === 'jpeg')
    assert.equal(meta.orientation, undefined)
  }
  await writeFile(config, JSON.stringify({ ...defaultRecipe, quality: 105 }))
  await assert.rejects(cli(folder, join(root, 'bad'), '--recipe', config), /quality/)
  await writeFile(join(folder, 'broken.jpg'), 'not an image')
  const partial = join(root, 'partial')
  await assert.rejects(cli(folder, partial), /broken.jpg/)
  assert.deepEqual((await readdir(partial)).sort(), ['photo-a', 'photo-a-2', 'plain'])
})
