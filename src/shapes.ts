import type { Piece, ShapeId } from './types'

export interface ShapeDef {
  id: ShapeId
  name: string
  vertexCount: number
  /** Canonical polygon in a 100-wide texture space: v0=(0,0), v1 along +x, last vertex along +y. */
  canonical: [number, number][]
  /** Physical grid units per canonical unit. Square edge = 1 unit. */
  scale: number
  /** Consecutive edge lengths in grid units. */
  edges: number[]
  /** Pairwise vertex distances in grid units. */
  distances: number[][]
  /** Area in grid squares. */
  area: number
  convex: boolean
}

export const magnetShapes: ShapeId[] = ['square', 'tri', 'rtri', 'rect', 'e', 'car']
export const shapeNames: Record<ShapeId, string> = {
  square: '方片',
  tri: '三角片',
  rtri: '直角三角形',
  rect: '小长方形',
  e: 'E形城墙',
  car: '小车底盘',
}
const sqrt3 = Math.sqrt(3)
const E_TOOTH = 100 / 7
const E_SPINE = 19
const E_GAP = E_TOOTH
const eCanonical: [number, number][] = [
  [0, 0],
  [100, 0],
  [100, 50],
]
for (let i = 3; i >= 0; i--) {
  const left = i * (E_TOOTH + E_GAP)
  eCanonical.push([left, 50])
  if (i > 0) {
    const prevRight = (i - 1) * (E_TOOTH + E_GAP) + E_TOOTH
    eCanonical.push([left, E_SPINE], [prevRight, E_SPINE], [prevRight, 50])
  }
}

const defs: Record<ShapeId, Omit<ShapeDef, 'edges' | 'distances' | 'area'>> = {
  square: {
    id: 'square',
    name: shapeNames.square,
    vertexCount: 4,
    canonical: [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ],
    scale: 0.01,
    convex: true,
  },
  tri: {
    id: 'tri',
    name: shapeNames.tri,
    vertexCount: 3,
    canonical: [
      [0, 0],
      [100, 0],
      [50, 50 * sqrt3],
    ],
    scale: 0.01,
    convex: true,
  },
  rtri: {
    id: 'rtri',
    name: shapeNames.rtri,
    vertexCount: 3,
    canonical: [
      [0, 0],
      [100, 0],
      [0, 100],
    ],
    scale: 0.01,
    convex: true,
  },
  rect: {
    id: 'rect',
    name: shapeNames.rect,
    vertexCount: 4,
    canonical: [
      [0, 0],
      [100, 0],
      [100, 50],
      [0, 50],
    ],
    scale: 0.01,
    convex: true,
  },
  e: {
    id: 'e',
    name: shapeNames.e,
    vertexCount: eCanonical.length,
    canonical: eCanonical,
    scale: 0.01,
    convex: false,
  },
  car: {
    id: 'car',
    name: shapeNames.car,
    vertexCount: 4,
    canonical: [
      [0, 0],
      [100, 0],
      [100, 50],
      [0, 50],
    ],
    scale: 0.02,
    convex: true,
  },
}

const dist = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
function measure(def: Omit<ShapeDef, 'edges' | 'distances' | 'area'>): ShapeDef {
  const physical = def.canonical.map(([x, y]) => [x * def.scale, y * def.scale])
  const edges = physical.map((p, i) => dist(p, physical[(i + 1) % physical.length]))
  const distances = physical.map((a) => physical.map((b) => dist(a, b)))
  let twice = 0
  for (let i = 0; i < physical.length; i++) {
    const a = physical[i],
      b = physical[(i + 1) % physical.length]
    twice += a[0] * b[1] - b[0] * a[1]
  }
  return { ...def, edges, distances, area: Math.abs(twice) / 2 }
}
export const shapeDefs: Record<ShapeId, ShapeDef> = Object.fromEntries(
  magnetShapes.map((id) => [id, measure(defs[id])]),
) as Record<ShapeId, ShapeDef>

