import { checkDims, fail } from '../core'

// Inspect container type and refuse oversized images before bitmap allocation.
// We decode still raster formats only. No SVG, markup or executable inputs.
export async function inspect(blob: Blob, dimensions = checkDims) {
  const bytes = new Uint8Array(await blob.slice(0, 524288).arrayBuffer())
  const view = new DataView(bytes.buffer)
  const text = (n: number, len = 4) => String.fromCharCode(...bytes.subarray(n, n + len))
  if (bytes.length < 16) fail('corrupt')
  if (blob.type === 'video/webm') {
    if (view.getUint32(0) !== 0x1a45dfa3) fail('corrupt')
    return
  }
  if (blob.type.startsWith('video/')) {
    if (!['ftyp', 'moov', 'wide', 'free', 'mdat', 'skip'].includes(text(4))) fail('corrupt')
    return
  }
  if (
    blob.type === 'image/png' &&
    view.getUint32(0) === 0x89504e47 &&
    text(12) === 'IHDR' &&
    bytes.length >= 24
  ) {
    return dimensions(view.getUint32(16), view.getUint32(20))
  }
  if (blob.type === 'image/webp' && text(0) === 'RIFF' && text(8) === 'WEBP' && bytes.length >= 30) {
    const fmt = text(12)
    if (fmt === 'VP8X') {
      if (bytes[20] & 2) fail('type')
      const u24 = (i: number) => bytes[i] + 256 * bytes[i + 1] + 65536 * bytes[i + 2]
      return dimensions(1 + u24(24), 1 + u24(27))
    } else if (fmt === 'VP8L') {
      const dims = view.getUint32(21, true)
      return dimensions(1 + (dims & 16383), 1 + ((dims >> 14) & 16383))
    } else if (fmt === 'VP8 ') {
      return dimensions(view.getUint16(26, true) & 16383, view.getUint16(28, true) & 16383)
    } else fail('corrupt')
  }
  if (blob.type === 'image/jpeg' && view.getUint16(0) === 0xffd8) {
    let i = 2
    while (i + 9 < bytes.length && bytes[i] === 255) {
      while (i < bytes.length && bytes[i] === 255) i++
      if (i + 8 >= bytes.length) break
      const tag = bytes[i++]
      if (tag === 0xda || tag === 0xd9) break
      if (tag >= 0xc0 && tag <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(tag)) {
        return dimensions(view.getUint16(i + 5), view.getUint16(i + 3))
      }
      const off = view.getUint16(i)
      if (off < 2) break
      i += off
    }
  }
  fail('corrupt')
}
