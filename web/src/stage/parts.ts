import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import vertexShader from './metal.vert?raw'
import fragmentShader from './metal.frag?raw'

export const tau = Math.PI * 2
const finish = {
  black: [0x040609, 0.3, 0.014, 0.009, 0],
  paint: [0x15171b, 0.64, 0.058, 0.035, 0],
  plate: [0x15181e, 0.79, 0.154, 0.032, 0],
  fin: [0x141619, 0.9, 0.245, 0.023, 0],
  edge: [0x606468, 0.93, 0.63, 0.047, 0],
  titanium: [0x575e63, 0.82, 0.48, 0.043, 7],
  copper: [0xa65b36, 0.85, 0.48, 0.034, 8],
  steel: [0x565b61, 0.8, 0.44, 0.069, 0],
  silver: [0x93969b, 0.75, 0.69, 0.047, 0],
  satin: [0xa2a9ae, 0.89, 0.79, 0.051, 1],
  chip: [0x05f5ee, 0.8, 0.12, 0, 2],
  blade: [0x111315, 0.88, 0.31, 0.015, 3],
  hub: [0x292c30, 0.84, 0.37, 0.018, 4],
  light: [0x10fbf9, 0.87, 0.4, 0, 5],
  gold: [0x503410, 0.73, 0.5, 0.042, 6],
  pcb: [0x071716, 0.55, 0.022, 0.019, 0],
  die: [0x0f6976, 0.94, 0.45, 0.032, 0],
  socket: [0x0a0b0d, 0.54, 0.025, 0.008, 0],
} as const
export type Metal = keyof typeof finish

function material(name: Metal, pro: boolean) {
  const [c, gloss, brightness, brush, mode] = finish[name]
  return new T.ShaderMaterial({
    name,
    vertexShader,
    fragmentShader,
    defines: pro ? { TWIN: 1 } : {},
    side: T.DoubleSide,
    uniforms: {
      paint: { value: new T.Vector3((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255) },
      gloss: { value: gloss },
      brightness: { value: brightness },
      brush: { value: brush },
      mode: { value: mode },
      focus: { value: 1 },
      live: { value: 1 },
    },
  })
}

export const round = (w: number, h: number, r: number, x = 0, y = 0) => {
  const a = x - w / 2,
    b = y - h / 2,
    c = x + w / 2,
    d = y + h / 2
  const s = new T.Shape()
  s.moveTo(a + r, b)
  s.lineTo(c - r, b)
  s.quadraticCurveTo(c, b, c, b + r)
  s.lineTo(c, d - r)
  s.quadraticCurveTo(c, d, c - r, d)
  s.lineTo(a + r, d)
  s.quadraticCurveTo(a, d, a, d - r)
  s.lineTo(a, b + r)
  s.quadraticCurveTo(a, b, a + r, b)
  s.closePath()
  return s
}
export function path(points: number[][]) {
  const s = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  s.closePath()
  return s
}
export function hole(x: number, y: number, r: number) {
  const p = new T.Path()
  p.absarc(x, y, r, 0, tau, true)
  return p
}
// Batch rigid geometry by finish and hinge. No reallocation during animation.
export class Part {
  root = new T.Group()
  private bins = new Map<Metal, T.BufferGeometry[]>()
  materials: T.ShaderMaterial[] = []
  constructor(
    name: string,
    private pro = false,
  ) {
    this.root.name = name
  }
  add(surface: Metal, geo: T.BufferGeometry) {
    if (!this.bins.has(surface)) this.bins.set(surface, [])
    const facets = geo.index ? geo.toNonIndexed() : geo
    facets.deleteAttribute('uv')
    this.bins.get(surface)!.push(facets)
    if (geo !== facets) geo.dispose()
  }
  box(name: Metal, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(name, new T.BoxGeometry(w, h, d).translate(x, y, z))
  }
  solid(name: Metal, s: T.Shape, z: number, depth: number, bev = 0, res = 8) {
    this.add(
      name,
      new T.ExtrudeGeometry(s, {
        depth,
        curveSegments: res,
        bevelEnabled: bev > 0,
        bevelSize: bev,
        bevelThickness: bev,
        bevelSegments: 2,
        steps: 1,
      }).translate(0, 0, z),
    )
  }
  disc(name: Metal, x: number, y: number, z: number, r: number, h: number, n = 48) {
    this.add(name, new T.CylinderGeometry(r, r, h, n).rotateX(Math.PI * 0.5).translate(x, y, z))
  }
  wire(name: Metal, x: number, y: number, z: number, r: number, size: number, segments = 100) {
    this.add(name, new T.TorusGeometry(r, size, 7, segments).translate(x, y, z))
  }
  tube(name: Metal, coords: number[][], r: number, segments = 36) {
    const curve = new T.CatmullRomCurve3(coords.map(([x, y, z]) => new T.Vector3(x, y, z)))
    this.add(name, new T.TubeGeometry(curve, segments, r, 7, false))
  }
  screw(x: number, y: number, z: number, r = 0.032) {
    this.disc('socket', x, y, z, r * 1.3, r * 0.39, 16)
    this.disc('steel', x, y, z + r * 0.26, r, r * 0.28, 16)
    this.disc('black', x, y, z + r * 0.427, r * 0.61, r * 0.045, 6)
  }
  mark(svg: string, x: number, y: number, z: number, width: number, inlay: Metal, reverse = false) {
    const data = new SVGLoader().parse(svg)
    const dim = svg.match(/viewBox="0 0 (\d+) (\d+)"/) ?? []
    const w = Number(dim[1]),
      h = Number(dim[2])
    const scale = width / w
    for (const item of data.paths) {
      const cyan = item.color.g > item.color.r * 1.4
      for (const shape of SVGLoader.createShapes(item)) {
        const stamp = new T.ExtrudeGeometry(shape, {
          depth: w * 0.006,
          bevelEnabled: true,
          bevelThickness: w * 0.002,
          bevelSize: w * 0.0013,
          bevelSegments: 2,
          curveSegments: 6,
        })
        stamp.translate(-w / 2, -h / 2, 0).scale(scale, -scale, scale)
        // Reflection across Y flips winding, but face and brush normals must agree.
        const pos = stamp.getAttribute('position'),
          normal = stamp.getAttribute('normal')
        for (const attr of [pos, normal]) {
          for (let i = 0; i < attr.count; i += 3) {
            const ax = attr.getX(i),
              ay = attr.getY(i),
              az = attr.getZ(i)
            attr.setXYZ(i, attr.getX(i + 1), attr.getY(i + 1), attr.getZ(i + 1))
            attr.setXYZ(i + 1, ax, ay, az)
          }
        }
        if (reverse) stamp.rotateY(Math.PI)
        this.add(cyan ? 'chip' : inlay, stamp.translate(x, y, z))
      }
    }
  }
  finish() {
    for (const [name, batch] of this.bins) {
      const mat = material(name, this.pro),
        geo = mergeGeometries(batch, false)
      this.materials.push(mat)
      this.root.add(new T.Mesh(geo, mat))
      batch.forEach((g) => g.dispose())
    }
    this.bins.clear()
    return this
  }
  dispose() {
    // Mirrored rotors share the same vertex buffers.
    const unique = new Set<T.BufferGeometry>()
    this.root.traverse((mesh) => {
      if (mesh instanceof T.Mesh) unique.add(mesh.geometry)
    })
    unique.forEach((geometry) => geometry.dispose())
    this.materials.forEach((m) => m.dispose())
  }
}
