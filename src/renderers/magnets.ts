// Port of the supplied handout. Coordinates are in tile-edge units.
import type { Piece, ShapeId, Work } from '../types'
import { convex2D, magnetShapes, pieceShape, shapeDef, tileId, triangulate2D } from '../shapes'
import { chassis, deckTexture } from './chassis'
import { move } from './motion'
type Vec = number[]
type Face = Piece & { v: Vec[]; box: number[] }
export interface View {
  step?: number
  angle?: number
  complete?: boolean
  shadow?: boolean
  demo?: number
  separatePath?: boolean
  focus?: number
  measure?: boolean
}
const sqrt3 = Math.sqrt(3) / 2
export const palette: Record<string, string[]> = {
  green: ['#83ca39', '#328137', '#c5f07c', '#67b82c'],
  ice: ['#c9e7ff', '#528cbd', '#f8fdff', '#a2d8ff'],
  indigo: ['#485ec4', '#182879', '#909fff', '#324abb'],
  red: ['#fa4346', '#bb1530', '#ff9960', '#f92642'],
  rose: ['#ff6499', '#ba164f', '#ffa3b2', '#ff417e'],
  orange: ['#ff8524', '#da4208', '#ffcd57', '#ff7024'],
  sun: ['#ffcb10', '#d77a06', '#ffed65', '#ffb105'],
  aqua: ['#12d3b2', '#008880', '#69f5d2', '#00c4b2'],
  blue: ['#258df9', '#0642ad', '#83d6ff', '#1777ed'],
  purple: ['#9e6bff', '#5d32b5', '#d7b2ff', '#9553eb'],
  old: ['#e2e9ef', '#7c90a3', '#fafcfd', '#dbe4ec'],
}
const round = (n: number) => Math.round(n * 100) / 100,
  coord = (a: Vec) => a.map(round).join(','),
  xy = (a: Vec[]) => a.map(coord).join(' ')
const points = (n: number) =>
  n === 3
    ? [
        [0, 0],
        [100, 0],
        [50, 100 * sqrt3],
      ]
    : [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ]
const center = (a: Vec[]) =>
  a.reduce(
    (v, p) => v.map((c, i) => c + p[i] / a.length),
    a[0].map(() => 0),
  )
