import type { Piece, Work } from '../../src/types'
import { stepLayers } from '../../src/renderers/magnets'
import { move } from '../../src/renderers/motion'
import {
  congruent,
  convex2D,
  magnetShapes,
  pieceShape,
  pointInPolygon2D,
  shapeDef,
  shapeIndex,
  shapeNames,
} from '../../src/shapes'

export interface Finding {
  code: string
  level: 'error' | 'review' | 'physical'
  message: string
  step?: number
  pieces?: number[]
  angle?: number
}
export type Send = (issue: Finding) => void
type V = number[]
type Polygon = V[]
const eps = 1e-6
const diff = (a: V, b: V) => a.map((x, i) => x - b[i])
const dot = (a: V, b: V) => a.reduce((s, x, i) => s + x * b[i], 0)
const cross = ([a, b, c]: V, [x, y, z]: V) => [b * z - c * y, c * x - a * z, a * y - b * x]
const length = (v: V) => Math.hypot(...v)
const close = (a: V, b: V) => length(diff(a, b)) <= eps
const next = (p: Polygon, i: number) => p[(i + 1) % p.length]
const normal = (p: Polygon) => cross(diff(p[1], p[0]), diff(p[2], p[0]))
const range = (p: Polygon, axis: V) => {
  const t = p.map((x) => dot(x, axis))
  return [Math.min(...t), Math.max(...t)]
}
function edgesOverlap(a0: V, a1: V, b0: V, b1: V) {
  const u = diff(a1, a0),
    v = diff(b1, b0),
    lu = length(u),
    lv = length(v)
  if (lu <= eps || lv <= eps) return false
  if (length(cross(u, v)) > 1e-4 * lu * lv) return false
  const d = diff(b0, a0),
    dir = u.map((x) => x / lu)
  if (length(cross(d, dir)) > 1e-4) return false
  const t0 = dot(d, dir),
    t1 = t0 + dot(v, dir)
  return Math.min(lu, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) > 1e-5
}
const shares = (a: Polygon, b: Polygon) =>
  a.some((x, i) => b.some((y, j) => edgesOverlap(x, next(a, i), y, next(b, j))))
// p describes the magnetic surface, not the perimeter of an ordinary tile.
// Test in the deck's own basis so rotated and mirrored bases work as well.
function onDeck(deck: Polygon, tile: Polygon) {
  const axes = [diff(deck[1], deck[0]), diff(deck[3], deck[0])]
  return tile.every((v) => {
    const delta = diff(v, deck[0])
    return (
      Math.abs(delta[2]) < eps &&
      axes.every((axis) => {
        const t = dot(delta, axis) / dot(axis, axis)
        return t >= -eps && t <= 1 + eps
      })
    )
  })
}
function connected(a: Piece, b: Piece) {
  if (a.shape === 'car') return b.shape !== 'car' && onDeck(a.p, b.p)
  if (b.shape === 'car') return onDeck(b.p, a.p)
  return shares(a.p, b.p)
}
const same = (a: Polygon, b: Polygon) =>
  a.length === b.length && a.every((x) => b.some((y) => close(x, y)))

