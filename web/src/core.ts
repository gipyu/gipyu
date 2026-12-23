export const limits = {
  input: 32 * 1024 ** 2,
  output: 64 * 1024 ** 2,
  seconds: 30,
  pixels: 25_000_000,
  photo: 4096,
  upscale: 7680,
  upscalePixels: 40_000_000,
  upscaleBytes: 160 * 1024 ** 2,
  video: 1920,
  maxFrame: 3840,
  jobs: 1,
  idleMs: 90_000,
}
export type EngineInfo = {
  renderer: string
  api: 'WebGL 2' | 'WebGPU'
  software: boolean
  mask?: 'CPU' | 'GPU'
}
export const failCodes = [
  'type',
  'size',
  'dimensions',
  'duration',
  'scaleSize',
  'corrupt',
  'unavailable',
  'video',
  'audio',
  'model',
  'subject',
  'compute',
  'cancel',
  'timeout',
  'disconnected',
  'busy',
  'permission',
  'transfer',
  'encoder',
  'output',
  'unsupported',
  'network',
] as const
export type FailCode = (typeof failCodes)[number]
export class Problem extends Error {
  constructor(public code: FailCode) {
    super(code)
  }
}
export function fail(code: FailCode): never {
  throw new Problem(code)
}
export function checkDims(w: number, h: number, maxPixels: number = limits.pixels) {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    Math.min(w, h) < 1 ||
    Math.max(w, h) > 12000 ||
    w * h > maxPixels
  )
    fail('dimensions')
  return { width: w, height: h }
}
export function safeLabel(name: string, backup = 'Browser') {
  return (
    name
      .replace(/[^\p{L}\p{N}\s_./+()'-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 46) || backup
  )
}
export const matchSoftware = (v: string) =>
  /swiftshader|llvmpipe|software|lavapipe|softpipe|microsoft basic render/i.test(v)
export function glInfo(gl: WebGL2RenderingContext): EngineInfo {
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const full = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  const label =
    full.match(/Metal Renderer: ([^,)]+)/)?.[1] ||
    full
      .replace(/ANGLE \([^,]*, /, '')
      .replace(/( Direct3D|, | OpenGL | \(0x).*$/, '')
      .trim()
  return { renderer: safeLabel(label, 'WebGL renderer'), software: matchSoftware(full), api: 'WebGL 2' }
}