const mix = (a: Vec, b: Vec, s: number) => a.map((n, i) => n + (b[i] - n) * s)
function legacyPlastic(name: string, n: number) {
  const [tint, dark, light, core] = palette[name],
    id = name + n,
    v = points(n),
    o = center(v),
    gray = name === 'old'
  const size = n === 3 ? 0.59 : 0.765
  const inset = (factor: number) => v.map((p) => mix(o, p, factor))
  const path = (factor: number, fill: string, stroke: string, width: number, attr = '') =>
    '<polygon points="' +
    xy(inset(factor)) +
    '" fill="' +
    fill +
    '" stroke="' +
    stroke +
    '" stroke-width="' +
    width +
    '" stroke-linejoin="round" ' +
    attr +
    '/>'
  const grd = (k: string, a: string, b: string, c: string, dir = '0%') =>
    '<linearGradient id="' +
    id +
    k +
    '" x1="' +
    dir +
    '" y1="0%" x2="' +
    (dir === '0%' ? '100%' : '0%') +
    '" y2="100%"><stop stop-color="' +
    a +
    '"/><stop offset=".47" stop-color="' +
    b +
    '"/><stop offset="1" stop-color="' +
    c +
    '"/></linearGradient>'
  let svg = grd('f', light, tint, core) + grd('b', core, tint, light, '100%')
  svg += '<g id="' + id + '">'
  svg += path(n === 3 ? 0.924 : 0.948, 'url(#' + id + 'b)', dark, 5.1)
  svg += path(n === 3 ? 0.915 : 0.943, 'none', light, 2.3, 'opacity=".9"')
  svg += path(size, 'url(#' + id + 'f)', dark, 3.4, 'opacity=".92"')
  svg += path(size - 0.025, 'none', light, 2.4)
  const inn = inset(size - 0.046)
  inn.forEach((a, i) => {
    let b = inn[(i + 1) % n],
      mid = mix(a, b, 0.5),
      e = mix(o, mid, n === 4 ? 0.37 : 0.42)
    svg +=
      '<polygon points="' +
      xy([a, mid, e, o]) +
      '" fill="#fff" opacity="' +
      [0.16, 0.05, 0.18, 0.08][i] +
      '"/><polygon points="' +
      xy([mid, b, o, e]) +
      '" fill="' +
      (i % 2 ? '#fff' : dark) +
      '" opacity=".09"/>'
    svg +=
      '<path d="M' +
      coord(a) +
      'L' +
      coord(o) +
      'L' +
      coord(e) +
      'L' +
      coord(mid) +
      '" stroke="white" stroke-width=".55" fill="none" opacity=".26"/>'
  })
  for (let i = 0; i < n; i++) {
    const a = v[i],
      b = v[(i + 1) % n],
      deg = round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI)
    svg += '<g transform="translate(' + coord(a) + ') rotate(' + deg + ')">'
    svg += '<path d="M9 2.1H91" stroke="white" stroke-width="1.25" stroke-linecap="round" opacity=".75"/>'
    svg +=
      '<path d="M' +
      (n === 4 ? '12 9.4H88' : '18 9.4H82') +
      '" stroke="' +
      dark +
      '" stroke-width="1.05" stroke-linecap="round" opacity=".58"/>'
    for (const x of [13, 58]) {
      svg +=
        '<rect x="' +
        x +
        '" y="2.1" width="29" height="4.8" rx=".94" fill="' +
        dark +
        '"/><rect x="' +
        (x + 0.42) +
        '" y="2.58" width="28.16" height="3.84" rx=".55" fill="' +
        (gray ? '#90a1ac' : '#203047') +
        '" opacity="' +
        (gray ? 0.48 : 0.83) +
        '"/><path d="M' +
        (x + 1) +
        ' 3.22h27" stroke="white" stroke-width=".85" opacity=".29"/>'
    }
    svg +=
      '<path d="M43.5 2.9H47M53 2.9H56.5" stroke="white" opacity=".82" stroke-linecap="round" stroke-width="1.25"/>'
    svg += `<g transform="translate(50 6.6)"><circle r="2.7" fill="white" fill-opacity=".54" stroke="${dark}" stroke-width=".65" stroke-opacity=".63"/><circle r="1.67" fill="${dark}" opacity=".2"/><circle cx="-.8" cy="-.9" r=".54" fill="white"/></g>`
    const p = mix(a, o, n === 3 ? 0.219 : 0.14)
    svg +=
      '</g><circle cx="' +
      round(p[0]) +
      '" cy="' +
      round(p[1]) +
      '" r="2.15" fill="' +
      dark +
      '" opacity=".85"/><circle cx="' +
      round(p[0] - 0.38) +
      '" cy="' +
      round(p[1] - 0.25) +
      '" r="1.55" fill="' +
      light +
      '"/><circle cx="' +
      round(p[0] - 0.7) +
      '" cy="' +
      round(p[1] - 0.5) +
      '" r=".9" fill="white" opacity=".85"/>'
  }
  return svg + '</g>'
}
const shapeCenter = (v: number[][]) => {
  let x = 0,
    y = 0,
    a = 0
  for (let i = 0; i < v.length; i++) {
    const p = v[i],
      q = v[(i + 1) % v.length],
      c = p[0] * q[1] - q[0] * p[1]
    a += c
    x += (p[0] + q[0]) * c
    y += (p[1] + q[1]) * c
  }
  if (Math.abs(a) < 1e-9) return center(v)
  return [x / (3 * a), y / (3 * a)]
}
const svgGrad = (id: string, k: string, a: string, b: string, c: string, dir = '0%') =>
  '<linearGradient id="' +
  id +
  k +
  '" x1="' +
  dir +
  '" y1="0%" x2="' +
  (dir === '0%' ? '100%' : '0%') +
  '" y2="100%"><stop stop-color="' +
  a +
  '"/><stop offset=".47" stop-color="' +
  b +
  '"/><stop offset="1" stop-color="' +
  c +
  '"/></linearGradient>'
