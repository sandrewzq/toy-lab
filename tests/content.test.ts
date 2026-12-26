import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { geometry, type Finding } from '../scripts/review/geometry'
import { generate } from '../scripts/content'
import { existsSync } from 'node:fs'
import type { Work, Catalog, Pack } from '../src/types'
import { picture, screenDefs, tiles, warmViews } from '../src/renderers/magnets'
import { fetchWork } from '../src/library'
import { validateCatalog, validateWork } from '../src/validate'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const hasMaterials = existsSync('content/magnets/index.json') && existsSync('tests/baseline.json')
const p: Catalog = hasMaterials ? read('content/magnets/index.json') : undefined
const baseline: { checks: { id: string; data: string; examples: [object, string][] }[] } = hasMaterials
  ? read('tests/baseline.json')
  : { checks: [] }
const work = (id: string): Work => read('content/magnets/works/' + id + '.json')
const hash = (v: string) => createHash('sha256').update(v).digest('hex')
const handout = hasMaterials ? test : test.skip
handout('在架 8 系列 · 74 个作品 · 33 平面 · 41 立体 · 618 步 · 1643 片', () => {
  validateCatalog(p)
  assert.deepEqual(
    [
      p.series.length,
      p.items.length,
      p.items.filter((b) => b.flat).length,
      p.items.filter((b) => !b.flat).length,
      p.items.reduce((n, b) => n + b.length, 0),
      p.items.reduce((n, b) => n + b.needs.reduce((a, c) => a + c), 0),
    ],
    [8, 74, 33, 41, 618, 1643],
  )
  assert.deepEqual(
    p.order.filter((id) => work(id).motion),
    ['treasure', 'slide', 'track', 'lift', 'goal', 'maze'],
  )
})
for (const [i, base] of baseline.checks.entries()) {
  test('原版数据、每步用片与投影 · ' + base.id, () => {
    const ref = read('content/.reference/magnets/pack.json')
    const b: Work = read('content/.reference/magnets/works/' + base.id + '.json')
    validateWork(ref, b, i)
    assert.equal(hash(JSON.stringify(b)), base.data)
    for (const [opts, expected] of base.examples) {
      const svg = picture(b, opts as object)
      assert.doesNotMatch(svg, /undefined|NaN|Infinity/)
      assert.equal(
        hash(svg.replace(/-?\d+\.\d{9,}(?:e[+-]?\d+)?/g, (n) => String(+Number(n).toFixed(8)))),
        expected,
        JSON.stringify(opts),
      )
    }
    if (b.id === 'ankylo' || ['staircase', 'tent', 'pyramid', 'gem', 'box', 'fold', 'penpot', 'cube', 'chick', 'sunny', 'kite', 'sprout'].includes(b.id))
      assert(!p.order.includes(b.id))
    else {
      const live = work(base.id)
      validateWork(p, live, p.order.indexOf(base.id))
      assert.equal(live.number, b.number)
      const candidate = 'reports/06-全库审校/content/magnets/works/' + base.id + '.json'
      if (existsSync(candidate)) assert.deepEqual(live, read(candidate))
      const map = p.legacySteps![base.id]
      assert.equal(map.length, b.steps.length)
      // Validate every old progress position against the geometry before that instruction.
      const face = (piece: Work['pieces'][number]) =>
        JSON.stringify(piece.p.map((v) => v.map((x) => x.toFixed(6)).join(',')).sort())
      map.forEach((target, step) => {
        const have = new Set(b.pieces.filter((f) => f.step < step).map(face))
        const missing = live.pieces.find((f) => !have.has(face(f)))
        assert.equal(target, missing?.step ?? live.steps.length - 1)
      })
    }
    if (b.motion) assert.notEqual(picture(b, { demo: 0 }), picture(b, { demo: 1 }))
  })
}
handout('所有在架作品的每一片都能单独显示，并保持其他片的位置', () => {
  let seen = 0
  for (const id of p.order) {
    const b = work(id)
    for (const [step, counts] of b.added.entries())
      for (const angle of b.flat ? [0] : [0, 90, 180, 270]) {
        const opts = { angle, step, shadow: false }
        const base = picture(b, opts)
        for (let focus = 0; focus < counts.reduce((n, c) => n + c, 0); focus++) {
          const svg = picture(b, { ...opts, focus })
          assert.equal(svg.split('class="landing"').length, 2, id)
          assert.equal(svg.split('<use ').length, base.split('<use ').length)
          assert.equal(svg.match(/viewBox="[^"]+"/)?.[0], base.match(/viewBox="[^"]+"/)?.[0])
          assert(!svg.includes('NaN'))
          seen++
        }
      }
  }
  assert.equal(seen, 4997)
})
const vehicles = [
  ['delivery', 81, 9, [3, 0, 4, 3, 2, 1]],
  ['farmcart', 82, 5, [2, 0, 0, 2, 4, 1]],
  ['camper', 83, 7, [6, 1, 0, 0, 0, 1]],
  ['jet', 86, 14, [10, 2, 10, 0, 0, 1]],
  ['biplane', 87, 15, [11, 1, 7, 2, 0, 1]],
  ['rescue', 88, 15, [10, 1, 3, 4, 2, 1]],
  ['crane', 90, 20, [17, 8, 0, 1, 1, 1]],
] as const
for (const [id, number, steps, needs] of vehicles)
  handout('单底盘小车 · 两格各铺一片，逐步可见 · ' + id, () => {
    const b = work(id)
    validateWork(p, b, p.order.indexOf(id))
    assert.equal(b.number, number)
    assert.deepEqual(b.needs, needs)
    assert.equal(b.steps.length, steps)
    assert.equal(b.pieces[0].shape, 'car')
    assert.deepEqual(b.pieces.filter((f) => f.step === 1).map((f) => f.shape), ['square', 'square'])
    const issues: Finding[] = []
    geometry(b, (issue) => issues.push(issue))
    if (id === 'crane') {
      assert.deepEqual(
        issues.map((f) => [f.code, f.pieces]),
        [16, 17, 18, 19, 22, 23, 24, 25, 27, 28].map((i) => ['support', [i]]),
      )
    } else assert.deepEqual(issues, [])
  })
