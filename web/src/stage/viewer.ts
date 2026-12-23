import { MathUtils, Matrix4, Vector3, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { manufacture } from './card'
import { glInfo } from '../core'

export type Selection = {
  paused: boolean
  open: boolean
  reduced: boolean
  layer: number
  task?: boolean
  labView?: 'inline' | 'expanded'
  pro?: { yaw: number; pitch: number }
}
export type StageHandle = {
  state: (options: Selection) => void
  dispose: () => void
}
const approach = (value: number, target: number, speed: number, dt: number) =>
  Math.abs(value - target) < 0.0001 ? target : MathUtils.damp(value, target, speed, dt)

async function asset(name: string, signal: AbortSignal) {
  const res = await fetch('/identity/' + name + '.svg', { signal })
  if (!res.ok) throw Error('SVG unavailable')
  return res.text()
}

export async function mount(
  canvas: HTMLCanvasElement,
  initial: Selection,
  signal: AbortSignal,
  failed: () => void,
): Promise<StageHandle> {
  const [word, icon] = await Promise.all([asset('wordmark', signal), asset('icon', signal)])
  signal.throwIfAborted()
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
    premultipliedAlpha: true,
  })
  if (!gl || glInfo(gl).software) throw Error('No accelerated graphics')
  const small = canvas.clientWidth < 550
  const compact = initial.task !== undefined || small || navigator.hardwareConcurrency < 5
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const camera = new PerspectiveCamera(23.5, 1, 0.25, 60)
  const scene = new Scene()
  const rotation = new Matrix4(),
    point = new Vector3()
  const edge = 1 / Math.tan(MathUtils.degToRad(camera.fov / 2))
  // Perspective fit includes all four layers and the protruding mounting bracket.
  function framing(open: number) {
    const m = rotation.makeRotationFromEuler(model.group.rotation)
    let result = 0
    for (const x of [-2.63, 2.56])
      for (const y of [-1.35, 1.26])
        for (const z of [-0.56 - 1.86 * open, 0.62 + 1.2 * open]) {
          point.set(x, y, z).applyMatrix4(m).add(model.group.position)
          const r = Math.max(Math.abs(point.x) / camera.aspect, Math.abs(point.y))
          result = Math.max(result, point.z + edge * r * 1.026)
        }
    return result
  }
  const weights = new Float32Array([1, 1, 1, 1])
  let inspect = 0,
    back = 0,
    sink = 0
  const lab = initial.labView !== undefined
  const limited =
    navigator.hardwareConcurrency < 5 ||
    ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4
  const maxSide = lab
    ? Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE))
    : 0
  const pro = !!initial.pro
  // The wide homepage turntable has no simultaneous inference workload.
  const movingPixels = pro && initial.task === undefined && !limited ? 840_000 : 320_000
  const model = manufacture(word, icon, !compact || (lab && !limited), pro)
  scene.add(model.group)
  let settings = initial,
    visible = true,
    dead = false
  let scale = lab ? (limited ? 1.5 : 2) : initial.task !== undefined ? 1.25 : compact ? 1.6 : 2
  let w = 0,
    h = 0,
    distance = 0
  let last = 0,
    frame = 0,
    tm = 0,
    theta = 0.2,
    spread = initial.open ? 1 : 0
  let motor = 0
  let yaw = 0,
    pitch = 0,
    drift = 0,
    dy = 0,
    dx = 0,
    hover = 0
  let samples = 0,
    total = 0,
    slow = 0
  // Reserve the high-density pass for the final, stationary frame. The same
  // drawing buffer shrinks again when inference, motion or closing starts.
  let settling = 0
  function fitLab(moving: boolean) {
    const expanded = settings.labView === 'expanded'
    const dpr = window.devicePixelRatio || 1
    const full = expanded && !moving && !limited && w >= 1100 && w * dpr >= 2300 && maxSide >= 3840
    const edge = expanded ? (moving ? (limited ? 1280 : 1600) : 1920) : 1600
    const density = Math.min(
      moving ? Math.min(scale, Math.max(1.25, dpr)) : Math.max(2, Math.min(4, dpr * 1.5)),
      Math.min(maxSide, edge) / w,
      Math.min(maxSide, expanded ? 1080 : 1200) / h,
      expanded ? Infinity : Math.sqrt((moving ? movingPixels : 1_100_000) / (w * h)),
    )
    // The large desktop stage is always 16:9. Portrait has its own taller framing.
    const width = full ? 3840 : Math.max(1, Math.round(w * density))
    const height = full ? 2160 : Math.max(1, Math.round(h * density))
    if (canvas.width !== width || canvas.height !== height)
      renderer.setDrawingBufferSize(width, height, 1)
  }
  function measure() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (w < 1 || h < 1) return
    if (!lab) {
      renderer.setPixelRatio(
        Math.min(scale, Math.max(compact ? 1 : 1.55, window.devicePixelRatio || 1), 2080 / w),
      )
      renderer.setSize(w, h, false)
    } else if (settings.labView === 'expanded') {
      clearTimeout(settling)
      settling = window.setTimeout(() => {
        settling = 0
        schedule()
      }, 160)
    }
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    distance =
      (Math.max(pro ? 3.66 : 4.08, (pro ? 5.61 : 5.88) / camera.aspect) * 0.5) /
      Math.tan(MathUtils.degToRad(camera.fov / 2))
    schedule()
  }
  function schedule() {
    if (frame || document.hidden || !visible || dead) return
    frame = requestAnimationFrame(paint)
  }
  function paint(stamp: number) {
    frame = 0
    if (document.hidden || !visible || dead || w < 1 || h < 1) return
    const elapsed = last ? stamp - last : 16.7
    const dt = Math.min(0.045, elapsed * 0.001)
    last = stamp
    const linked = settings.task !== undefined
    const enabled = !settings.paused && !settings.reduced
    motor = enabled ? approach(motor, settings.task ? 1 : 0, settings.task ? 7 : 6, dt) : 0
    const live = enabled && (!linked || motor > 0)
    const goal = settings.open ? 1 : 0
    const angle = settings.pro?.yaw ?? 0
    const tilt = settings.pro?.pitch ?? 0
    const damping = pro ? 15 : 9
    if (live) {
      tm += dt
      theta = (theta + dt * (linked ? 5.4 * motor : 1.72)) % (2 * Math.PI)
      if (samples < 95 && elapsed < 130) {
        if (samples++ > 14) {
          total += elapsed
          if (elapsed > 28) slow++
        }
        if (samples === 95 && (total / 80 > 23 || slow > 21) && scale > 1.02) {
          scale = lab ? Math.max(1, scale * 0.74) : scale * 0.74
          if (!lab) measure()
          samples = 0
          total = 0
          slow = 0
        }
      }
    }
    spread = settings.reduced ? goal : approach(spread, goal, 5.15, dt)
    yaw = settings.reduced ? angle : approach(yaw, angle, damping, dt)
    pitch = settings.reduced ? tilt : approach(pitch, tilt, damping, dt)
    drift = approach(drift, live ? dx : 0, 4.8, dt)
    hover = approach(hover, live ? dy : 0, 4.8, dt)
    const focus = settings.open ? settings.layer : -1
    const glide = (v: number, goal: number, speed: number) =>
      settings.reduced ? goal : approach(v, goal, speed, dt)
    inspect = glide(inspect, focus >= 0 ? 1 : 0, 6)
    back = glide(back, focus === 0 ? 1 : 0, 5.8)
    sink = glide(sink, focus === 2 ? 1 : 0, 6.8)
    let moving = false
    for (let i = 0; i < 4; i++) {
      const to = focus < 0 || focus === i ? 1 : 0
      weights[i] = glide(weights[i], to, 10.5)
      if (weights[i] !== to) moving = true
    }
    const a = Math.sin(tm * 0.59),
      b = Math.sin(tm * 0.43)
    const e = spread * spread * (3 - 2 * spread) * (1 - inspect)
    model.group.rotation.set(
      (pro ? -0.262 : -0.257) +
        pitch -
        0.136 * e +
        hover * 0.09 +
        0.024 * b +
        inspect * 0.102 -
        sink * 0.43,
      (pro ? -0.455 : -0.435) +
        yaw -
        0.65 * e +
        drift * 0.112 +
        0.046 * a +
        back * Math.PI +
        inspect * 0.15 -
        sink * 0.25,
      (pro ? 0.088 : 0.167) - 0.319 * e + 0.012 * b - inspect * 0.076,
      'ZXY',
    )
    model.group.position.set(-0.105 + 0.024 * e, -0.056 + 0.031 * a - 0.02 * e, 0)
    model.tick(e, theta, tm, weights)
    camera.position.z = Math.max(framing(e), distance * (1 + e * 0.19))
    const animating =
      live ||
      moving ||
      inspect !== (focus >= 0 ? 1 : 0) ||
      back !== (focus === 0 ? 1 : 0) ||
      sink !== (focus === 2 ? 1 : 0) ||
      spread !== goal ||
      yaw !== angle ||
      pitch !== tilt ||
      drift !== 0 ||
      hover !== 0
    if (lab) fitLab(animating || !!settling)
    renderer.render(scene, camera)
    if (animating) schedule()
    else last = 0
  }
  const event = { signal }
  const resize = new ResizeObserver(measure)
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    last = 0
    schedule()
  })
  document.addEventListener(
    'visibilitychange',
    () => {
      last = 0
      schedule()
    },
    event,
  )
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      if (!dead) failed()
    },
    event,
  )
  if (lab) window.addEventListener('resize', measure, event)
  resize.observe(canvas)
  visibility.observe(canvas)
  measure()
  return {
    state(next: Selection) {
      settings = next
      schedule()
    },
    dispose() {
      if (dead) return
      dead = true
      resize.disconnect()
      visibility.disconnect()
      clearTimeout(settling)
      cancelAnimationFrame(frame)
      model.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