function edgeStrips(a: number[], b: number[], dark: string, gray: boolean) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    deg = round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI)
  if (length < 18) return ''
  let svg = '<g transform="translate(' + coord(a) + ') rotate(' + deg + ')">'
  svg +=
    '<path d="M' +
    round(Math.min(9, length * 0.09)) +
    ' 2.1H' +
    round(length - Math.min(9, length * 0.09)) +
    '" stroke="white" stroke-width="1.15" stroke-linecap="round" opacity=".75"/>'
  const strips =
    length >= 70
      ? [
          [0.13, 0.29],
          [0.58, 0.29],
        ]
      : [[0.2, 0.6]]
  for (const [pos, frac] of strips) {
    // Square and triangle edges keep the two strips at 13%-42% and 58%-87%.
    const start = length * pos,
      width = length * frac
    svg +=
      '<rect x="' +
      round(start) +
      '" y="2.1" width="' +
      round(width) +
      '" height="4.8" rx=".94" fill="' +
      dark +
      '"/><rect x="' +
      round(start + 0.42) +
      '" y="2.58" width="' +
      round(width - 0.84) +
      '" height="3.84" rx=".55" fill="' +
      (gray ? '#90a1ac' : '#203047') +
      '" opacity=".83"/><path d="M' +
      round(start + 1) +
      ' 3.22h' +
      round(width - 2) +
      '" stroke="white" stroke-width=".85" opacity=".29"/>'
  }
  if (length < 70) return svg + '</g>'
  svg +=
    '<path d="M' +
    round(length * 0.435 - 2) +
    ' 2.9H' +
    round(length * 0.47 - 2) +
    'M' +
    round(length * 0.53 - 2) +
    ' 2.9H' +
    round(length * 0.565 - 2) +
    '" stroke="white" opacity=".82" stroke-linecap="round" stroke-width="1.25"/>'
  svg += `<g transform="translate(${round(length / 2)} 6.6)"><circle r="2.7" fill="white" fill-opacity=".54" stroke="${dark}" stroke-width=".65" stroke-opacity=".63"/><circle r="1.67" fill="${dark}" opacity=".2"/><circle cx="-.8" cy="-.9" r=".54" fill="white"/></g>`
  return svg + '</g>'
}
function convexShapePlastic(name: string, shape: ShapeId) {
  const def = shapeDef(shape),
    id = tileId(name, shape),
    [tint, dark, light, core] = palette[name],
    v = def.canonical,
    o = shapeCenter(v),
    n = v.length
  const inset = (factor: number) => v.map((p) => mix(o, p, factor))
  const path = (factor: number, fill: string, stroke: string, width: number, opacity = '') =>
    '<polygon points="' +
    xy(inset(factor)) +
    '" fill="' +
    fill +
    '" stroke="' +
    stroke +
    '" stroke-width="' +
    width +
    '" stroke-linejoin="round" ' +
    (opacity ? 'opacity="' + opacity + '"' : '') +
    '/>'
  let svg = svgGrad(id, 'f', light, tint, core) + svgGrad(id, 'b', core, tint, light, '100%')
  svg += '<g id="' + id + '">'
  svg += path(0.94, 'url(#' + id + 'b)', dark, 5.1)
  svg += path(0.93, 'none', light, 2.3, '.9')
  svg += path(0.76, 'url(#' + id + 'f)', dark, 3.4, '.92')
  svg += path(0.735, 'none', light, 2.4)
  if (shape === 'rect') {
    const ribs = 'M12 7L28 25L12 43M88 7L72 25L88 43M12 25H88M50 7V43'
    svg += `<path d="${ribs}" fill="none" stroke="${dark}" stroke-width="1.7" opacity=".65"/><path d="${ribs}" fill="none" transform="translate(.6 -.6)" stroke="${light}" stroke-width=".9"/><circle cx="50" cy="25" r="2.6" fill="${light}" stroke="${dark}" stroke-width="1.6"/>`
  } else
    inset(0.75).forEach((a, i, inn) => {
      const b = inn[(i + 1) % n],
        mid = mix(a, b, 0.5),
        e = mix(o, mid, 0.4)
      svg +=
        '<polygon points="' +
        xy([a, mid, e, o]) +
        '" fill="#fff" opacity="' +
        [0.16, 0.05, 0.18, 0.08][i % 4] +
        '"/><polygon points="' +
        xy([mid, b, o, e]) +
        '" fill="' +
        (i % 2 ? '#fff' : dark) +
        '" opacity=".09"/>'
      svg +=
        '<path d="M' +
        coord(a) +
        'L' +
        coord(o) +
        'L' +
        coord(e) +
        'L' +
        coord(mid) +
        '" stroke="white" stroke-width=".55" fill="none" opacity=".26"/>'
    })
  for (let i = 0; i < n; i++) svg += edgeStrips(v[i], v[(i + 1) % n], dark, name === 'old')
  for (const a of v) {
    const p = mix(a, o, n === 3 ? 0.2 : 0.14)
    svg +=
      '<circle cx="' +
      round(p[0]) +
      '" cy="' +
      round(p[1]) +
      '" r="2.15" fill="' +
      dark +
      '" opacity=".85"/><circle cx="' +
      round(p[0] - 0.38) +
      '" cy="' +
      round(p[1] - 0.25) +
      '" r="1.55" fill="' +
      light +
      '"/><circle cx="' +
      round(p[0] - 0.7) +
      '" cy="' +
      round(p[1] - 0.5) +
      '" r=".9" fill="white" opacity=".85"/>'
  }
  return svg + '</g>'
}
function eShapePlastic(name: string) {
  const def = shapeDef('e'),
    id = tileId(name, 'e'),
    [tint, dark, light, core] = palette[name],
    gray = name === 'old',
    v = def.canonical
  const d = 'M' + v.map(coord).join('L') + 'Z'
  const t = v[2][0] - v[3][0],
    h = v[4][1]
  let svg = svgGrad(id, 'f', light, tint, core) + svgGrad(id, 'b', core, tint, light, '100%')
  svg += '<g id="' + id + '">'
  svg += `<path d="${d}" fill="url(#${id}b)" stroke="${dark}" stroke-width="4.6" stroke-linejoin="round"/>`
  svg += `<rect x="3" y="2.4" width="94" height="${h - 4.8}" rx="2" fill="url(#${id}f)" stroke="${dark}" stroke-width="1.5" opacity=".94"/>`
  for (let i = 0; i < 4; i++) {
    const left = i * 2 * t
    svg += `<rect x="${round(left + 2.4)}" y="${h - 0.5}" width="${round(t - 4.8)}" height="${round(50 - h - 3)}" rx="2" fill="url(#${id}f)" stroke="${dark}" stroke-width="1.5" opacity=".92"/>`
    svg += `<path d="M${round(left + 3.2)} ${round(50 - 4)}V${h + 2}" stroke="${light}" stroke-width="1.3" opacity=".7"/>`
    if (i === 1 || i === 2)
      svg += `<rect x="${round(left + 1.6)}" y="45" width="${round(t - 3.2)}" height="3.8" rx="1" fill="${gray ? '#90a1ac' : '#203047'}" opacity=".8"/>`
    svg += `<circle cx="${round(left + t / 2)}" cy="39"  r="2.2" fill="${light}" stroke="${dark}" stroke-width=".8"/>`
  }
  for (const x of [1.5, 94])
    svg += `<rect x="${x}" y="15" width="4.5" height="24" rx="1" fill="${gray ? '#90a1ac' : '#203047'}" opacity=".8"/>`
  for (const x of [13, 58]) {
    svg += `<rect x="${x}" y="2.7" width="29" height="4.4" rx=".94" fill="${dark}"/><rect x="${x + 0.42}" y="3.12" width="28.16" height="3.56" rx=".55" fill="${gray ? '#90a1ac' : '#203047'}" opacity=".83"/><path d="M${x + 1} 3.75h27" stroke="white" stroke-width=".8" opacity=".29"/>`
  }
  svg += `<circle cx="9" cy="9.2" r="2.1" fill="${dark}" opacity=".85"/><circle cx="8.6" cy="8.9" r="1.4" fill="${light}"/><circle cx="91" cy="9.2" r="2.1" fill="${dark}" opacity=".85"/><circle cx="90.6" cy="8.9" r="1.4" fill="${light}"/>`
  return svg + '</g>'
}
export function plastic(name: string, shapeOrSides: number | ShapeId) {
  if (typeof shapeOrSides === 'number') return legacyPlastic(name, shapeOrSides)
  if (shapeOrSides === 'square' || shapeOrSides === 'tri')
    return legacyPlastic(name, shapeOrSides === 'square' ? 4 : 3)
  if (shapeOrSides === 'car') return deckTexture(tileId(name, 'car'), palette[name], name === 'old')
  if (shapeOrSides === 'e') return eShapePlastic(name)
  return convexShapePlastic(name, shapeOrSides)
}
export const tiles = Object.keys(palette).flatMap((color) =>
  magnetShapes.map((shape) => ({ color, shape, id: tileId(color, shape) })),
)
export const tileBounds = { start: -8, size: 116 }
const shadowGradient =
  '<radialGradient id="shadow"><stop stop-color="#193358" stop-opacity=".27"/><stop offset=".66" stop-color="#244478" stop-opacity=".105"/><stop offset="1" stop-color="#193358" stop-opacity="0"/></radialGradient>'