handout('港口吊车 · 斜撑有整边吸合，吊索和吊爪从上边居中悬挂', () => {
  const { pieces } = work('crane')
  const edges = ({ p }: Work['pieces'][number]) =>
    p.map((v, i) => [v, p[(i + 1) % p.length]].map((a) => a.map((x) => x.toFixed(6)).join(',')).sort().join('/'))
  const truss = pieces.filter((f) => f.shape === 'tri')
  assert.equal(truss.length, 8)
  for (const panel of truss) {
    const before = new Set(pieces.slice(0, pieces.indexOf(panel)).flatMap(edges))
    const others = new Set(pieces.filter((f) => f !== panel).flatMap(edges))
    assert.ok(edges(panel).some((edge) => before.has(edge)))
    assert.ok(edges(panel).filter((edge) => others.has(edge)).length >= 2)
  }
  const [cable, claw] = pieces.slice(-2)
  const tip = 1 + Math.sqrt(3)
  const bottom = pieces.find((f) => f.shape === 'square' && f.p.some(([x, , z]) => x === tip && z === 2))!
  assert.ok(bottom.p.some(([x, y, z]) => x === tip && y === 0 && z === 2))
  assert.ok(bottom.p.some(([x, y, z]) => x === tip && y === 1 && z === 2))
  assert.deepEqual(cable.p, [[tip, .25, 2], [tip, .25, 1], [tip, .75, 1], [tip, .75, 2]])
  assert.deepEqual(claw.p.slice(0, 2), [[tip, 0, 1], [tip, 1, 1]])
  assert.equal(Math.min(...claw.p.map((v) => v[2])), .5)
})
handout('带轮飞机 · 两侧翼面镜像，双翼机有上下两层', () => {
  assert.ok(!p.items.some((b) => [84, 85, 89].includes(b.number) || ['chomper', 'parade', 'tank'].includes(b.id)))
  for (const id of ['jet', 'biplane']) {
    const w = work(id)
    assert.match(w.keywords, /飞机/)
    const wings = w.pieces.filter(({ p }) =>
      p.every((v) => v[2] === p[0][2]) && p.some((v) => v[1] < 0 || v[1] > 1),
    )
    const key = (points: number[][]) => points.map((v) => v.join(',')).sort().join('/')
    const faces = new Set(wings.map((f) => key(f.p)))
    assert.equal(faces.size, 6)
    for (const f of wings) assert.ok(faces.has(key(f.p.map(([x, y, z]) => [x, 1 - y, z]))))
    assert.equal(wings.filter((f) => f.p[0][2] === 0).length, id === 'jet' ? 0 : 2)
    const span = wings.flatMap((f) => f.p.map((v) => v[1]))
    assert.equal(Math.max(...span) - Math.min(...span), 5)
  }
})
handout('校订与材料', () => {
  assert.doesNotMatch(work('fish').desc!, /摆动/)
  assert.doesNotMatch(work('snail').play, /同色/)
  assert.doesNotMatch(work('plesio').steps[4][1], /小三角/)
  assert.match(work('plesio').steps[4][1], /方片/)
  assert.match(work('star').keywords, /星星/)
  assert.throws(() =>
    validateCatalog({
      ...p,
      items: p.items.map((b, i) => (i === 1 ? { ...b, number: p.items[0].number } : b)),
    }),
  )
})
handout('步骤渲染缓存与预热视图', () => {
  const solid = work('castle')
  const step = picture(solid, { step: 2, angle: 0, shadow: false })
  assert.equal(picture(solid, { step: 2, angle: 0, shadow: false }), step)
  assert.notEqual(picture(solid, { step: 3, angle: 0, shadow: false }), step)
  const views = warmViews(solid)
  assert(views.some((v) => v.step === 2 && v.angle === 0 && v.shadow === false))
  assert(views.some((v) => v.step === 2 && v.angle === 270 && v.shadow === false))
  assert.equal(views.filter((v) => v.step === undefined).length, 4)
  const ball = warmViews(work('slide'))
  assert(ball.some((v) => v.step === undefined && v.angle === 90 && v.separatePath === true))
  assert.equal(
    ball.some((v) => v.step === undefined && !v.separatePath),
    false,
  )
  assert.equal(warmViews(work('fish')).filter((v) => v.step === undefined).length, 1)
  const motion = work('treasure')
  assert.notEqual(picture(motion, { demo: 0.2 }), picture(motion, { demo: 0.8 }))
})
handout('折纸 26 个作品 · 10 入门 / 8 进阶 / 8 挑战 · 169 步 · 逐件审校记录', () => {
  const o: Catalog = read('content/origami/index.json')
  validateCatalog(o)
  assert.equal(o.items.length, 26)
  assert.deepEqual(
    [1, 2, 3].map((level) => o.items.filter((b) => b.level === level).length),
    [10, 8, 8],
  )
  assert.equal(o.items.reduce((n, b) => n + b.length, 0), 169)
  for (const id of o.order) assert(existsSync('content/origami/review/' + id + '.json'))
})
handout('拒绝非法几何和可执行内容', () => {
  const b = work('fish')
  b.pieces[0].color = '"><script>'
  assert.throws(() => validateWork(p, b, p.order.indexOf(b.id)))
  const c = work('treasure')
  Object.assign(c.motion!, { change: '()=>0' })
  assert.throws(() => validateWork(p, c, p.order.indexOf(c.id)))
})
handout('可在现有编号后追加作品', () => {
  const b = work('fish')
  const extended = { ...p, order: [...p.order, 'extra'] }
  validateWork(extended, { ...b, id: 'extra', number: Math.max(...p.items.map((b) => b.number)) + 1 }, p.order.length)
})
test('屏幕纹理仅允许已知形状和内嵌图像数据', () => {
  const images = Object.fromEntries(tiles.map(({ id }) => [id, 'QUJD']))
  assert.equal(Object.keys(images).length, 66)
  assert.equal(screenDefs(images).match(/<image /g)?.length, 66)
  assert.throws(() => screenDefs({}))
  assert.throws(() => screenDefs({ ...images, blue4: '"><script>' }))
})
handout('重复打开共用作品读取，失败可重试，淘汰最久没用的作品', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const id = url.split('/').pop()!.replace('.json', '')
    calls.push(id)
    if (calls.length === 1) return new Response('', { status: 404 })
    return Response.json(work(id))
  })
  const first = p.items[0]
  await assert.rejects(fetchWork(p, first))
  const pending = fetchWork(p, first)
  assert.equal(pending, fetchWork(p, first))
  assert.deepEqual(await pending, work(first.id))
  for (const b of p.items.slice(1, 8)) await fetchWork(p, b)
  assert.equal(pending, fetchWork(p, first))
  await fetchWork(p, p.items[8])
  assert.equal(pending, fetchWork(p, first))
  await fetchWork(p, p.items[1])
  assert.deepEqual(calls, [first.id, ...p.order.slice(0, 9), p.order[1]])
  await fetchWork({ ...p, revision: 'new' }, first)
  assert.equal(calls.length, 12)
})
test('第二类玩具可接入', async () => {
  const root = mkdtempSync(join(tmpdir(), 'toylab-'))
  try {
    const pack: Pack = {
      id: 'paper',
      schema: 1,
      name: '折纸',
      title: '折纸册',
      renderer: 'pictures',
      version: '0.1.0',
      materials: ['彩纸'],
      unit: '张',
      series: ['小船'],
      featured: 'demo',
      order: ['demo'],
    }
    for (const d of ['works', 'assets']) mkdirSync(join(root, 'paper', d), { recursive: true })
    writeFileSync(join(root, 'paper', 'pack.json'), JSON.stringify(pack))
    const item = {
      id: 'demo',
      number: 1,
      name: '纸船',
      cat: 0,
      level: 1,
      keywords: '船',
      bg: '#eeeeee',
      flat: true,
      needs: [1],
      steps: [['对折', '沿线对折']],
      added: [[1]],
      note: '测试',
      play: '测试',
      pieces: [],
      images: ['preview.png', 'step.png'],
    }
    for (const f of item.images)
      await sharp({ create: { width: 60, height: 60, channels: 3, background: '#125abd' } })
        .png()
        .toFile(join(root, 'paper/assets', f))
    writeFileSync(join(root, 'paper/works/demo.json'), JSON.stringify(item))
    assert.equal((await generate(root))[0].id, 'paper')
    assert.equal(read(join(root, 'paper/index.json')).items[0].name, '纸船')
    await generate(root, true)
  } finally {
    rmSync(root, { recursive: true })
  }
})
