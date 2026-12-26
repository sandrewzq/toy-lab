// All distances are millimetres between mating faces. A plug never adds track length.
export const materials = ['长直', '短直', '大弯', '小弯', '坡轨']
export const kinds = ['long', 'short', 'large', 'small', 'up', 'down', 'largeLeft', 'smallLeft'] as const
export type Kind = (typeof kinds)[number]
export const routeNames = {
  crossing: '立体跨线桥',
  peanut: '花生环线',
  flower: '四叶花环',
  hill: '翻山环线',
  hairpin: '空中回头弯',
  corner: '高架转角',
  station: '山顶车站',
  peaks: '双峰环线',
  butterfly: '蝴蝶单孔桥',
  gourd: '葫芦单孔桥',
  twin: '双孔回转桥',
  triple: '三孔蛇形桥',
}
export type Route = { type: keyof typeof routeNames; groups: Kind[][] }
export type Point = [number, number, number]
export const reference = {
  long: 216,
  short: 108,
  large: 202,
  small: 110,
  angle: 45,
  ramp: 216,
  rise: 64,
  thickness: 12,
  width: 40,
}
export type Dimensions = typeof reference
export const material = (kind: Kind) =>
  kind === 'largeLeft' ? 2 : kind === 'smallLeft' ? 3 : Math.min(4, kinds.indexOf(kind))
export function counts(group: Kind[]) {
  const result = materials.map(() => 0)
  for (const kind of group) result[material(kind)]++
  return result
}
const { sin, cos, PI } = Math
export function track(kind: Kind, d: Dimensions, start: Point, heading: number) {
  const [x, y, z] = start
  const radius = material(kind) === 2 ? d.large : material(kind) === 3 ? d.small : 0
  const turn = radius ? ((d.angle * PI) / 180) * (kind.endsWith('Left') ? -1 : 1) : 0
  const length = radius ? radius * Math.abs(turn) : kind === 'long' || kind === 'short' ? d[kind] : d.ramp
  const signedRadius = Math.sign(turn) * radius
  const rise = kind === 'up' ? d.rise : kind === 'down' ? -d.rise : 0
  function point(s: number, offset = 0): Point {
    const t = Math.max(0, Math.min(1, s / length))
    const a = heading + turn * t
    const extension = s - length * t
    const u = radius ? signedRadius * (sin(a) - sin(heading)) + extension * cos(a) : s * cos(a)
    const v = radius ? signedRadius * (cos(heading) - cos(a)) + extension * sin(a) : s * sin(a)
    return [x + u - offset * sin(a), y + v + offset * cos(a), z + rise * t * t * (3 - 2 * t)]
  }
  return { kind, start, heading, point, length, end: point(length), exit: heading + turn }
}
export type Track = ReturnType<typeof track>
function chain(kinds: Kind[], d: Dimensions, start: Point, heading: number) {
  return kinds.map((kind) => {
    const part = track(kind, d, start, heading)
    start = part.end
    heading = part.exit
    return part
  })
}
// A matched figure-eight kit requires R = straight length = horizontal ramp run.
// Keep the documented 202 mm reference radius for the measurement form.
export const matchedKit = { ...reference, large: reference.long }
// These bridges use a level span above each ground straight. Use matched radii
// for the tutorial, but keep the original measurements in the fit calculator.
const spans = { butterfly: 1, gourd: 1, twin: 2, triple: 3 } as const
export function spanCount(route: Route) {
  return route.type in spans ? spans[route.type as keyof typeof spans] : 0
}
export function hasBridge(route: Route) {
  return route.type === 'crossing' || spanCount(route) > 0
}
export const bridgeKit = { ...matchedKit, small: reference.long / 2 }
export function drawingDimensions(route: Route) {
  if (spanCount(route)) return bridgeKit
  return route.type === 'crossing' ? matchedKit : reference
}
export function layout(route: Route, d = drawingDimensions(route)) {
  const pieces = route.groups.flat()
  // Lay the lower road first, starting under the rightmost span and heading north.
  const n = spanCount(route)
  if (n)
    return [
      chain(
        pieces,
        d,
        [((n - 1) * d.long) / 2, route.type === 'gourd' ? d.short : d.long / 2, 0],
        -PI / 2,
      ),
    ]
  if (route.type === 'crossing') return [chain(pieces, d, [0, d.long, 0], -PI / 2)]
  // Orient the lobes horizontally and show the whole climb in profile in the isometric view.
  const heading: Partial<Record<Route['type'], number>> = {
    peanut: -PI / 4,
    flower: PI / 8,
    hill: PI / 4,
    hairpin: PI / 12,
    corner: 0,
    station: PI / 4,
    peaks: PI / 5,
  }
  return [chain(pieces, d, [0, 0, 0], heading[route.type] ?? 0)]
}
export function isElevated(t: Track) {
  return t.start[2] > 0 || t.end[2] > 0
}
export function hasSlopes(route: Route) {
  return route.groups.some((group) => group.includes('up'))
}
export function bridgeStep(route: Route, step?: number) {
  if (!hasSlopes(route)) return false
  if (!hasBridge(route)) return true
  return (
    step === undefined || step < 0 || step >= route.groups.length || route.groups[step].includes('up')
  )
}
export function closure(path: Track[]) {
  const first = path[0],
    last = path[path.length - 1]
  const angle = last.exit - first.heading
  return {
    gap: Math.hypot(...last.end.map((v, i) => v - first.start[i])),
    angle: Math.abs((Math.atan2(sin(angle), cos(angle)) * 180) / PI),
  }
}
// All recipes run socket to plug. Left bends use the same reversible stock.
// Restrict their allowed topology before deriving coordinates, including the slope signs.
const smallBends = (n: number): Kind[] => Array(n).fill('small')
// The two wider outer bends keep the opposite tracks clear at the narrow waist.
const lobe = (): Kind[] => ['small', 'small', 'large', 'large', 'small', 'small']
// A 270° return made of four broad and two tight curves moves 3 half-lengths
// sideways and one half-length forward. The right return reverses the order.
const returnBends = (left: boolean): Kind[] =>
  left
    ? ['largeLeft', 'largeLeft', 'largeLeft', 'largeLeft', 'smallLeft', 'smallLeft']
    : ['large', 'large', 'large', 'large', 'small', 'small']