// Screen instances share one small bitmap per combination of shape and color.
// Projection, depth ordering, edge highlighting and marks remain vector-based.
export function screenDefs(textures: Record<string, string>) {
  const { start, size } = tileBounds
  const images = tiles
    .map(({ id }) => {
      const data = textures[id]
      if (typeof data !== 'string' || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) throw Error('无效纹理')
      return `<image id="${id}" x="${start}" y="${start}" width="${size}" height="${size}" href="data:image/webp;base64,${data}"/>`
    })
    .join('')
  return `<svg width="0" height="0" aria-hidden="true" style="position:absolute;overflow:hidden"><defs>${images}${shadowGradient}</defs></svg>`
}
export function defs() {
  return (
    '<svg class="stock" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;overflow:hidden"><defs>' +
    Object.keys(palette)
      .map((c) => magnetShapes.map((shape) => plastic(c, shape)).join(''))
      .join('') +
    shadowGradient +
    '</defs></svg>'
  )
}
const det = (a: Vec, b: Vec, c: Vec) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
/* 用投影多边形的相交区域决定先后顺序，能从不同方向检查接缝。 */
function clipOverlap(a: Vec[], b: Vec[]) {
  let poly = a,
    sign = Math.sign(det(b[0], b[1], b[2]))
  for (let j = 0; j < b.length; j++) {
    const r = b[j],
      s = b[(j + 1) % b.length],
      next = []
    for (let i = 0; i < poly.length; i++) {
      const u = poly[i],
        v = poly[(i + 1) % poly.length],
        l = sign * det(r, s, u),
        m = sign * det(r, s, v)
      if (l >= 0) next.push(u)
      if (l < 0 !== m < 0) next.push(mix(u, v, l / (l - m)))
    }
    poly = next
    if (poly.length < 3) return null
  }
  return Math.abs(poly.slice(2).reduce((k, p, i) => k + det(poly[0], poly[i + 1], p), 0)) > 1e-5
    ? center(poly)
    : null
}
function overlap(a: Vec[], b: Vec[]) {
  if (convex2D(a) && convex2D(b)) return clipOverlap(a, b)
  const left = convex2D(a) ? [a] : triangulate2D(a),
    right = convex2D(b) ? [b] : triangulate2D(b)
  for (const x of left)
    for (const y of right) {
      const q = clipOverlap(x, y)
      if (q) return q
    }
  return null
}
function depth({ v: [a, b, c] }: Face, p: Vec) {
  return (a[2] * det(p, b, c) + b[2] * det(p, c, a) + c[2] * det(p, a, b)) / det(a, b, c)
}
function paintOrder(faces: Face[]) {
  for (const f of faces) {
    const xs = f.v.map((p) => p[0]),
      ys = f.v.map((p) => p[1])
    f.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
  const before = faces.map(() => new Set<number>())
  for (let i = 0; i < faces.length; i++)
    for (let j = 0; j < i; j++) {
      const a = faces[i],
        b = faces[j]
      if (a.box[0] >= b.box[2] || b.box[0] >= a.box[2] || a.box[1] >= b.box[3] || b.box[1] >= a.box[3])
        continue
      // The deck supports other tiles even when their planes coincide.
      if ((a.shape === 'car') !== (b.shape === 'car')) {
        if (a.shape === 'car') before[j].add(i)
        else before[i].add(j)
        continue
      }
      const q = overlap(a.v, b.v)
      if (q) {
        if (depth(a, q) > depth(b, q)) before[i].add(j)
        else before[j].add(i)
      }
    }
  let order: Face[] = [],
    seen = new Set<number>()
  function visit(i: number) {
    if (seen.has(i)) return
    seen.add(i)
    before[i].forEach(visit)
    order.push(faces[i])
  }
  faces
    .map((f, i) => i)
    .sort((i, j) => center(faces[i].v)[2] - center(faces[j].v)[2])
    .forEach(visit)
  return order
}
function camera(book: Work, step: number, angle: number) {
  const { id, flat } = book
  const castle = id === 'castle'
  const onBack = step < (book.onBackSteps ?? 0)
  const elevation = onBack ? Math.max(58, book.el ?? 0) : (book.el ?? 26)
  const a =
      ((angle + (step === book.backStep ? 180 : 0) + (flat ? 0 : castle ? 22 : (book.az ?? 32))) *
        Math.PI) /
      180,
    b = ((flat ? 90 : castle ? 21 : id === 'box' ? 34 : elevation) * Math.PI) / 180
  const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]
  const project = ([x, y, z]: Vec) => [
    (ca * x + sa * y) * 100,
    (sa * sb * x - ca * sb * y - cb * z) * 100,
    (sa * cb * x - ca * cb * y + sb * z) * 100,
  ]
  // Lower the back onto the table for assembly, keeping the top away from the builder.
  const laidDown = ([x, y, z]: Vec) => project([x, z, -y])
  return { project: onBack ? laidDown : project, ca, sa, sb }
}
function projectTiles(all: Piece[], project: (p: Vec) => Vec) {
  return all
    .map((f) => ({ ...f, box: [], v: f.p.map(project) }))
    .filter((f) => Math.abs(det(f.v[0], f.v[1], f.v[2])) > 0.001)
}

