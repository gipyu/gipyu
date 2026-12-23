// Browsers may silently decode just the first frame of an animated PNG.
// Walk chunk headers rather than scanning for marker text inside compressed pixels.
export async function checkPng(file: Blob) {
  const chunks = new DataView(await file.arrayBuffer())
  const unreadable = 'Cannot read this PNG. Export a fresh copy and try again.'
  if (
    chunks.byteLength < 33 ||
    chunks.getUint32(0) !== 0x89504e47 ||
    chunks.getUint32(4) !== 0x0d0a1a0a ||
    chunks.getUint32(12) !== 0x49484452
  )
    throw Error(unreadable)
  let image = false
  for (let i = 8; i + 12 <= chunks.byteLength;) {
    const length = chunks.getUint32(i)
    const tag = chunks.getUint32(i + 4)
    if (tag === 0x6163544c) throw Error('Choose a still PNG. Animated images are not supported.') // acTL
    if (tag === 0x49444154) image = true // IDAT
    if (tag === 0x49454e44 && length === 0 && image) return // IEND
    i += length + 12
  }
  throw Error(unreadable)
}
