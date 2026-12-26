import {
  layout,
  bridgeStep,
  hasBridge,
  spanCount,
  openings,
  pierRadius,
  drawingDimensions,
  isElevated,
  reference,
  track,
  type Track,
  type Kind,
  type Point,
  type Route,
  type Dimensions,
} from './geometry'

export type Camera = 'top' | 'iso' | 'side' | 'lower'
type Projection = Camera | 'deck'
type XY = [number, number]
type State = 'placed' | 'next' | 'empty'
type View = { step?: number; focus?: number; camera?: Camera }
const { sin, cos, PI } = Math
const round = (n: number) => Math.round(n * 100) / 100
const sample = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n)
const path = (points: XY[], fill: string, stroke = 'none', width = 0, dash = '') =>
  `<path d="M${points.map(([x, y]) => round(x) + ',' + round(y)).join('L')}${fill === 'none' ? '' : 'Z'}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" ${dash ? 'stroke-dasharray="' + dash + '"' : ''}/>`
const line = (p: XY[], color: string, w: number, dash = '') => path(p, 'none', color, w, dash)
const project = ([x, y, z]: Point, camera: Projection): XY =>
  camera === 'deck'
    ? [0.96 * x + 0.28 * y, 0.6 * (0.96 * y - 0.28 * x) - z]
    : camera === 'iso'
      ? [0.8660254 * (x + y), (y - x) * 0.5 - z]
      : camera === 'side'
        ? [x, -z]
        : [x, y]