function viaduct(type: keyof typeof spans): Route {
  const n = spans[type]
  const deck: Kind[] = ['up', ...Array(n).fill('long'), 'down']
  if (type === 'gourd')
    return {
      type,
      groups: [
        ['short', 'long'],
        ['largeLeft', 'largeLeft', 'short', 'largeLeft', 'largeLeft', 'largeLeft', 'largeLeft'],
        deck,
        ['small', 'small', 'small', 'small', 'long', 'small', 'small'],
      ],
    }
  const lower: Kind[] = ['long']
  if (n >= 2) lower.push(...Array(4).fill('smallLeft'), 'long')
  if (n === 3) lower.push(...smallBends(4), 'long')
  return { type, groups: [lower, returnBends(n !== 2), deck, returnBends(false).reverse()] }
}
export const routes: Record<Route['type'], Route> = {
  crossing: {
    type: 'crossing',
    groups: [['long', 'long'], Array(6).fill('largeLeft'), ['up', 'down'], Array(6).fill('large')],
  },
  peanut: {
    type: 'peanut',
    groups: [lobe(), ['largeLeft', 'largeLeft'], lobe(), ['largeLeft', 'largeLeft']],
  },
  flower: { type: 'flower', groups: Array.from({ length: 4 }, () => [...smallBends(3), 'largeLeft']) },
  hill: { type: 'hill', groups: [['up', 'down'], smallBends(4), ['long', 'long'], smallBends(4)] },
  hairpin: { type: 'hairpin', groups: [['up'], smallBends(4), ['down'], smallBends(4)] },
  corner: {
    type: 'corner',
    groups: [
      ['up', 'large', 'large'],
      ['down', 'small', 'small'],
      ['long', 'large', 'large'],
      ['long', 'small', 'small'],
    ],
  },
  station: {
    type: 'station',
    groups: [
      ['up', 'long', 'down'],
      ['small', 'small', 'short', 'small', 'small'],
      ['long', 'long', 'long'],
      ['small', 'small', 'short', 'small', 'small'],
    ],
  },
  peaks: {
    type: 'peaks',
    groups: [['up', 'down'], Array(4).fill('large'), ['up', 'down'], Array(4).fill('large')],
  },
  butterfly: viaduct('butterfly'),
  gourd: viaduct('gourd'),
  twin: viaduct('twin'),
  triple: viaduct('triple'),
}
// Look at the actual projected joints, since a loop can close with an off-centre pier.
export const pierRadius = (d: Dimensions) => d.width * 0.42 + 4
export function openings(route: Route, path: Track[], d: Dimensions) {
  if (!spanCount(route)) return []
  const ground = path
    .slice(0, route.groups[0].length)
    .filter((t) => t.kind === 'long')
    .reverse()
  const deck = path.filter((t) => t.kind === 'long' && isElevated(t))
  return deck.map((t, i) => {
    const [x, y] = t.point(t.length / 2)
    const road = ground[i]
    const [u, v] = road.start
    const offset = (x - u) * cos(road.heading) + (y - v) * sin(road.heading)
    const [cx, cy] = road.point(Math.max(0, Math.min(offset, road.length)))
    const aligned =
      Math.hypot(x - cx, y - cy) < 1e-6 &&
      Math.abs(sin(t.heading)) < 1e-6 &&
      Math.abs(cos(road.heading)) < 1e-6
    const gap = 2 * (Math.min(Math.abs(t.start[0] - cx), Math.abs(t.end[0] - cx)) - pierRadius(d))
    return { x: cx, y: cy, aligned, gap }
  })
}
export function validateRoute(route: Route | undefined, added: number[][], flat: boolean) {
  if (
    !route ||
    !Object.prototype.hasOwnProperty.call(routes, route.type) ||
    flat === hasSlopes(routes[route.type]) ||
    JSON.stringify(route.groups) !== JSON.stringify(routes[route.type].groups) ||
    JSON.stringify(route.groups.map(counts)) !== JSON.stringify(added)
  )
    throw Error('轨道分段、坡向或用量错误')
  const [path] = layout(route)
  const { gap, angle } = closure(path)
  if (gap > 1e-6 || angle > 1e-6) throw Error('环线未闭合')
  if (!flat) {
    const d = drawingDimensions(route)
    const summit = path.find((t) => t.kind === 'up')
    if (!summit || d.rise <= d.thickness || path.some((t) => t.end[2] !== 0 && t.end[2] !== d.rise))
      throw Error('坡轨必须在地面和同一层高架之间衔接')
    if (spanCount(route)) {
      const holes = openings(route, path, d)
      if (holes.length !== spanCount(route) || holes.some((h) => !h.aligned || h.gap <= d.width))
        throw Error('桥洞与下层轨道不对齐或桥墩挡路')
    }
    if (route.type === 'crossing' && Math.hypot(...summit.end.slice(0, 2)) > 1e-6)
      throw Error('坡顶没有对准桥下接缝')
  }
}

