import test from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from '../web/src/gpu/header.ts'
import { exportDimensions } from '../web/src/exports/dimensions.ts'
import { compress } from '../web/src/exports/compress.ts'
import { defaultRecipe } from '../web/src/exports/responsive.ts'
import type { Options } from '../web/src/exports/types.ts'

// Header-only fixture. The size decision precedes image decode.
function pngHeader(width: number, height: number) {
  const data = new Uint8Array(33)
  data.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82])
  const view = new DataView(data.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return new Blob([data], { type: 'image/png' })
}
test('An 8K export fits local tools while Studio retains its own input cap', async () => {
  for (const [width, height] of [
    [7680, 4320],
    [4320, 7680],
    [8000, 5000],
  ]) {
    const image = pngHeader(width, height)
    await assert.rejects(inspect(image))
    assert.deepEqual(await inspect(image, exportDimensions), { width, height })
  }
  for (const [width, height] of [
    [8000, 5001],
    [12001, 3],
    [2, 0],
  ]) {
    await assert.rejects(inspect(pngHeader(width, height), exportDimensions))
  }
})

test('Compression meets the decimal byte target at the best tested quality', async () => {
  const source = { width: 300, height: 200 } as ImageBitmap
  const options: Options = {
    tool: 'compress',
    limitKB: 20,
    format: 'jpeg',
    recipe: defaultRecipe,
    focusX: 0.5,
    focusY: 0.5,
  }
  const output = await compress(
    'example',
    source,
    options,
    async (_w, _h, _format, quality) =>
      new Blob([new Uint8Array(quality * 250)], { type: 'image/jpeg' }),
  )
  assert.equal(output.file.size, 20000)
  assert.equal(output.width, 300)
  assert.equal(output.height, 200)
  const small = await compress(
    'example',
    source,
    options,
    async (w, h) => new Blob([new Uint8Array(w * h)], { type: 'image/jpeg' }),
  )
  assert.ok(small.file.size <= 20000)
  assert.ok(small.width! < 300)
  assert.ok(Math.abs(small.width! / small.height! - 1.5) < 0.02)
  await assert.rejects(
    compress(
      'example',
      source,
      options,
      async () => new Blob([new Uint8Array(20001)], { type: 'image/jpeg' }),
    ),
    /fit/,
  )
})