// The offline reviewer needs the same camera, culling and paint order as the step viewer.
export function stepLayers(book: Work, step: number, angle: number) {
  const faces = projectTiles(book.pieces, camera(book, step, angle).project).filter((f) => f.step <= step)
  return book.flat ? faces : paintOrder(faces)
}
// A cutaway shows the card and axle inside the dispenser, even behind tiles.
function gate(project: (p: Vec) => Vec, t: number, blade: boolean) {
  const turn = Math.min(1, t / 0.1) * 80
  const tilt = (turn * Math.PI) / 180
  const front = project([0.5, -0.14, 0.9]).slice(0, 2)
  const rear = project([0.5, 0.96, 0.9]).slice(0, 2)
  const corners = [
    [-0.41, 0.09],
    [0.41, 0.09],
    [0.41, 0.91],
    [-0.41, 0.91],
  ].map(([x, y]) => project([0.5 + x * Math.cos(tilt), y, 0.9 + x * Math.sin(tilt)]).slice(0, 2))
  const card = blade
    ? `<polygon points="${xy(corners)}" fill="#fff3aa" fill-opacity=".85" stroke="#a75310" stroke-width="3" stroke-dasharray="6 3"/>`
    : ''
  return `<g class="gate">${card}<polyline points="${xy([front, rear])}" stroke="#15365b" stroke-width="9"/><polyline points="${xy([front, rear])}" stroke="#bbeaff" stroke-width="5"/><g transform="translate(${coord(front)}) rotate(${-turn})"><circle r="21" fill="#1761bc" stroke="#133c7f" stroke-width="3"/><circle r="17" fill="#1589ed" stroke="#98e7ff" stroke-width="2"/><rect x="-15" y="-4" width="30" height="8" rx="4" fill="white"/></g></g>`
}

