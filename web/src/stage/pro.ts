import * as T from 'three'
import { Part, hole, path, round } from './parts'

// Same PCB and four-layer mounting points as the standard card. The two
// rotors share geometry and materials but turn in opposite directions.
export const spindle = 1.265

export function twinShroud(word: string, icon: string, detailed: boolean) {
  const frame = new Part('twin airframe', true)
  const segments = detailed ? 144 : 88
  const shell = (bore: number, inset: number) => {
    const s = round(4.98 - inset, 2.278 - inset, 0.204 - inset * 0.27)
    for (const x of [-spindle, spindle]) s.holes.push(hole(x, 0, bore))
    return s
  }
  frame.solid('black', shell(1.045, 0), 0.19, 0.092, 0.02, segments / 4)
  frame.solid('titanium', shell(1.043, 0), 0.276, 0.122, 0.044, segments / 4)
  frame.solid('socket', shell(1.046, 0.024), 0.427, 0.022, 0.016, segments / 4)
  frame.solid('plate', shell(1.062, 0.09), 0.454, 0.044, 0.015, segments / 4)

  for (const side of [-1, 1]) {
    const x = side * spindle
    // The stepped interior has a recessed light guide, a shadow gap
    // and a chamfer on the front of the turned metal intake.
    const bore = new T.CylinderGeometry(1.057, 0.992, 0.29, segments, 1, true)
    frame.add('paint', bore.rotateX(Math.PI / 2).translate(x, 0, 0.349))
    frame.wire('black', x, 0, 0.48, 1.048, 0.03, segments)
    frame.wire('titanium', x, 0, 0.506, 1.07, 0.022, segments)
    frame.wire('fin', x, 0, 0.478, 1.024, 0.011, segments)
    frame.wire('light', x, 0, 0.417, 1.012, 0.012, segments)
    frame.disc('black', x, 0, 0.496, 0.246, 0.024, 64)
    frame.mark(icon, x, 0, 0.514, 0.36, 'satin')

    // Floating side blades and recessed slots follow the radius of the intake.
    for (const top of [-1, 1]) {
      const cheek = path([
        [side * 1.764, top * 1.065],
        [side * 2.296, top * 1.065],
        [side * 2.416, top * 0.944],
        [side * 2.416, top * 0.384],
        [side * 2.302, top * 0.384],
        [side * 2.19, top * 0.62],
        [side * 1.993, top * 0.845],
        [side * 1.764, top * 0.995],
      ])
      frame.solid('titanium', cheek, 0.512, 0.026, 0.019, 2)
      frame.screw(2.27 * side, 0.93 * top, 0.558, 0.052)
      for (let k = 0; k < 4; k++) {
        const yr = 0.494 + k * 0.087
        const len = 0.089 + k * 0.027
        const cut = new T.ExtrudeGeometry(round(len, 0.032, 0.015), {
          depth: 0.002,
          bevelThickness: 0.006,
          bevelSize: 0.006,
          bevelSegments: 2,
          curveSegments: 3,
        })
          .rotateZ(-0.44 * side * top)
          .translate(side * (2.375 - len * 0.5), yr * top, 0.557)
        frame.add('plate', cut)
      }
    }
    frame.solid('socket', round(0.06, 0.588, 0.025, side * 2.406), 0.508, 0.019, 0.006, 3)
    frame.box('light', side * 2.406, 0, 0.534, 0.022, 0.499, 0.01)
  }

  // The machined waist holds both bearings. Its taper leaves a wide,
  // dark pocket for the actual GIPYU wordmark across the upper bridge.
  const bridge = new T.Shape()
  bridge.moveTo(-0.908, 1.083)
  bridge.lineTo(0.908, 1.083)
  bridge.bezierCurveTo(0.323, 0.85, 0.104, 0.42, 0.104, 0)
  bridge.bezierCurveTo(0.104, -0.42, 0.323, -0.85, 0.908, -1.083)
  bridge.lineTo(-0.908, -1.083)
  bridge.bezierCurveTo(-0.323, -0.85, -0.104, -0.42, -0.104, 0)
  bridge.bezierCurveTo(-0.104, 0.42, -0.323, 0.85, -0.908, 1.083)
  frame.solid('titanium', bridge, 0.511, 0.037, 0.028, 20)
  frame.solid(
    'socket',
    path([
      [-0.889, 1.084],
      [0.889, 1.084],
      [0.568, 0.748],
      [-0.568, 0.748],
    ]),
    0.561,
    0.022,
    0.015,
    2,
  )
  frame.mark(word, 0, 0.916, 0.601, 1.219, 'satin')
  frame.solid('black', round(0.105, 0.91, 0.052), 0.571, 0.01, 0.005)
  frame.solid('light', round(0.029, 0.785, 0.014), 0.584, 0.005)
  for (const y of [-0.568, 0.568]) frame.screw(0, y, 0.578, 0.036)
  for (let i = 0; i < 6; i++) {
    const w = 0.38 + i * 0.134
    frame.solid('plate', round(w, 0.036, 0.017, 0, -0.693 - i * 0.067), 0.575, 0.003, 0.006, 3)
  }
  return frame.finish()
}

// Anodized interior sits between the metal shield and the rear of the PCB.
export function liner(frame: Part) {
  frame.solid('paint', round(4.817, 2.069, 0.13), -0.41, 0.004, 0.003, 6)
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      frame.box('fin', 1.54 * side, 0.934 * end, -0.402, 1.29, 0.023, 0.003)
      frame.box('fin', 2.27 * side, 0.475 * end, -0.402, 0.023, 0.722, 0.003)
    }
    frame.box('plate', side * 2.186, 0, -0.402, 0.017, 1.51, 0.003)
  }
}

export function circuitry(pcb: Part) {
  // Surface-mount bypass capacitors, plated vias, memory bus and package contacts.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const u = i * 0.069 - 0.414
      for (const [x, y] of [
        [-0.24 + u, 0.464 * side],
        [-0.24 + 0.481 * side, u],
      ]) {
        pcb.box('silver', x, y, -0.296, 0.04, 0.018, 0.013)
        pcb.box('plate', x, y, -0.292, 0.022, 0.02, 0.011)
      }
      pcb.box('fin', -0.24 + u, 0.552 * side, -0.315, 0.012, 0.16, 0.015)
    }
    for (let i = 0; i < 8; i++) {
      const y = (i - 3.5) * 0.202
      for (const x of [1.388, 2.013]) {
        pcb.box('fin', x * side, y, -0.303, 0.078, 0.114, 0.034)
        pcb.box('black', x * side, y, -0.285, 0.062, 0.068, 0.008)
      }
    }
    for (const x of [-1.19, 0.71]) {
      pcb.disc('gold', x, 0.736 * side, -0.319, 0.083, 0.025, 24)
      pcb.screw(x, 0.736 * side, -0.303, 0.053)
    }
  }
}