export type Joint = 'plug' | 'socket' | ''
export type Measurements = Partial<
  Dimensions & {
    trainHeight: number
    trainWidth: number
    opening: number
    clearance: number
  }
> & { left?: Joint; right?: Joint }
export function measure(
  values: Measurements,
  route: Route = routes.peanut,
  bridgeRoute: Route = routes.crossing,
) {
  const d = { ...reference }
  for (const key of Object.keys(d) as (keyof Dimensions)[]) {
    const n = values[key]
    if (n !== undefined) d[key] = n
  }
  const path = layout(route, d)[0]
  const { gap, angle } = closure(path)
  const [crossing] = layout(bridgeRoute, d)
  const holes = openings(bridgeRoute, crossing, d)
  const bridge = closure(crossing)
  const space = values.clearance ?? d.rise - d.thickness
  return {
    d,
    gap,
    angle,
    space,
    bridge,
    holes,
    matched: holes.length
      ? d.angle === 45 && holes.every((h) => h.aligned && h.gap > d.width)
      : d.angle === 45 && d.large === d.long && d.ramp === d.long,
    vertical: values.trainHeight == null ? null : space - values.trainHeight,
    lateral:
      values.trainWidth == null || values.opening == null ? null : values.opening - values.trainWidth,
    joints:
      values.left === 'socket' || values.right === 'plug'
        ? '反接'
        : values.left && values.right
          ? '匹配'
          : '待核对',
  }
}

// A split inventory replaces the combined fifth quantity with one count per slope end.
export const splitMaterials = [...materials.slice(0, 4), '上坡', '下坡']
export function inventoryNeeds(needs: number[], split: boolean) {
  return split ? [...needs.slice(0, 4), needs[4] / 2, needs[4] / 2] : needs
}
