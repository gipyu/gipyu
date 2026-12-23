import * as T from 'three'
import { Part, round, hole, path, tau } from './parts'
import { circuitry, liner, spindle as X, twinShroud } from './pro'

// Five rigid assemblies share a centerline. XY is the front elevation, +Z faces the viewer.
const faces = [1, -1]

function fan(detailed: boolean, pro: boolean) {
  const rotor = new Part('impeller', pro)
  const radial = detailed ? 22 : 13,
    slices = detailed ? 12 : 7
  const count = pro ? 10 : 11
  for (let blade = 0; blade < count; blade++) {
    const edge: number[][] = []
    const pos: number[] = [],
      idx: number[] = []
    for (let i = 0; i <= radial; i++) {
      const t = i / radial
      for (let j = 0; j <= slices; j++) {
        const u = j / slices
        const theta =
          (tau * blade) / count +
          (pro
            ? 0.76 * t * t - 0.21 * t + (0.789 - 0.196 * t) * (u - 0.5)
            : 0.56 * t * t - 0.17 * t + (0.674 - 0.164 * t) * (u - 0.5))
        const r = 0.257 + t * (0.715 - 0.024 * (u - 0.5) ** 2) - 0.043 * t * t * u ** 6
        const pitch = (u - 0.5) * (0.18 - 0.084 * t)
        const camber = Math.sin(u * Math.PI) * 0.053
        const lip = pro ? 0.031 * t ** 8 - 0.028 * u ** 10 + 0.018 * Math.sin(Math.PI * t) : 0
        const z = 0.345 + pitch + camber - 0.033 * t + lip
        const x = Math.cos(theta) * r,
          y = Math.sin(theta) * r
        pos.push(x, y, z)
        if (pro && j === slices) edge.push([x, y, z])
        if (i > 0 && j > 0) {
          const k = i * (slices + 1) + j
          idx.push(k - slices - 2, k - 1, k, k - slices - 2, k, k - slices - 1)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    rotor.add('blade', g)
    if (pro) rotor.tube('fin', edge, 0.007, radial)
  }
  rotor.disc('black', 0, 0, 0.366, 0.3, 0.18, 64)
  rotor.disc('plate', 0, 0, 0.465, 0.284, 0.036, 64)
  rotor.wire('edge', 0, 0, 0.49, 0.277, 0.009, 70)
  rotor.disc('hub', 0, 0, 0.492, 0.268, 0.014, 64)
  rotor.root.position.x = X
  return rotor.finish()
}

function body(word: string, icon: string, detailed: boolean) {
  const outer = new Part('airframe')
  const inRing = (w: number, h: number, r: number, bore: number) => {
    const s = round(w, h, r)
    s.holes.push(hole(X, 0, bore))
    return s
  }
  // Recessed gasket, polished bevel, then the ceramic front face.
  outer.solid('black', inRing(5.025, 2.29, 0.19, 1.063), 0.188, 0.091, 0.019, 28)
  outer.solid('steel', inRing(5.026, 2.3, 0.19, 1.057), 0.269, 0.135, 0.045, 36)
  outer.solid('edge', inRing(4.975, 2.245, 0.18, 1.063), 0.405, 0.041, 0.016, 40)
  outer.solid('paint', inRing(4.9, 2.17, 0.14, 1.071), 0.444, 0.032, 0.022, 48)
  for (const [r, z, thick, paint] of [
    [1.067, 0.472, 0.018, 'edge'],
    [1.033, 0.437, 0.031, 'black'],
    [1.006, 0.405, 0.008, 'fin'],
    [1.004, 0.28, 0.011, 'light'],
  ] as const)
    outer.wire(paint, X, 0, z, r, thick, detailed ? 128 : 72)
  const rim = new T.CylinderGeometry(1.061, 0.992, 0.24, 96, 1, true)
  outer.add('plate', rim.rotateX(Math.PI / 2).translate(X, 0, 0.327))
  // S-shaped vanes around the inlaid wordmark draw the cooling air toward the fan.
  for (const s of faces) {
    const count = detailed ? 19 : 15
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const r = s === 1 ? t : 1 - t
      const p0 = -2.404
      const edge = 0.335 + 0.687 * t
      const cap = 0.58 + 0.449 * t
      const xEnd = X - Math.sqrt(Math.max(0.11, 1.14 * 1.14 - cap * cap)) - 0.036
      const coords: number[][] = []
      const bevel: number[][] = []
      for (let v = 0; v <= 24; v++) {
        const a = v / 24
        const q = 1 - a
        const x = p0 + (xEnd - p0) * a
        const y =
          (edge +
            0.22 * (1 - t) * q ** 6 +
            0.26 * (1 - t) * a ** 5 +
            Math.sin(a * 5 + t * 0.9) * 0.041 * t +
            Math.sin(2.5 * a) * 0.02) *
          s
        const z = 0.503 + 0.049 * Math.sin((a + r * 0.4) * Math.PI) + t * 0.026
        coords.push([x, y, z])
        bevel.push([x, y + s * 0.008, z + 0.01])
      }
      outer.tube('plate', coords, 0.0145, 24)
      if (detailed || i % 2 === 0) outer.tube(i === 2 ? 'fin' : 'steel', bevel, 0.0045, 24)
    }
    // A weighted outer rail with a fine cyan running light inset.
    const rail = path([
      [-2.4, s * 1.105],
      [-2.4, s * 1.014],
      [-0.046, s * 1.014],
      [0.18, s * 0.84],
      [0.43, s * 0.84],
      [0.158, s * 1.105],
    ])
    outer.solid('steel', rail, 0.466, 0.067, 0.018, 2)
    outer.box('black', -1.28, s * 1.058, 0.553, 1.97, 0.032, 0.028)
    outer.box(s === 1 ? 'edge' : 'light', -1.28, s * 1.058, 0.57, s === 1 ? 1.948 : 1.87, 0.013, 0.01)
    outer.screw(-2.368, s * 0.862, 0.589)
    outer.screw(2.32, s * 0.967, 0.503, 0.042)
    outer.screw(0.236, s * 0.744, 0.512, 0.029)
  }
  for (const x of [-2.404, 0.096]) outer.screw(x, 0, 0.506, 0.029)
  outer.mark(word, -1.172, 0, 0.51, 1.945, 'satin')
  // Hub face is indexed to the static axle while the impeller rotates behind it.
  outer.disc('black', X, 0, 0.504, 0.224, 0.008)
  outer.mark(icon, X, 0, 0.511, 0.322, 'satin')
  return outer.finish()
}

function radiator(detailed: boolean, pro: boolean) {
  const sink = new Part('radiator', pro)
  sink.solid('socket', round(4.72, 2.008, 0.14), -0.169, 0.134, 0.017, 4)
  sink.solid('steel', round(1.246, 1.16, 0.08, -0.243), -0.232, 0.096, 0.03, 4)
  const total = detailed ? 108 : 76
  for (let i = 0; i < total; i++) {
    const x = (i / (total - 1) - 0.5) * 4.88
    const factor = 1 - Math.pow(Math.abs(x) / 2.58, 16) * 0.1
    const length = 2.182 * factor
    const y = Math.abs((pro ? Math.abs(x) : x) - X) < 1.02
    sink.box('fin', x, 0, 0.028, 0.013, length, 0.272)
    sink.box(y ? 'paint' : 'steel', x, 0, 0.167, 0.008, length, 0.006)
  }
  for (const s of faces) {
    sink.box('plate', -0.14, 1.09 * s, -0.085, 4.52, 0.048, 0.078)
    sink.box('black', 0.35, 1.121 * s, -0.085, 2.95, 0.029, 0.037)
    if (s === 1) sink.box('chip', 0.31, 1.137, -0.092, 1.9, 0.008, 0.009)
    for (let i = 0; i < 3; i++) {
      const bend = 0.21 * i
      sink.tube(
        pro ? 'copper' : 'steel',
        [
          [-2.32, s * (0.62 - bend), -0.175],
          [-1.98, s * (0.85 - bend), -0.24],
          [-0.61, s * (0.48 - bend), -0.21],
          [0.25, s * (0.4 - bend), -0.22],
          [1.83, s * (0.935 - bend), -0.17],
          [2.3, s * (0.81 - bend), -0.159],
        ],
        0.057,
        46,
      )
    }
  }
  if (pro) {
    // Return bends just behind the fin stack expose the copper heat pipes.
    for (const side of faces) {
      for (const end of faces) {
        sink.tube(
          'copper',
          [
            [1.83 * side, 0.94 * end, -0.183],
            [2.02 * side, 1.09 * end, -0.182],
            [2.26 * side, 1.09 * end, -0.185],
            [2.33 * side, 0.78 * end, -0.132],
          ],
          0.049,
          22,
        )
      }
    }
  }
  // Exposed side vent, plus copper bridges behind the ribs.
  sink.box('black', 2.435, 0, -0.087, 0.061, 1.899, 0.47)
  for (let j = 0; j < 39; j++) {
    const y = (j - 19) * 0.048
    sink.box('plate', 2.45, y, -0.071, 0.087, 0.017, 0.458)
    sink.box('steel', 2.495, y, -0.071, 0.008, 0.003, 0.453)
  }
  return sink.finish()
}
function board(icon: string, pro: boolean) {
  const pcb = new Part('board', pro)
  pcb.solid('pcb', round(4.886, 2.093, 0.092), -0.39, 0.056, 0.009, 4)
  // Edge connector with a keyed slot and mirrored contact pads.
  pcb.box('socket', -0.694, -1.125, -0.36, 2.61, 0.24, 0.052)
  for (let i = 0; i < 69; i++) {
    if (i === 13 || i === 14) continue
    const x = -1.96 + i * 0.0372
    const len = i === 12 || i === 65 ? 0.108 : 0.156
    pcb.box('gold', x, -1.228 + len / 2, -0.36, 0.028, len, 0.059)
  }
  pcb.box('plate', 0.859, -1.11, -0.36, 0.38, 0.136, 0.042)
  pcb.solid('black', round(1.072, 1.024, 0.031, -0.24), -0.336, 0.033, 0.01, 3)
  pcb.solid('steel', round(0.792, 0.765, 0.055, -0.24), -0.3, 0.047, 0.014, 4)
  pcb.solid('die', round(0.649, 0.623, 0.01, -0.24), -0.247, 0.015, 0.006, 2)
  pcb.mark(icon, -0.24, 0, -0.224, 0.339, 'satin')
  for (let j = 0; j < 14; j++) {
    const t = j * 0.032
    const y = -0.23 + t
    for (const s of faces) {
      const start = -0.22 + 0.32 * s
      const bend = start + (0.57 + Math.abs(0.22 - t)) * s
      pcb.tube(
        'fin',
        [
          [start, y, -0.328],
          [bend, y, -0.328],
          [bend + s * 0.21, y + (y > 0 ? 0.24 : -0.24), -0.328],
          [s * 1.43, y * 1.6 + (y > 0 ? 0.24 : -0.24), -0.328],
        ],
        0.005,
        9,
      )
    }
  }
  for (const s of faces) {
    for (let i = 0; i < 4; i++) {
      const dx = (i - 1.5) * 0.335
      for (const [x, y] of [
        [-0.24 + dx, s * 0.69],
        [-0.24 + s * 0.95, dx],
      ]) {
        pcb.box('black', x, y, -0.316, 0.279, 0.236, 0.062)
        pcb.box('plate', x - 0.06, y + 0.077, -0.28, 0.103, 0.016, 0.01)
      }
    }
    for (let i = 0; i < 9; i++) {
      const y = (i - 4) * 0.202
      pcb.box('plate', s * 1.55, y, -0.316, 0.204, 0.163, 0.162)
      pcb.box('steel', s * 1.55, y, -0.228, 0.148, 0.112, 0.009)
      pcb.disc('plate', s * 1.842, y, -0.285, 0.072, 0.098, 14)
      pcb.disc('edge', s * 1.842, y, -0.227, 0.064, 0.018, 14)
      pcb.box('gold', s * 2.18, y, -0.31, 0.155, 0.062, 0.034)
    }
    for (let i = 0; i < 24; i++) {
      pcb.box('fin', -0.218 + (i - 12) * 0.126, 0.95 * s, -0.318, 0.071, 0.058, 0.026)
    }
  }
  pcb.box('socket', 0.775, 1.018, -0.229, 0.656, 0.137, 0.197)
  for (let i = 0; i < 8; i++) pcb.box('black', 0.53 + 0.07 * i, 1.09, -0.22, 0.045, 0.034, 0.091)
  if (pro) circuitry(pcb)
  return pcb.finish()
}

function chassis(icon: string, pro: boolean) {
  const frame = new Part('backplate', pro)
  frame.solid('steel', round(4.97, 2.19, 0.156), -0.491, 0.057, 0.029, 5)
  frame.solid('paint', round(4.9, 2.106, 0.147), -0.531, 0.049, 0.013, 5)
  for (const s of faces) {
    for (let i = 0; i < 23; i++) {
      const x = (0.914 + i * 0.058) * s
      frame.add(
        'black',
        new T.BoxGeometry(0.029, 1.455, 0.018).rotateZ(0.273 * s).translate(x, 0, -0.55),
      )
    }
    for (const x of [-2.32, -0.68, 0.68, 2.32]) {
      frame.disc('edge', x, s * 0.94, -0.545, 0.034, 0.019, 18)
      frame.disc('black', x, s * 0.94, -0.556, 0.023, 0.007, 6)
    }
  }
  frame.mark(icon, 0, 0, -0.555, 1.06, 'satin', true)
  // Rear I/O bracket and ports.
  frame.box('plate', -2.536, 0, -0.039, 0.045, 2.43, 0.939)
  frame.box('steel', -2.558, 0, -0.039, 0.012, 2.377, 0.917)
  frame.box('steel', -2.451, -1.278, -0.024, 0.24, 0.133, 0.871)
  frame.box('steel', -2.424, 1.217, -0.016, 0.27, 0.06, 0.93)
  for (let i = 0; i < 4; i++) {
    frame.box('socket', -2.573, 0.746 - i * 0.51, -0.233, 0.064, 0.37, 0.144)
    frame.box('fin', -2.61, 0.746 - i * 0.51, -0.233, 0.024, 0.268, 0.026)
  }
  for (let i = 0; i < 19; i++) frame.box('black', -2.568, 0.956 - i * 0.107, 0.166, 0.022, 0.047, 0.33)
  for (const s of faces) frame.box('steel', 2.374, s * 0.91, -0.123, 0.104, 0.13, 0.568)
  if (pro) liner(frame)
  return frame.finish()
}

export function manufacture(word: string, icon: string, detail: boolean, pro = false) {
  const group = new T.Group()
  const rotor = fan(detail, pro)
  const shroud = pro ? twinShroud(word, icon, detail) : body(word, icon, detail)
  const hub = rotor.root
  const twin = pro ? hub.clone() : undefined
  if (twin) {
    twin.position.x = -X
    twin.scale.x = -1
    rotor.root = new T.Group()
    rotor.root.add(hub, twin)
  }
  const layer: [Part, number, number][] = [
    [chassis(icon, pro), -1.86, 0],
    [board(icon, pro), -0.95, 1],
    [radiator(detail, pro), 0.12, 2],
    [shroud, 1.197, 3],
    [rotor, 1.197, 3],
  ]
  for (const [part] of layer) group.add(part.root)
  const tick = (spread: number, theta: number, clock: number, weights: Float32Array) => {
    hub.rotation.z = -theta
    if (twin) twin.rotation.z = theta + 0.21
    for (const [part, z, id] of layer) {
      const grow = weights[id]
      const factor = grow * grow * (3 - 2 * grow)
      part.root.visible = factor > 0.002
      part.root.scale.setScalar(Math.max(0.002, factor))
      part.root.position.x = part === rotor && !pro ? X * factor : 0
      part.root.position.z = spread * z
      for (const mat of part.materials) {
        mat.uniforms.focus.value = 0.24 + 0.76 * factor
        mat.uniforms.live.value = 0.58 + 0.42 * Math.sin(clock * 1.5)
      }
    }
  }
  return {
    group,
    tick,
    dispose() {
      for (const [part] of layer) part.dispose()
    },
  }
}