// Reuse the board and all tile instances while the slider moves.
export function ballLayer(book: Work, angle: number, t: number) {
  if (book.motion?.kind !== 'ball') return ''
  const { project } = camera(book, 99, angle)
  const { path, secondPath } = book.motion
  const mechanism = book.gateStep === undefined ? '' : gate(project, t, true)
  return (
    trace(path, t, project, undefined, book.motion.marker === 'train', mechanism) +
    (secondPath ? trace(secondPath, t, project, '#1856df') : '')
  )
}
const pictureCache = new WeakMap<Work, Map<string, string>>()
const pictureCacheLimit = 64
function cacheableView(book: Work, opts: View) {
  const step = opts.step ?? 99
  return !(step === 99 && book.motion && opts.demo !== undefined)
}
// Views the guide can reach for this work: every step at each allowed angle, plus the finished view.
export function warmViews(book: Work): View[] {
  if (book.images) return []
  const angles = book.flat ? [0] : [0, 90, 180, 270]
  const views: View[] = []
  for (const angle of angles) {
    for (let step = 0; step < book.steps.length; step++) views.push({ step, angle, shadow: false })
    if (book.motion?.kind === 'ball') views.push({ angle, separatePath: true })
    else if (!book.motion) views.push({ angle })
  }
  return views
}
export function picture(book: Work, opts: View = {}) {
  const id = book.id,
    flat = book.flat,
    castle = id === 'castle'
  const { step = 99, angle = 0, complete = false, shadow = true } = opts
  const dyn = step === 99 ? book.motion : null,
    t = opts.demo ?? dyn?.pose ?? 0
  const cacheKey =
    opts.focus === undefined && !opts.measure && cacheableView(book, opts)
      ? [step, angle, complete ? 1 : 0, shadow ? 1 : 0, dyn ? t : 0, opts.separatePath ? 1 : 0].join('|')
      : ''
  if (cacheKey) {
    const hit = pictureCache.get(book)?.get(cacheKey)
    if (hit !== undefined) return hit
  }
  const all = dyn ? move(book.pieces, dyn, t) : book.pieces
  const { project, ca, sa, sb } = camera(book, step, angle)
  const faces = projectTiles(all, project)
  const shown = faces.filter((f) => f.step <= step),
    verts = (step === 99 ? faces : shown).flatMap((f) => f.v)
  const bases = new Map<Face, ReturnType<typeof chassis>>()
  for (const face of shown) {
    if (face.shape !== 'car') continue
    const old = face.step < step && step !== 99 && !complete
    const body = chassis(face.v, project([0, 0, 1]), palette[old ? 'old' : face.color], old)
    bases.set(face, body)
    verts.push(...body.bounds)
  }
  if (dyn?.path) verts.push(...dyn.path.map(project))
  if (dyn?.kind === 'ball' && dyn.secondPath) verts.push(...dyn.secondPath.map(project))
  if (dyn && dyn.kind !== 'ball')
    for (const u of [0, 0.5, 1]) verts.push(...move(book.pieces, dyn, u).flatMap((f) => f.p.map(project)))
  let xs = verts.map((p) => p[0]),
    ys = verts.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  const pad = dyn?.kind === 'ball' && dyn.marker === 'train' ? 44 : dyn?.path ? 21 : 5
  let draw = ''
  if (shadow && !flat) {
    const ground = bases.size
      ? [...bases.values()].flatMap((base) => base.ground)
      : all
          .flatMap((f) => f.p)
          .filter((p) => p[2] <= 0.001)
          .map(project)
    const cx = ground.length ? center(ground)[0] : x + w / 2,
      cy = ground.length ? center(ground)[1] : y + h - 8
    const rx = ground.length ? Math.max(64, ...ground.map((p) => Math.abs(p[0] - cx))) + 0.17 * w : w / 2
    const ry = ground.length ? Math.max(23, ...ground.map((p) => Math.abs(p[1] - cy))) + 15 : 19
    draw +=
      '<ellipse cx="' +
      cx +
      '" cy="' +
      (cy + 4) +
      '" rx="' +
      rx +
      '" ry="' +
      ry +
      '" fill="url(#shadow)"/>'
    for (const face of bases.size ? [] : all.filter((f) => f.p.every((v) => v[2] === 0))) {
      const c = project(center(face.p))
      draw +=
        '<ellipse cx="' +
        c[0] +
        '" cy="' +
        c[1] +
        '" rx="97" ry="' +
        sb * 97 +
        '" fill="url(#shadow)" opacity=".52"/>'
    }
  }
  // Keep the full camera frame. Ghost the context, then paint the selected tile last.
  const additions = shown.filter((f) => f.step === step)
  const focus = opts.focus === undefined ? undefined : additions[opts.focus]
  const ordered = flat ? shown : paintOrder(shown)
  const layers = focus ? [...ordered.filter((f) => f !== focus), focus] : ordered
  for (const face of layers) {
    const { color, v, step: i, mark } = face
    const old = i < step && step !== 99 && !complete,
      n = v.length,
      shape = pieceShape(face) ?? (n === 3 ? 'tri' : 'square'),
      k = old ? 'old' : color
    const [r, s, t] = [v[0], v[1], v[n - 1]]
    let mat: string
    if (shape === 'square' || shape === 'tri') {
      const u = s.map((e, j) => (e - r[j]) / 100),
        q = t.map((e, j) => (e - r[j] - (n === 3 ? 50 * u[j] : 0)) / (n === 3 ? 100 * sqrt3 : 100))
      mat = [u[0], u[1], q[0], q[1], r[0], r[1]].map((c) => Math.round(c * 10000) / 10000).join(' ')
    } else {
      const c = shapeDef(shape).canonical,
        c1 = c[1],
        c2 = c[c.length - 1],
        bx = c1[0] - c[0][0],
        by = c2[1] - c[0][1]
      const u = s.map((e, j) => (e - r[j]) / bx),
        q = t.map((e, j) => (e - r[j] - (c2[0] - c[0][0]) * u[j]) / by)
      mat = [u[0], u[1], q[0], q[1], r[0], r[1]].map((c) => Math.round(c * 10000) / 10000).join(' ')
    }
    const pts = xy(v.map((p) => p.slice(0, 2)))
    const inc = step !== 99 && !old && !complete
    const edge = palette[k][1]
    draw += !focus
      ? '<g>'
      : face === focus
        ? '<g class="landing">'
        : i === step
          ? '<g opacity=".16">'
          : '<g opacity=".54">'
    if (shape === 'car') draw += bases.get(face)!.svg
    else
      draw +=
        '<polygon points="' +
        pts +
        '" transform="translate(.4 ' +
        (flat ? 2.8 : 1.45) +
        ')" fill="' +
        edge +
        '" stroke="' +
        edge +
        '" stroke-width=".65" stroke-linejoin="round" opacity=".83"/>'
    draw += '<use href="#' + tileId(k, shape) + '" transform="matrix(' + mat + ')"/>'
    if (mark && step === 99) {
      const [kind, mx, my] = mark
      draw +=
        '<g transform="matrix(' +
        mat +
        ') translate(' +
        mx * 100 +
        ' ' +
        my * 100 +
        ') scale(1 -1)">' +
        stamp(kind) +
        '</g>'
    }
    if (inc)
      draw +=
        '<polygon points="' +
        pts +
        '" fill="none" stroke="#172946" stroke-width="2" stroke-linejoin="round"/>'
    if (focus === face) {
      const [cx, cy] = center(v)
      const dx = cx > x + w / 2 ? -1 : 1,
        dy = cy > y + h / 2 ? -1 : 1
      draw += `<polygon points="${pts}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><polygon points="${pts}" fill="none" stroke="#122890" stroke-width="3.5" stroke-linejoin="round" stroke-dasharray="8 4"/><g transform="translate(${cx} ${cy}) scale(${dx} ${dy})"><path d="M31 30L5 5M5 21V5H21" fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="10"/><path d="M31 30L5 5M5 21V5H21" fill="none" stroke="#0b226a" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/></g>`
    }
    draw += '</g>'
  }
  if (step === 99 && book.labels)
    for (const [kind, mx, my, sz] of book.labels) draw += stamp(kind, mx * 100, my * 100, sz)
  if (book.gateStep !== undefined && step !== 99 && step >= book.gateStep)
    draw += gate(project, 0, step > book.gateStep)
  if (dyn?.path) draw += opts.separatePath ? '<g class="trail"></g>' : ballLayer(book, angle, t)
  if ((castle || (id === 'bridge' && opts.measure)) && step === 0) {
    const offset = castle ? 0 : 1
    const corners = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ].map((t) => project([t[0] + offset, t[1], 0]).slice(0, 2))
    const ax = project([0.5 + offset, 0.5, 0]).slice(0, 2),
      d = sa * sb,
      phi = (Math.atan2(d, ca) * 180) / Math.PI
    const length = 35 * Math.hypot(ca, d)
    draw +=
      '<polygon points="' +
      xy(corners) +
      '" stroke="#72889d" fill="none" stroke-width="1.5" stroke-dasharray="5 4"/><g transform="translate(' +
      coord(ax) +
      ') rotate(' +
      phi +
      ')"><path d="M-' +
      length +
      ',0H' +
      length +
      'm-6-5 6 5-6 5M-' +
      (length - 6) +
      ' -5l-6 5 6 5" fill="none" stroke="#455f7d" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>'
  }
  // Older fish packages draw the eye in the reader. Authored labels replace that fallback.
  if (id === 'fish' && !book.labels?.length && (step === 99 || complete)) {
    const [ex, ey] = project([0.34, 0.59, 0])
    draw +=
      '<g transform="translate(' +
      ex +
      ' ' +
      ey +
      ')"><circle r="14" fill="#b65219" opacity=".35"/><circle cy="-1" r="13.5" fill="white"/><circle r="9" cx="-2" cy="-1" fill="#182b49"/><circle cx="-5" cy="-4.5" r="3" fill="white"/></g>'
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    [x - pad, y - pad, w + pad * 2, h + pad * 2 + 3].map(round).join(' ') +
    '" class="toy' +
    (flat ? ' flat' : '') +
    '" aria-hidden="true" overflow="visible" preserveAspectRatio="xMidYMid meet">' +
    draw +
    '</svg>'
  if (cacheKey) {
    let map = pictureCache.get(book)
    if (!map) pictureCache.set(book, (map = new Map()))
    if (map.size >= pictureCacheLimit) map.delete(map.keys().next().value!)
    map.set(cacheKey, svg)
  }
  return svg
}