// Separating axes for convex tiles. Coplanar pairs need in-plane axes;
// for different planes only count cuts through both interiors, not seams.
function convexIntersects(a: Polygon, b: Polygon) {
  const n = normal(a),
    m = normal(b)
  const separated = (v: V) => {
    const [lo, hi] = range(a, v),
      [l, h] = range(b, v)
    return hi <= l + eps || h <= lo + eps
  }
  const edges = (p: Polygon) => p.map((v, i) => diff(next(p, i), v))
  if (length(cross(n, m)) < eps) {
    return (
      Math.abs(dot(n, diff(a[0], b[0]))) < eps &&
      ![...edges(a), ...edges(b)].some((v) => separated(cross(n, v)))
    )
  }
  if (separated(n) || separated(m)) return false
  return !edges(a).some((x) =>
    edges(b).some((y) => {
      const v = cross(x, y)
      return length(v) > eps && separated(v)
    }),
  )
}
function convex3D(poly: Polygon) {
  const n = normal(poly)
  if (length(n) <= eps) return false
  let sign = 0
  for (let i = 0; i < poly.length; i++) {
    const v = cross(
      diff(poly[(i + 1) % poly.length], poly[i]),
      diff(poly[(i + 2) % poly.length], poly[(i + 1) % poly.length]),
    )
    const d = dot(v, n)
    if (Math.abs(d) <= eps * length(v) * length(n)) continue
    if (!sign) sign = Math.sign(d)
    else if (Math.sign(d) !== sign) return false
  }
  return sign !== 0
}
function triangulate3D(poly: Polygon): Polygon[] {
  if (poly.length <= 3) return poly.length === 3 ? [poly] : []
  if (convex3D(poly)) return [poly]
  const n = normal(poly)
  const drop = n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)))
  const axes = [0, 1, 2].filter((i) => i !== drop)
  const pts = poly.map((p, i) => ({ p, q: axes.map((a) => p[a]), i }))
  const det2 = (a: V, b: V, c: V) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  let sign = 0
  for (let i = 0; i < pts.length; i++) {
    const d = det2(pts[i].q, pts[(i + 1) % pts.length].q, pts[(i + 2) % pts.length].q)
    if (Math.abs(d) > eps) {
      sign = Math.sign(d)
      break
    }
  }
  const inside = (q: V, a: V, b: V, c: V) => {
    const d1 = det2(a, b, q),
      d2 = det2(b, c, q),
      d3 = det2(c, a, q)
    return !((d1 < -eps || d2 < -eps || d3 < -eps) && (d1 > eps || d2 > eps || d3 > eps))
  }
  const tris: Polygon[] = []
  let guard = 0
  while (pts.length > 3 && guard++ < poly.length * poly.length) {
    let clipped = false
    for (let i = 0; i < pts.length; i++) {
      const prev = (i + pts.length - 1) % pts.length,
        nextI = (i + 1) % pts.length
      const a = pts[prev],
        b = pts[i],
        c = pts[nextI]
      if (Math.sign(det2(a.q, b.q, c.q)) !== sign) continue
      if (pts.some((x, j) => j !== prev && j !== i && j !== nextI && inside(x.q, a.q, b.q, c.q))) continue
      tris.push([a.p, b.p, c.p])
      pts.splice(i, 1)
      clipped = true
      break
    }
    if (!clipped) break
  }
  if (pts.length === 3) tris.push(pts.map((x) => x.p))
  return tris
}
export function intersects(a: Polygon, b: Polygon) {
  if (convex3D(a) && convex3D(b)) return convexIntersects(a, b)
  const left = convex3D(a) ? [a] : triangulate3D(a),
    right = convex3D(b) ? [b] : triangulate3D(b)
  return left.some((x) => right.some((y) => convexIntersects(x, y)))
}

function visible(p: Polygon, front: Polygon[]) {
  const det = (a: V, b: V, q: V) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])
  const concave = !convex2D(p)
  const covers = front.map((f) => {
    if (!convex2D(f)) return (q: V) => pointInPolygon2D(f, q)
    const sign = Math.sign(det(f[0], f[1], f[2]))
    return (q: V) => f.every((v, i) => sign * det(v, next(f, i), q) >= -eps)
  })
  let total = 0,
    clear = 0
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 20; j++) {
      const x = (i + 0.37) / 20,
        y = (j + 0.49) / 20
      if (p.length === 3 && x + y > 1) continue
      const q = p[0].map((c, k) => c + x * (p[1][k] - c) + y * (p.at(-1)![k] - c))
      if (concave && !pointInPolygon2D(p, q)) continue
      total++
      if (!covers.some((test) => test(q))) clear++
    }
  return total ? clear / total : 0
}

function visibility(w: Work, step: number, send: Send) {
  const views = new Map<number, ReturnType<typeof stepLayers>>()
  const score = (p: Polygon, angle: number) => {
    if (!views.has(angle)) views.set(angle, stepLayers(w, step, angle))
    const layers = views.get(angle)!
    const i = layers.findIndex((f) => f.p === p)
    return i < 0
      ? 0
      : visible(
          layers[i].v,
          layers.slice(i + 1).map((f) => f.v),
        )
  }
  w.pieces.forEach((f, i) => {
    if (f.step !== step) return
    const initial = score(f.p, 0)
    if (initial > 0.1) return
    let best = initial,
      angle = 0
    if (!w.flat)
      for (const a of [90, 180, 270]) {
        const value = score(f.p, a)
        if (value > best) {
          best = value
          angle = a
        }
      }
    const advice =
      best > 0.1 ? '转 ' + angle + '° 约可见 ' + Math.round(best * 100) + '%。' : '请用逐片看核对落点。'
    send({
      code: 'hidden',
      level: 'review',
      step: step + 1,
      pieces: [i + 1],
      angle,
      message: '默认视角约可见 ' + Math.round(initial * 100) + '%。' + advice,
    })
  })
}