export const isShapeId = (v: unknown): v is ShapeId =>
  typeof v === 'string' && (magnetShapes as string[]).includes(v)
export const shapeIndex = (shape: ShapeId) => magnetShapes.indexOf(shape)
export const shapeDef = (shape: ShapeId) => shapeDefs[shape]

/** New shapes are explicit; legacy square/triangle pieces have no shape field. */
export function pieceShape(piece: Pick<Piece, 'p' | 'shape'>): ShapeId | undefined {
  if (piece.shape !== undefined) return isShapeId(piece.shape) ? piece.shape : undefined
  if (!Array.isArray(piece.p)) return undefined
  return piece.p.length === 3 ? 'tri' : piece.p.length === 4 ? 'square' : undefined
}

/** All pieces must be congruent to the canonical tile, in matching vertex order. */
export function congruent(p: number[][], def: ShapeDef, eps = 1e-4) {
  if (!Array.isArray(p) || p.length !== def.vertexCount) return false
  for (let i = 0; i < p.length; i++)
    for (let j = i + 1; j < p.length; j++)
      if (Math.abs(dist(p[i], p[j]) - def.distances[i][j]) > eps) return false
  return true
}

export const tileId = (color: string, shape: ShapeId) =>
  shape === 'square' ? color + '4' : shape === 'tri' ? color + '3' : color + '-' + shape

export const materialShape = (p: { shapes?: ShapeId[] }, i: number): ShapeId =>
  p.shapes?.[i] ?? magnetShapes[i]

export type Pt2 = [number, number]
const det2 = (a: number[], b: number[], c: number[]) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

export function convex2D(poly: number[][]) {
  if (poly.length < 3) return false
  let sign = 0
  for (let i = 0; i < poly.length; i++) {
    const d = det2(poly[i], poly[(i + 1) % poly.length], poly[(i + 2) % poly.length])
    if (Math.abs(d) < 1e-9) continue
    if (!sign) sign = Math.sign(d)
    else if (Math.sign(d) !== sign) return false
  }
  return sign !== 0
}

export function pointInPolygon2D(poly: number[][], q: number[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j]
    if (a[1] > q[1] !== b[1] > q[1] && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0])
      inside = !inside
  }
  return inside
}

function inTriangle(q: number[], a: number[], b: number[], c: number[]) {
  const d1 = det2(a, b, q),
    d2 = det2(b, c, q),
    d3 = det2(c, a, q)
  const neg = d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9
  const pos = d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9
  return !(neg && pos)
}

/** Ear clipping for simple polygons; convex inputs return themselves. */
export function triangulate2D(poly: number[][]): number[][][] {
  if (poly.length <= 3) return poly.length === 3 ? [poly] : []
  if (convex2D(poly)) return [poly]
  const pts = poly.map((p) => [p[0], p[1]])
  let sign = 0
  for (let i = 0; i < pts.length; i++) {
    const d = det2(pts[i], pts[(i + 1) % pts.length], pts[(i + 2) % pts.length])
    if (Math.abs(d) > 1e-9) {
      sign = Math.sign(d)
      break
    }
  }
  const tris: number[][][] = []
  let guard = 0
  while (pts.length > 3 && guard++ < poly.length * poly.length) {
    let clipped = false
    for (let i = 0; i < pts.length; i++) {
      const prev = (i + pts.length - 1) % pts.length,
        next = (i + 1) % pts.length
      const a = pts[prev],
        b = pts[i],
        c = pts[next]
      if (Math.sign(det2(a, b, c)) !== sign) continue
      const ear = pts.every((p, j) => j === prev || j === i || j === next || !inTriangle(p, a, b, c))
      if (!ear) continue
      tris.push([a, b, c])
      pts.splice(i, 1)
      clipped = true
      break
    }
    if (!clipped) break
  }
  if (pts.length === 3) tris.push(pts)
  return tris
}