function stamp(kind: string, x = 0, y = 0, s = 1) {
  const eye =
    '<circle fill="white" r="16" stroke="#202f48" stroke-width="1.7"/><circle r="11" cy="1"/><circle r="3.8" cx="-3" cy="-3" fill="white"/>'
  const arc =
    '<path d="M-14 0Q0 16 14 0" fill="none" stroke="#202f48" stroke-width="4" stroke-linecap="round"/>'
  const half =
    '<circle cx="-6" r="9"/><circle cx="-9" cy="-3" r="3" fill="white"/><path d="M15 14L30 9M15 21l15 3" stroke="#202f48" stroke-linecap="round" stroke-width="3.5"/>'
  const beak =
    '<path d="M-15-5L0 12 15-5Z" fill="#ff9925" stroke="#ab4b20" stroke-width="1.7" stroke-linejoin="round"/>'
  const glyphs: Record<string, string> = {
    eye,
    arc,
    beak,
    nose: '<path d="M-10 0 Q-14-9 0-9 Q14-9 10 0L3 7Q0 11-3 7Z"/>',
    face: '<circle r="7" cx="-34" cy="-5"/><circle r="7" cx="34" cy="-5"/><path d="M-7 0 0 7 7 0Z"/><path d="M-11 10Q-4 17 0 7Q4 17 11 10" fill="none" stroke="#202f48" stroke-width="3" stroke-linecap="round"/>',
    left: half,
    right: '<g transform="scale(-1 1)">' + half + '</g>',
    bird:
      '<g transform="translate(-34 -6) scale(.7)">' +
      eye +
      '</g><g transform="translate(34 -6) scale(.7)">' +
      eye +
      '</g><g transform="translate(0 9)">' +
      beak +
      '</g>',
    smile:
      '<circle r="6" cx="-20" cy="-10"/><circle r="6" cx="20" cy="-10"/><g transform="translate(0 5)">' +
      arc +
      '</g>',
    wheel:
      '<circle r="32" stroke="#385477" stroke-width="2"/><circle r="18" fill="#e5f4fc"/><circle r="9" fill="#647da0"/>',
    port: '<circle r="29" fill="#286199" stroke="white" stroke-width="6"/><path d="M-17-3Q-13-15 0-16" stroke="#bce8fe" stroke-width="6" stroke-linecap="round" fill="none"/>',
    petal: '<circle r="10" fill="#fb6a50" stroke="white" stroke-width="3"/>',
  }
  return `<g transform="translate(${round(x)} ${round(y)}) scale(${s})" fill="#182d48">${glyphs[kind]}</g>`
}
function trace(
  path: Vec[],
  value: number,
  project: (p: Vec) => Vec,
  color = '#ff6843',
  train = false,
  mechanism = '',
) {
  const pts = path.map((p) => project(p).slice(0, 2))
  const lengths = path.slice(1).map((p, i) => Math.hypot(...p.map((c, k) => c - path[i][k])))
  let left = value * lengths.reduce((a, v) => a + v, 0),
    walked = [pts[0]]
  for (let i = 0; i < lengths.length; i++) {
    let d = lengths[i]
    walked.push(mix(pts[i], pts[i + 1], Math.min(1, left / d)))
    if (left <= d) break
    left -= d
  }
  const q = coord(walked[walked.length - 1])
  const end = walked.length - 1
  const [dx, dy] = pts[end].map((c, k) => c - pts[end - 1][k])
  const heading = (Math.atan2(dy, dx) * 180) / Math.PI
  const marker = train
    ? `<g class="train" transform="rotate(${heading}) scale(1 ${dx < 0 ? -1 : 1})" stroke="#12305d" stroke-width="3"><circle cx="-19" cy="11" r="5" fill="#557398"/><circle cx="16" cy="11" r="5" fill="#557398"/><path d="M-33 10V-10Q-33-16-27-16H5Q19-16 33 1Q41 10 29 10Z" fill="#fff"/><path d="M5-13H10Q18-12 26-3H10Z" fill="#1961a6" stroke="none"/><path d="M-28-7H-24M-16-7H-12M-4-7H0" stroke-width="6"/><path d="M-30 2H8L30 6" stroke="#ed3c47" stroke-width="4"/></g>`
    : `<circle r="18" fill="#fff" stroke="#233455" stroke-width="3"/><circle r="13" fill="${color}"/><circle r="4" cx="-5" cy="-4" fill="#ffefb6"/>`
  return `<g fill="none" stroke-linejoin="round" stroke-linecap="round"><polyline points="${xy(walked)}" stroke="white" stroke-width="10"/><polyline points="${xy(walked)}" stroke="#293e64" stroke-width="5" stroke-dasharray="9 10"/>${mechanism}<g transform="translate(${q})">${marker}</g></g>`
}