// Intersect the centre line with the interior of a convex tile. Paths along
// an edge or within a plane still require a physical clearance check.
function crossesFace(a: V, b: V, p: Polygon) {
  const n = normal(p),
    start = dot(diff(a, p[0]), n),
    end = dot(diff(b, p[0]), n)
  if (Math.abs(start - end) < eps || start * end > 0) return false
  const t = start / (start - end)
  const q = a.map((x, i) => x + (b[i] - x) * t)
  return p.every((v, i) => dot(cross(diff(next(p, i), v), diff(q, v)), n) > eps)
}

function motion(w: Work, send: Send) {
  const m = w.motion
  if (!m) return
  const bad = (message: string) => send({ code: 'motion', level: 'error', message })
  const keys = {
    hinge: ['count', 'max'],
    bridge: ['max'],
    accordion: ['start', 'range'],
    ball: ['path', 'secondPath', 'marker'],
  }[m.kind]
  if (
    !Array.isArray(keys) ||
    Object.keys(m).some((k) => !['from', 'to', 'pose', 'kind', ...keys].includes(k)) ||
    !Number.isFinite(m.pose) ||
    m.pose < 0 ||
    m.pose > 1
  )
    return bad('机关参数或默认位置无效。')
  if (m.kind === 'ball') {
    if (m.marker !== undefined && m.marker !== 'train') return bad('未知路径标记。')
    const paths = m.secondPath === undefined ? [m.path] : [m.path, m.secondPath]
    for (const [lane, path] of paths.entries()) {
      if (
        !Array.isArray(path) ||
        path.length < 2 ||
        path.some(
          (v, i) =>
            !Array.isArray(v) ||
            v.length !== 3 ||
            !v.every(Number.isFinite) ||
            (i > 0 && close(v, path[i - 1])),
        )
      )
        return bad('小球路径缺失、坐标无效或相邻点重合。')
      for (const [i, f] of w.pieces.entries()) {
        const segment = path.findIndex((v, j) => j > 0 && crossesFace(path[j - 1], v, f.p))
        if (segment > 0)
          send({
            code: 'ball-wall',
            level: 'review',
            step: f.step + 1,
            pieces: [i + 1],
            message: '第 ' + (lane + 1) + ' 条球心路径第 ' + segment + ' 段碰到片面，请核对球道。',
          })
      }
    }
    return
  }
  if (m.kind === 'accordion') {
    if (
      !Number.isFinite(m.start) ||
      !Number.isFinite(m.range) ||
      !m.range ||
      Math.max(Math.abs(m.start), Math.abs(m.start + m.range)) >= 90
    )
      return bad('折角范围无效。')
  } else if (
    !Number.isFinite(m.max) ||
    m.max <= 0 ||
    m.max > Math.PI ||
    (m.kind === 'hinge' && (!Number.isInteger(m.count) || m.count < 1 || m.count > w.pieces.length))
  )
    return bad('开合角度或活动片数无效。')
  const posed = move(w.pieces, m, m.pose)
  for (const [i, f] of posed.entries()) {
    if (!same(f.p, w.pieces[i].p))
      send({
        level: 'error',
        code: 'pose',
        step: f.step + 1,
        pieces: [i + 1],
        message: '机关默认姿态与教程中的片位不一致。',
      })
  }
  for (let i = 0; i <= 100; i++) {
    const frame = move(w.pieces, m, i / 100)
    // Rigid transforms must preserve every tile, including non-unit deck and fence edges.
    if (
      frame.some((f) => {
        const shape = pieceShape(f)
        return (
          !shape || !f.p.every((v) => v.every(Number.isFinite)) || !congruent(f.p, shapeDef(shape), eps)
        )
      })
    )
      return bad('开合到 ' + i + '% 时片型或坐标无效。')
    if (frame.some((f, k) => f !== w.pieces[k] && !frame.some((g) => g !== f && connected(f, g))))
      return bad('开合到 ' + i + '% 时活动片脱离所有连接边。')
  }
}