function svg(box: number[], body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="toy railway" viewBox="${box.join(' ')}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
}
function perimeter(t: Track, camera: Projection, d: Dimensions) {
  const p = (s: number, y: number) => project(t.point(s, y), camera)
  // Both ends use the tangent at the mating face, even on a bend.
  function joint(end: boolean) {
    const r = end ? 5.75 : 8,
      w = end ? 3.1 : 4.25,
      s = end ? t.length : 0
    const a = PI - Math.asin(w / r)
    const face = (x: number, y: number): XY => {
      const [u, v, z] = t.point(s, y),
        h = end ? t.exit : t.heading
      return project([u + x * cos(h), v + x * sin(h), z], camera)
    }
    return [
      p(s, -w),
      ...sample(24).map((f) => face(11.6 + r * cos(a * (2 * f - 1)), r * sin(a * (2 * f - 1)))),
      p(s, w),
    ]
  }
  const edge = sample(t.kind === 'long' || t.kind === 'short' ? 1 : 22)
  return [
    ...edge.map((f) => p(f * t.length, -d.width / 2)),
    ...joint(true),
    ...edge.map((f) => p((1 - f) * t.length, d.width / 2)),
    ...joint(false).reverse(),
  ]
}
const blue = '#165bd9'
function paint(t: Track, camera: Projection, mode: State, d: Dimensions) {
  const active = mode === 'next',
    ghost = mode === 'empty'
  const along = (y: number, wave = 0, start = 0) =>
    sample(18).map((f) =>
      project(t.point(start + (t.length - start) * f, y + wave * sin(8 * f + y)), camera),
    )
  const top = camera === 'side' ? along(0) : perimeter(t, camera, d)
  const bottom = top.map(([x, y]): XY => [x, y + d.thickness])
  const shape = camera === 'side' ? [...top, ...bottom.reverse()] : top
  if (ghost) return path(shape, '#f0f5fb', '#8ea6be', 1.8, '6 6')
  const rim = active ? blue : '#995628'
  if (camera === 'side')
    return (
      path(shape, '#efb978', rim, active ? 3 : 1.3) +
      line(
        along(0).map(([x, y]) => [x, y + 4]),
        '#ffe4b1',
        1,
      )
    )
  let g = ''
  if (camera === 'iso' || camera === 'deck') {
    g += path(bottom, '#ac652f', '#945322', 1)
    top.forEach((a, i) => {
      const j = (i + 1) % top.length
      if (top[j][0] < a[0]) g += path([a, top[j], bottom[j], bottom[i]], '#d28b4c', '#d28b4c', 0.65)
    })
  }
  g += path(top, active ? '#ffe1a9' : '#f5c88b', '#a36430', 1)
  for (const y of [-8, -6, -3, 0, 2, 5, 8])
    g += line(along(y, 0.48, 22), y % 2 ? '#be793845' : '#fff5cf9c', 0.7)
  for (const y of [-13, 13]) {
    g += line(along(y), '#9f5c2d', 6)
    g += line(along(y + 0.65), '#d6944d', 4.3)
    g += line(along(y + 3), '#fff0bc', 1.3)
  }
  g += line(along(1 - d.width / 2), '#ffedc2', 1.2)
  if (active) g += line([...top, top[0]], blue, 4)
  return g
}
// One schematic support per high joint. Its base rests on the same plane as the low rails.
function support(t: Track, d: Dimensions, camera: Projection) {
  const [x, y, z] = t.end
  const at = (u: number, v: number, h: number) => project([x + u, y + v, h - d.thickness], camera)
  function block(r: number, low: number, high: number) {
    const edge = (h: number) => [at(-r, -r, h), at(-r, r, h), at(r, r, h), at(r, -r, h)]
    const a = edge(high),
      b = edge(low)
    return (
      path([a[0], a[1], b[1], b[0]], '#32847f', '#215f5d', 0.9) +
      path([a[1], a[2], b[2], b[1]], '#63b6a5', '#286e68', 0.9) +
      path(a, '#a7ded1', '#286e68', 0.9)
    )
  }
  const r = pierRadius(d) - 4
  const cap = Math.min(7, z / 4)
  return (
    '<g data-support="joint">' +
    block(r + 4, 0, cap) +
    block(r - 3, cap, z - cap) +
    block(r + 2, z - cap, z) +
    '</g>'
  )
}
function bounds(ts: Track[], camera: Projection, d: Dimensions, pad: number) {
  const pts = ts.flatMap((t) => perimeter(t, camera, d))
  if (camera === 'iso' || camera === 'deck')
    for (const t of ts) {
      if (t.end[2] > 0) pts.push(project([t.end[0], t.end[1], -d.width / 2 - 4], camera))
    }
  const x = pts.map((p) => p[0]),
    y = pts.map((p) => p[1])
  const left = Math.min(...x) - pad,
    top = Math.min(...y) - pad
  return [left, top, Math.max(...x) - left + pad, Math.max(...y) - top + pad + d.thickness]
}
export function partPicture(kind: Kind, d = reference, iso = false) {
  const ramp = kind === 'up' || kind === 'down'
  const a = kind === 'large' || kind === 'small' ? (-d.angle * PI) / 360 : 0
  const part = track(kind, d, [0, 0, kind === 'down' ? d.rise : 0], a)
  const camera = iso ? 'iso' : ramp ? 'side' : 'top'
  const width =
    Math.max(d.long, d.short, d.ramp, 2 * Math.max(d.large, d.small) * sin((d.angle * PI) / 360)) +
    d.width +
    8
  const box = bounds([part], camera, d, 6)
  box[0] -= (width - box[2]) / 2
  box[2] = width
  const height = Math.max(
    width * 0.4,
    d.rise + d.thickness + 12,
    iso ? width * 0.5 + d.rise + d.thickness : 0,
    d.width + Math.max(d.large, d.small) * (1 - cos((d.angle * PI) / 360)) + 12,
  )
  box[1] -= (height - box[3]) / 2
  box[3] = height
  return svg(box, paint(part, camera, 'placed', d))
}
export function railway(route: Route, view: View = {}, d = drawingDimensions(route)) {
  const bridge = hasBridge(route)
  const spans = spanCount(route)
  const { step, focus } = view
  const selected = view.camera ?? (bridgeStep(route, step) ? 'iso' : 'top')
  const camera: Projection = spans && selected === 'iso' ? 'deck' : selected
  const ts = layout(route, d).flat()
  const from = step === undefined ? ts.length : route.groups.slice(0, step).flat().length + (focus ?? 0)
  const to = step === undefined ? from : from + (focus === undefined ? route.groups[step].length : 1)
  const state = (i: number): State => (i < from ? 'placed' : i < to ? 'next' : 'empty')
  if (camera === 'side') {
    const half = d.width / 2
    const section: XY[] = [
      [-half, 0],
      [-16, 0],
      [-16, 3],
      [-10, 3],
      [-10, 0],
      [10, 0],
      [10, 3],
      [16, 3],
      [16, 0],
      [half, 0],
      [half, d.thickness],
      [-half, d.thickness],
    ]
    if (spans) {
      const half = (spans * d.long) / 2 + Math.min(d.ramp, 70)
      const space = d.rise - d.thickness
      let g = line(
        [
          [-half, d.thickness],
          [half, d.thickness],
        ],
        '#b7a185',
        2,
      )
      const size = spans === 3 ? 24 : spans === 2 ? 19 : 14
      for (const [i, t] of ts.entries()) {
        if (!isElevated(t)) continue
        if (t.end[2] > 0 && state(i) !== 'empty') {
          const x = t.end[0],
            r = pierRadius(d)
          g +=
            '<g data-support="joint">' +
            path(
              [
                [x - r, d.thickness],
                [x - r + 5, -space],
                [x + r - 5, -space],
                [x + r, d.thickness],
              ],
              '#63b6a5',
              '#215f5d',
              1.4,
            ) +
            '</g>'
        }
        g += paint(t, 'side', state(i), d)
      }
      for (const [i, hole] of openings(route, ts, d).entries()) {
        const x = hole.x
        g +=
          '<g data-opening="' +
          i +
          '">' +
          path(
            section.map(([u, v]): XY => [u + x, v]),
            '#efbd81',
            step === 0 ? blue : '#96501c',
            2,
          )
        g += line(
          [
            [x, -space + 3],
            [x, -3],
          ],
          blue,
          2,
          '4 4',
        )
        g +=
          '<text x="' +
          x +
          '" y="' +
          (d.thickness + size * 1.6) +
          '" text-anchor="middle" font-size="' +
          size +
          '" fill="#174692">' +
          (spans === 1 ? '桥下直道' : '第 ' + (spans - i) + ' 个洞') +
          '</text></g>'
      }
      g +=
        '<text x="0" y="' +
        (-d.rise - size * 0.8) +
        '" text-anchor="middle" font-size="' +
        size +
        '" fill="#654422">桥下净高约 ' +
        round(space) +
        ' mm</text>'
      return svg([-half, -d.rise - size * 2.6, half * 2, d.rise + d.thickness + size * 5.1], g)
    }
    const span = d.ramp
    let side = line(
      [
        [-span - 10, d.thickness],
        [span + 10, d.thickness],
      ],
      '#c8ac8f',
      1.3,
    )
    const x = ts[1].start[0]
    side += path(
      section.map(([u, v]): XY => [u + x, v]),
      '#efbd81',
      state(0) === 'next' || state(1) === 'next' ? blue : '#96501c',
      2,
    )
    side += ts.map((t, i) => (isElevated(t) ? paint(t, camera, state(i), d) : '')).join('')
    const space = d.rise - d.thickness
    side += line(
      [
        [x, -space + 3],
        [x, -3],
      ],
      blue,
      2,
      '4 4',
    )
    side += `<text x="6" y="${-space / 2 + 6}" font-size="12" fill="#174692">约 ${round(space)} mm</text>`
    // Keep the opening large enough to inspect on a phone. The ends of both ramps
    // remain visible in the other cameras.
    const halfView = Math.min(span + 22, 145)
    side += `<text x="0" y="${-d.rise - 12}" text-anchor="middle" font-size="12" fill="#654422">坡顶接缝</text><text x="0" y="${d.thickness + 17}" text-anchor="middle" font-size="12" fill="#654422">下层轨道</text>`
    return svg([-halfView, -d.rise - 36, 2 * halfView, d.rise + d.thickness + 72], side)
  }
  const order = ts.map((_, i) => i)
  if (camera === 'iso' || camera === 'deck') {
    const depth = (i: number) => {
      const [x, y] = ts[i].point(ts[i].length / 2)
      return camera === 'deck' ? 0.96 * y - 0.28 * x : y - x
    }
    order.sort((i, j) => depth(i) - depth(j))
  }
  // Draw the deck over the lower road in both projections. Before the climb
  // starts, keep the ghost of the bridge behind the lower track.
  const lower = camera === 'lower'
  if (bridge) {
    const priority = state(ts.findIndex(isElevated)) === 'empty' ? -1 : 1
    order.sort((i, j) => (Number(isElevated(ts[i])) - Number(isElevated(ts[j]))) * priority)
  }
  const closeUp = bridge && selected === 'iso' && step !== undefined && isElevated(ts[from])
  const box = bounds(
    closeUp ? ts.filter(isElevated) : ts,
    camera,
    d,
    step !== undefined ? (bridge ? 80 : 56) : 40,
  )
  let g = ''
  if ((!bridge || spans) && selected === 'iso' && ts.some(isElevated)) {
    for (const i of order) {
      const t = ts[i]
      if (state(i) === 'empty') continue
      const shadow = sample(20).map((f) => {
        const [x, y] = t.point(f * t.length)
        return project([x, y, -d.thickness], camera)
      })
      g += line(shadow, '#79593320', d.width)
    }
    if (!spans)
      for (const i of order) if (ts[i].end[2] > 0 && state(i) !== 'empty') g += support(ts[i], d, camera)
  }
  let piersDrawn = false
  for (const i of order) {
    if (camera === 'deck' && !piersDrawn && isElevated(ts[i])) {
      piersDrawn = true
      for (const j of order) if (ts[j].end[2] > 0 && state(j) !== 'empty') g += support(ts[j], d, camera)
    }
    if (lower && isElevated(ts[i])) continue
    g += `<g data-piece="${i}" data-state="${state(i)}">${paint(ts[i], camera, state(i), d)}</g>`
  }
  if (step === undefined && !lower) {
    // Direction markers follow the tangent of the actual path in the selected camera.
    // Show the lower road arrows on the near side so that they never cover the deck.
    const markers =
      route.type === 'crossing'
        ? [ts[0], ts[4], ts[9], ts[13]]
        : ts.filter((t, i) => {
            if (t.kind === 'up' || t.kind === 'down') return true
            return (
              spans &&
              i < route.groups[0].length &&
              (route.type === 'gourd' ? i === 0 : t.kind === 'long')
            )
          })
    for (const t of markers) {
      let at = t.length / 2
      if (spans && !isElevated(t)) {
        const inset = Math.min(36, t.length / 3)
        at = t.end[1] > t.start[1] ? t.length - inset : inset
      }
      const [x, y] = project(t.point(at), camera)
      const [u, v] = project(t.point(at + 1), camera)
      g += `<path transform="translate(${round(x)} ${round(y)}) rotate(${round((Math.atan2(v - y, u - x) * 180) / PI)}) scale(${bridge && !spans ? 1 : 0.76})" d="M26 0L-5 -21V-9H-28V9H-5V21Z" fill="#147369" stroke="white" stroke-width="3"/>`
    }
  }
  if (step !== undefined && (!lower || !isElevated(ts[from]))) {
    const piece = ts[from]
    const [x, y] = project(piece.point(piece.length * 0.5), camera)
    const [u, v] = project(piece.point(piece.length * 0.5 + 1), camera)
    const phi = Math.atan2(v - y, u - x) + PI / 2
    const scale = bridge && !closeUp ? 1.6 : 1
    g += `<g transform="translate(${round(x - 25 * cos(phi))} ${round(y - 25 * sin(phi))}) rotate(${round((phi * 180) / PI)}) scale(${scale})"><path d="M0 0L-21 -14V-6H-37V6H-21V14Z" stroke="white" stroke-width="2" fill="${blue}"/></g>`
  }
  return svg(box, g)
}
