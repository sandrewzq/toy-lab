import type { Pack, Card, Work, Catalog } from './types'
import { sum, validId } from './types'

function check(test: unknown, field: string): asserts test {
  if (!test) throw Error('内容包无效 · ' + field)
}
const str = (s: unknown) => typeof s === 'string' && s.length > 0
const qty = (n: number) => Number.isSafeInteger(n) && n >= 0
const pt = (v: number[]) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
const colors = new Set('green ice indigo red rose orange sun aqua blue purple'.split(' '))
const marks = new Set('eye arc beak nose face left right bird smile wheel port petal'.split(' '))
function mark(v: unknown[]) {
  check(
    Array.isArray(v) &&
      [3, 4].includes(v.length) &&
      marks.has(String(v[0])) &&
      v.slice(1).every(Number.isFinite),
    '图案',
  )
}
export function validatePack(p: Pack) {
  check(
    p.schema === 1 && validId(p.id) && str(p.name) && str(p.title) && str(p.version) && str(p.unit),
    '基本信息',
  )
  check(p.renderer === 'pictures' || p.renderer === 'magnets', '绘图方式')
  for (const a of [p.order, p.series, p.materials])
    check(Array.isArray(a) && a.length && a.every(str) && new Set(a).size === a.length, '重复或空列表')
  check(p.order.every(validId) && p.order.includes(p.featured), '作品编号或推荐')
  if (p.legacySteps !== undefined) {
    check(
      p.legacySteps && typeof p.legacySteps === 'object' && !Array.isArray(p.legacySteps),
      '进度映射表',
    )
    for (const [id, map] of Object.entries(p.legacySteps)) {
      check(
        p.order.includes(id) &&
          Array.isArray(map) &&
          map.length > 0 &&
          map.length < 99 &&
          map[0] === 0 &&
          map.every((n, i) => qty(n) && (!i || n >= map[i - 1])),
        '进度映射 ' + id,
      )
    }
  }
  check(p.renderer !== 'magnets' || p.materials.length === 2, '磁力片材料')
}
function common(p: Pack, b: Omit<Card, 'length' | 'version'>, index: number) {
  check(
    validId(b.id) &&
      b.id === p.order[index] &&
      qty(b.number) &&
      b.number > 0 &&
      str(b.name) &&
      typeof b.keywords === 'string',
    '作品顺序',
  )
  check(
    qty(b.cat) &&
      b.cat < p.series.length &&
      [1, 2, 3].includes(b.level) &&
      typeof b.flat === 'boolean' &&
      /^#[a-f0-9]{6}$/i.test(b.bg),
    '分类或背景',
  )
  check(Array.isArray(b.needs) && b.needs.length === p.materials.length && b.needs.every(qty), '材料表')
}
export function validateCatalog(p: Catalog) {
  validatePack(p)
  check(p.items.length === p.order.length && str(p.revision), '索引长度')
  check(new Set(p.items.map((b) => b.number)).size === p.items.length, '作品编号重复')
  p.items.forEach((b, i) => {
    common(p, b, i)
    check((p.legacySteps?.[b.id]?.at(-1) ?? 0) < b.length, '进度落点')
    check(str(b.version) && qty(b.length) && b.length > 0, '版本或步骤数')
  })
}
export function validateWork(p: Pack, b: Work, i: number) {
  common(p, b, i)
  check(
    str(b.play) &&
      str(b.note) &&
      b.steps.length > 0 &&
      b.steps.length < 99 &&
      b.steps.length === b.added.length,
    '说明及步骤',
  )
  b.steps.forEach((s, j) => {
    check(Array.isArray(s) && s.length === 2 && s.every(str), '步骤文案')
    check(
      Array.isArray(b.added[j]) && b.added[j].length === p.materials.length && b.added[j].every(qty),
      '每步用量',
    )
  })
  for (const [k, total] of b.needs.entries()) check(sum(b.added.map((a) => a[k])) === total, '材料合计')
  if (p.renderer === 'pictures') {
    check(
      !b.motion &&
        b.images?.length === b.steps.length + 1 &&
        b.images.every((f) => /^[a-z0-9_-]+\.(webp|png|jpg)$/.test(f)),
      '步骤图片',
    )
    return
  }
  check(b.images === undefined, '磁力片图形来源')
  check(Array.isArray(b.pieces) && b.pieces.length === sum(b.needs) && b.pieces.length <= 1000, '片数')
  const counts = b.steps.map(() => [0, 0])
  for (const f of b.pieces) {
    check(colors.has(f.color) && qty(f.step) && f.step < b.steps.length, '片色或步骤')
    check([3, 4].includes(f.p.length) && f.p.every(pt), '片型或坐标')
    if (f.mark) mark(f.mark)
    counts[f.step][4 - f.p.length]++
  }
  counts.forEach((a, j) =>
    check(sum(a) > 0 && a.every((n, k) => n === b.added[j][k]), b.id + ' 第' + (j + 1) + '步新增片数'),
  )
  b.labels?.forEach(mark)
  for (const n of [b.az, b.el, b.backStep]) check(n === undefined || Number.isFinite(n), '视角')
  const m = b.motion
  if (m) {
    check(
      str(m.from) &&
        str(m.to) &&
        Number.isFinite(m.pose) &&
        m.pose >= 0 &&
        m.pose <= 1 &&
        !('change' in m),
      '机关',
    )
    check(m.kind === 'ball' || m.path === undefined, '路径')
    switch (m.kind) {
      case 'ball':
        check(m.path.length >= 2 && m.path.every(pt), '小球路径')
        break
      case 'accordion':
        check([m.start, m.range].every(Number.isFinite), '折角')
        break
      case 'hinge':
        check(qty(m.count) && m.count > 0 && m.count <= b.pieces.length && Number.isFinite(m.max), '箱盖')
        break
      case 'bridge':
        check(Number.isFinite(m.max), '吊桥')
        break
      default:
        throw Error('未知机关')
    }
  }
}