export function geometry(w: Work, send: Send) {
  const pieces = w.pieces
  if (!Array.isArray(pieces) || !pieces.length || pieces.length > 1000)
    return send({ level: 'error', code: 'tiles', message: '磁力片总数应为 1 至 1000。' })
  const counts = w.steps.map(() => Array(magnetShapes.length).fill(0))
  let invalid = false
  for (const [i, f] of pieces.entries()) {
    const p = f?.p
    const error = (code: string, message: string) => {
      invalid = true
      send({
        code,
        level: 'error',
        message,
        pieces: [i + 1],
        step: Number.isInteger(f?.step) ? f.step + 1 : undefined,
      })
    }
    if (!Number.isInteger(f?.step) || !counts[f.step]) {
      error('step', '零件指向不存在的步骤。')
      continue
    }
    if (i && pieces[i - 1]?.step > f.step) error('order', '零件未按步骤排列。')
    if (
      !Array.isArray(p) ||
      !p.every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite))
    ) {
      error('shape', '片型或顶点坐标无效。')
      continue
    }
    const shape = pieceShape(f)
    const def = shape ? shapeDef(shape) : undefined
    if (!shape || !def || p.length !== def.vertexCount) {
      error('shape', '片型或顶点坐标无效。')
      continue
    }
    counts[f.step][shapeIndex(shape)]++
    if (shape === 'car' && (w.flat || p.some((v) => Math.abs(v[2] - p[0][2]) > eps)))
      error('deck', '小车底盘需水平放在立体作品中。')
    if (shape === 'square' || shape === 'tri') {
      if (p.some((x, j) => Math.abs(length(diff(x, next(p, j))) - 1) > eps))
        error('edge', '边长与单位片不符。')
      if (p.length === 4 && [0, 1].some((j) => Math.abs(length(diff(p[j], p[j + 2])) - Math.SQRT2) > eps))
        error('diagonal', '方片对角线不是 √2。')
    } else if (!congruent(p, def)) {
      error('shape', '片型、边长或角度与标准' + shapeNames[shape] + '不符。')
    }
  }
  const qty = (a: number[]) =>
    magnetShapes
      .map((shape, k) => (a[k] ? shapeNames[shape] + ' ' + a[k] + '片' : ''))
      .filter(Boolean)
      .join('、') || '0 片'
  const total = Array(magnetShapes.length).fill(0)
  counts.forEach((a, i) => {
    a.forEach((n, k) => (total[k] += n))
    if (!a.some(Boolean) || a.some((n, k) => n !== (w.added?.[i]?.[k] ?? 0)))
      send({
        code: 'delta',
        level: 'error',
        step: i + 1,
        message: '按顶点重算新增 ' + qty(a) + '，请核对用量和步骤。',
      })
  })
  if (total.some((n, k) => n !== (w.needs?.[k] ?? 0)))
    send({ code: 'total', level: 'error', message: '按顶点重算总量为 ' + qty(total) + '。' })
  if (invalid) return
  motion(w, send)
  const groups = pieces.map((_, i) => i)
  const head = (i: number): number => (groups[i] === i ? i : (groups[i] = head(groups[i])))
  const edgeUses = new Map<string, number[]>()
  const point = (p: V) => p.map((v) => Math.round(v / eps)).join(',')
  const key = (a: V, b: V) => [point(a), point(b)].sort().join('/')
  // A folded pair of triangular faces can be fitted together into a notch.
  // Check both outside seams against the existing bowl before accepting the fold.
  function foldedPair(i: number, low: V) {
    const { step, p } = pieces[i]
    const other = pieces[i + 1]
    if (
      pieces[i - 1]?.step === step ||
      other?.step !== step ||
      pieces[i + 2]?.step === step ||
      other.p.length !== 3
    )
      return false
    const q = other.p
    if (!q.some((v) => close(v, low)) || length(cross(normal(p), normal(q))) < eps) return false
    const ridge = p.find((v) => !close(v, low) && q.some((u) => close(u, v)))
    if (!ridge) return false
    return [p, q].every((face) => {
      const end = face.find((v) => !close(v, low) && !close(v, ridge))
      return end && end[2] > low[2] + eps && end[2] < ridge[2] - eps && edgeUses.has(key(low, end))
    })
  }
  const back = Math.max(...pieces.flatMap((f) => f.p.map((v) => v[1])))
  let previous = 0
  for (const [i, f] of pieces.entries()) {
    const { p, step } = f
    const warn = (code: string, message: string, ids = [i + 1]) =>
      send({ code, message, step: step + 1, pieces: ids, level: 'review' })
    let joined = false,
      seated = false
    for (let j = 0; j < i; j++) {
      const q = pieces[j].p
      const attached = connected(f, pieces[j])
      if (attached) {
        groups[head(i)] = head(j)
        joined = true
        if (pieces[j].shape === 'car') seated = true
        if (pieces[j].shape === 'car' || f.shape === 'car') continue
      }
      if (same(p, q))
        send({
          code: 'duplicate',
          level: 'error',
          message: '两片占据同一面。',
          step: step + 1,
          pieces: [j + 1, i + 1],
        })
      else if (intersects(p, q)) warn('cross', '两片内部疑似重叠或穿插，请看实际落点。', [j + 1, i + 1])
    }
    if (i && !joined && pieces.slice(i + 1).some((g) => g.step === step && connected(f, g)))
      warn('placement', '放这片时还没有共边，同一步稍后才接上。请核对逐片顺序。')
    const onBack = step < (w.onBackSteps ?? 0)
    const height = (v: V) => (onBack ? back - v[1] : v[2])
    const z = Math.min(...p.map(height))
    const base: [V, V][] = []
    for (let j = 0; j < p.length; j++)
      if (Math.abs(height(p[j]) - z) < eps && Math.abs(height(next(p, j)) - z) < eps)
        base.push([p[j], next(p, j)])
    const earlier: [V, V][] = []
    for (let j = 0; j < i; j++)
      if (pieces[j].shape !== 'car')
        for (let k = 0; k < pieces[j].p.length; k++) earlier.push([pieces[j].p[k], next(pieces[j].p, k)])
    // An inverted triangle or diamond has no horizontal bottom edge. Both sloping
    // edges must already be engaged all the way to the lowest vertex.
    const wedged =
      (p.length === 3 || pieceShape(f) === 'square') &&
      !base.length &&
      p.every(
        (v, k) => Math.min(height(v), height(next(p, k))) > z + eps || edgeUses.has(key(v, next(p, k))),
      )
    // A lintel above an opening needs full joins on both upright edges.
    const lintel =
      !onBack &&
      pieceShape(f) === 'rect' &&
      base.length === 1 &&
      p.filter((v, k) => {
        const b = next(p, k)
        return (
          Math.abs(v[2] - b[2]) > eps &&
          Math.hypot(v[0] - b[0], v[1] - b[1]) < eps &&
          edgeUses.has(key(v, b))
        )
      }).length === 2
    const supported =
      lintel ||
      wedged ||
      (!onBack &&
        p.length === 3 &&
        !base.length &&
        foldedPair(
          i,
          p.find((v) => height(v) === z)!,
        )) ||
      seated ||
      f.shape === 'car' ||
      base.some(([a, b]) => edgeUses.has(key(a, b)) || earlier.some(([c, d]) => edgesOverlap(a, b, c, d)))
    if (z > eps && !supported) warn('support', '最低边离开桌面且未与先前的片共边，请核对支撑或手扶位置。')
    if (f.shape !== 'car')
      for (const [j, v] of p.entries()) {
        const k = key(v, next(p, j)),
          uses = edgeUses.get(k) ?? []
        uses.push(i + 1)
        edgeUses.set(k, uses)
      }
    if (pieces[i + 1]?.step === step) continue
    const roots = new Set(groups.slice(0, i + 1).map((_, k) => head(k)))
    if (roots.size > 1) {
      const final = i === pieces.length - 1
      if (final || previous !== roots.size)
        send({
          code: final ? 'disconnected' : 'groups',
          level: final ? 'error' : 'review',
          message:
            (final ? '成品' : '本步结束时') +
            '有 ' +
            roots.size +
            ' 组未连接的部件。' +
            (final ? '' : '确认是否需要分开搭。'),
          step: step + 1,
          pieces: [...roots].map((n) => n + 1),
        })
    }
    previous = roots.size
    visibility(w, step, send)
  }
  for (const uses of edgeUses.values())
    if (uses.length >= 3)
      send({
        code: 'joint',
        level: 'physical',
        step: pieces[uses.at(-1)! - 1].step + 1,
        pieces: uses,
        message: uses.length + ' 片共边，请实搭检查包边厚度和吸合。',
      })
}
