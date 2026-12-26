import type { Piece, Work } from '../../src/types'
import { stepLayers } from '../../src/renderers/magnets'
import { move } from '../../src/renderers/motion'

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
const shares = (a: Polygon, b: Polygon) =>
  a.some((x, i) =>
    b.some(
      (y, j) =>
        (close(x, y) && close(next(a, i), next(b, j))) || (close(x, next(b, j)) && close(next(a, i), y)),
    ),
  )
const same = (a: Polygon, b: Polygon) =>
  a.length === b.length && a.every((x) => b.some((y) => close(x, y)))

// Separating axes for convex tiles. Coplanar pairs need in-plane axes;
// for different planes only count cuts through both interiors, not seams.
export function intersects(a: Polygon, b: Polygon) {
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

function visible(p: Polygon, front: Polygon[]) {
  const det = (a: V, b: V, q: V) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])
  const covers = front.map((f) => {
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
      total++
      if (!covers.some((test) => test(q))) clear++
    }
  return clear / total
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
    ball: ['path'],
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
    if (
      !Array.isArray(m.path) ||
      m.path.length < 2 ||
      m.path.some(
        (v, i) =>
          !Array.isArray(v) ||
          v.length !== 3 ||
          !v.every(Number.isFinite) ||
          (i > 0 && close(v, m.path[i - 1])),
      )
    )
      return bad('小球路径缺失、坐标无效或相邻点重合。')
    for (const [i, f] of w.pieces.entries()) {
      const segment = m.path.findIndex((v, j) => j > 0 && crossesFace(m.path[j - 1], v, f.p))
      if (segment > 0)
        send({
          code: 'ball-wall',
          level: 'review',
          step: f.step + 1,
          pieces: [i + 1],
          message: '球心路径第 ' + segment + ' 段碰到片面，请核对球道。',
        })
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
    if (
      frame.some((f) =>
        f.p.some(
          (v, j) => !v.every(Number.isFinite) || Math.abs(length(diff(v, next(f.p, j))) - 1) > eps,
        ),
      )
    )
      return bad('开合到 ' + i + '% 时边长或坐标无效。')
    if (frame.some((f, k) => f !== w.pieces[k] && !frame.some((g) => g !== f && shares(f.p, g.p))))
      return bad('开合到 ' + i + '% 时活动片脱离所有连接边。')
  }
}

export function geometry(w: Work, send: Send) {
  const pieces = w.pieces
  if (!Array.isArray(pieces) || !pieces.length || pieces.length > 1000)
    return send({ level: 'error', code: 'tiles', message: '磁力片总数应为 1 至 1000。' })
  const counts = w.steps.map(() => [0, 0])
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
      ![3, 4].includes(p.length) ||
      !p.every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite))
    ) {
      error('shape', '片型或顶点坐标无效。')
      continue
    }
    counts[f.step][4 - p.length]++
    if (p.some((x, j) => Math.abs(length(diff(x, next(p, j))) - 1) > eps))
      error('edge', '边长与单位片不符。')
    if (p.length === 4 && [0, 1].some((j) => Math.abs(length(diff(p[j], p[j + 2])) - Math.SQRT2) > eps))
      error('diagonal', '方片对角线不是 √2。')
  }
  const qty = (a: number[]) => a[0] + ' 方片、' + a[1] + ' 三角片'
  const total = [0, 0]
  counts.forEach((a, i) => {
    a.forEach((n, k) => (total[k] += n))
    if (!a.some(Boolean) || a.some((n, k) => n !== w.added?.[i]?.[k]))
      send({
        code: 'delta',
        level: 'error',
        step: i + 1,
        message: '按顶点重算新增 ' + qty(a) + '，请核对用量和步骤。',
      })
  })
  if (total.some((n, k) => n !== w.needs?.[k]))
    send({ code: 'total', level: 'error', message: '按顶点重算总量为 ' + qty(total) + '。' })
  if (invalid) return
  motion(w, send)
  const groups = pieces.map((_, i) => i)
  const head = (i: number): number => (groups[i] === i ? i : (groups[i] = head(groups[i])))
  const edgeUses = new Map<string, number[]>()
  const point = (p: V) => p.map((v) => Math.round(v / eps)).join(',')
  const key = (a: V, b: V) => [point(a), point(b)].sort().join('/')
  let previous = 0
  for (const [i, f] of pieces.entries()) {
    const { p, step } = f
    const warn = (code: string, message: string, ids = [i + 1]) =>
      send({ code, message, step: step + 1, pieces: ids, level: 'review' })
    let joined = false
    for (let j = 0; j < i; j++) {
      const q = pieces[j].p
      if (same(p, q))
        send({
          code: 'duplicate',
          level: 'error',
          message: '两片占据同一面。',
          step: step + 1,
          pieces: [j + 1, i + 1],
        })
      else if (intersects(p, q)) warn('cross', '两片内部疑似重叠或穿插，请看实际落点。', [j + 1, i + 1])
      if (shares(p, q)) {
        groups[head(i)] = head(j)
        joined = true
      }
    }
    if (i && !joined && pieces.slice(i + 1).some((g) => g.step === step && shares(p, g.p)))
      warn('placement', '放这片时还没有共边，同一步稍后才接上。请核对逐片顺序。')
    const z = Math.min(...p.map((v) => v[2]))
    const base = p.filter((v, j) => Math.abs(v[2] - z) < eps && Math.abs(next(p, j)[2] - z) < eps)
    const supported = base.some((v) => edgeUses.has(key(v, next(p, p.indexOf(v)))))
    if (z > eps && !supported) warn('support', '最低边离开桌面且未与先前的片共边，请核对支撑或手扶位置。')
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
            ' 组未整边连接的部件。' +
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
