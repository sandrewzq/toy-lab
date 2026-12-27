import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { existsSync, readdirSync, readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { geometry, type Finding } from '../scripts/review/geometry'
import { generate } from '../scripts/content'
import type { Work, Catalog, Pack } from '../src/types'
import { picture, screenDefs, tiles, warmViews } from '../src/renderers/magnets'
import { activeSeries, fetchWork } from '../src/library'
import { validateCatalog, validateWork } from '../src/validate'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const hasMaterials = existsSync('content/magnets/index.json')
const p: Catalog = hasMaterials ? read('content/magnets/index.json') : undefined
const work = (id: string): Work => read('content/magnets/works/' + id + '.json')
const handout = hasMaterials ? test : test.skip
const retiredIds = new Set([
  'ankylo', 'staircase', 'tent', 'pyramid', 'gem', 'box', 'fold', 'penpot', 'cube', 'chick', 'sunny', 'kite', 'sprout',
  'bunny', 'elephant', 'butterfly', 'penguin', 'snail', 'owl', 'fox',
  'rex', 'trike', 'ptero', 'spino', 'plesio', 'car', 'airplane', 'submarine', 'digger', 'windmill',
  'stego', 'sauropod', 'train', 'bus', 'truck', 'firetruck', 'chomper', 'parade', 'tank',
  'whale', 'crab', 'sail', 'helicopter', 'ship', 'balloon', 'house', 'zoo', 'pool', 'town',
  'rocket', 'satellite', 'pilot', 'orbiter', 'rover', 'icecream', 'umbrella', 'guitar',
  'sofa', 'teapot', 'table', 'lift', 'crane',
])
handout('在架 7 系列 · 36 个作品 · 4 平面 · 32 立体 · 377 步 · 861 片', () => {
  validateCatalog(p)
  assert.deepEqual(
    [
      activeSeries(p).length,
      p.items.length,
      p.items.filter((b) => b.flat).length,
      p.items.filter((b) => !b.flat).length,
      p.items.reduce((n, b) => n + b.length, 0),
      p.items.reduce((n, b) => n + b.needs.reduce((a, c) => a + c), 0),
    ],
    [7, 36, 4, 32, 377, 861],
  )
  assert.deepEqual(
    p.order.filter((id) => work(id).motion),
    ['treasure', 'slide', 'track', 'goal', 'maze', 'race', 'zigzag', 'capsule', 'pinball', 'express'],
  )
})
handout('在架目录与索引一致，已下架作品不再参与展示和进度迁移', () => {
  for (const id of retiredIds) {
    assert(!p.order.includes(id), id)
    assert.equal(p.legacySteps?.[id], undefined, id)
  }
  for (const [dir, ext] of [['works', '.json'], ['thumbs', '.webp']]) {
    const files = readdirSync('content/magnets/' + dir).filter((name) => name.endsWith(ext))
    assert.deepEqual(files.sort(), p.order.map((id) => id + ext).sort())
  }
})
for (const [i, id] of (p?.order ?? []).entries()) {
  test('在架作品、用片与投影 · ' + id, () => {
    const live = work(id)
    validateWork(p, live, i)
    assert.equal(live.number, p.items[i].number)
    assert.doesNotMatch(picture(live, {}), /undefined|NaN|Infinity/)
    assert.equal(live.steps.length, p.items[i].length)
    assert.deepEqual(live.needs, p.items[i].needs)
    if (live.motion) {
      assert.notEqual(picture(live, { demo: 0 }), picture(live, { demo: 1 }))
      for (let n = 0; n <= 100; n++)
        assert.doesNotMatch(picture(live, { demo: n / 100 }), /undefined|NaN|Infinity/)
    }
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
  assert.equal(seen, 3297)
})
const vehicles = [
  ['delivery', 81, 9, [5, 0, 0, 3, 2, 1]],
  ['farmcart', 82, 5, [2, 0, 0, 2, 4, 1]],
  ['camper', 83, 7, [6, 1, 0, 0, 0, 1]],
  ['jet', 86, 10, [10, 2, 4, 0, 0, 1]],
  ['biplane', 87, 15, [15, 3, 2, 2, 0, 1]],
  ['rescue', 88, 14, [9, 3, 4, 6, 0, 1]],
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
    assert.deepEqual(issues, [])
  })
handout('带轮飞机 · 两侧翼面镜像，双翼机有上下两层', () => {
  assert.ok(!p.items.some((b) => [84, 85, 89].includes(b.number) || ['chomper', 'parade', 'tank'].includes(b.id)))
  for (const id of ['jet', 'biplane', 'rescue']) {
    const w = work(id)
    assert.match(w.keywords, /飞机/)
    const wings = w.pieces.filter(({ p }) =>
      p.every((v) => v[2] === p[0][2]) && p.some((v) => v[1] < 0 || v[1] > 1),
    )
    const key = (points: number[][]) => points.map((v) => v.join(',')).sort().join('/')
    const faces = new Set(wings.map((f) => key(f.p)))
    assert.equal(faces.size, id === 'rescue' ? 2 : 4)
    for (const f of wings) assert.ok(faces.has(key(f.p.map(([x, y, z]) => [x, 1 - y, z]))))
    assert.equal(wings.filter((f) => f.p[0][2] === 0).length, id === 'biplane' ? 2 : 0)
    const span = wings.flatMap((f) => f.p.map((v) => v[1]))
    assert.equal(Math.max(...span) - Math.min(...span), 3)
  }
})
handout('带轮飞机 · 安装翼片前须有两条接边，三角撑从舱壁接到翼端', () => {
  // These three designs use axis-aligned support edges. Count a partial seam
  // only when the whole shorter edge fits, never a shared corner.
  type Tile = Work['pieces'][number]
  const spans = (tile: Tile, a: number[], b: number[]) =>
    tile.p.some((v, i) => {
      const end = tile.p[(i + 1) % tile.p.length]
      const axis = a.findIndex((n, k) => n !== b[k])
      return v.every((n, k) =>
        k === axis
          ? Math.min(n, end[k]) <= Math.min(a[k], b[k]) && Math.max(n, end[k]) >= Math.max(a[k], b[k])
          : n === a[k] && end[k] === a[k],
      )
    })
  for (const id of ['jet', 'biplane', 'rescue']) {
    const { pieces } = work(id)
    const earlier = (tile: Tile) => pieces.filter((t) => t.shape !== 'car' && t.step < tile.step)
    const wings = pieces.filter(({ p }) =>
      p.every((v) => v[2] === p[0][2]) && p.some((v) => v[1] < 0 || v[1] > 1),
    )
    for (const wing of wings) {
      const z = wing.p[0][2]
      const y = wing.p.some((v) => v[1] < 0) ? 0 : 1
      const tip = y ? 2 : -1
      const [left, right] = id === 'jet' && wing.shape === 'square' ? [0, 1] : [1, id === 'rescue' ? 1.5 : 2]
      const before = earlier(wing)
      const root = [left, y, z]
      assert.ok(spans(wing, root, [right, y, z]))
      assert.ok(before.some((t) => spans(t, root, [right, y, z])), id + ' 翼根')
      const x = z === 0 ? right : left
      const edge = [x, y, z]
      const end = [x, tip, z]
      assert.ok(spans(wing, edge, end))
      const support = before.find((t) => spans(t, edge, end))
      assert.ok(support, id + ' 翼面横边')
      if (id === 'jet' && wing.shape === 'rtri') {
        assert.equal(support.shape, 'square') // Swept leading edge meets the braced main wing.
        continue
      }
      if (id === 'biplane' && z === 1) {
        const post = before.find((t) => t.shape === 'rect' && spans(t, [1.5, tip, 1], [2, tip, 1]))
        assert.ok(post)
        assert.ok(spans(post, [1.5, tip, 0], [2, tip, 0]))
        assert.ok(earlier(post).some((t) => spans(t, [1.5, tip, 0], [2, tip, 0])))
      }
      const brace = id === 'rescue'
        ? earlier(support).find((t) => spans(t, [x, y, 1], [x, tip, 1]))
        : support
      if (id === 'rescue') {
        assert.equal(support.shape, 'rect')
        assert.ok(spans(support, [x, y, 1], [x, tip, 1]))
      }
      if (id === 'biplane' && z === 1) {
        assert.ok(brace && brace.shape === 'square')
        assert.ok(spans(brace, [1, y, 0], [1, tip, 0]))
        assert.ok(earlier(wing).some((t) => t.p.every((v) => v[2] === 0) && spans(t, [1, y, 0], [1, tip, 0])))
      } else {
        assert.ok(brace && brace.shape === 'rtri', id + ' 三角撑')
      }
      assert.ok(spans(brace, [x, y, 0], [x, y, 1]))
      assert.ok(earlier(brace).some((t) => spans(t, [x, y, 0], [x, y, 1])), id + ' 舱壁')
    }
  }
})
handout('校订与材料', () => {
  assert.doesNotMatch(work('fish').desc!, /摆动/)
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

handout('冰屋 · 五块倒三角的两条侧边均有支撑，五片屋顶合尖', () => {
  const w = work('igloo')
  assert.deepEqual(w.needs, [7, 15])
  const issues: Finding[] = []
  geometry(w, (issue) => issues.push(issue))
  assert.deepEqual(issues, [])
  const holes = w.pieces.filter(({ p }) => p.length === 3 && p.filter(v => v[2] === 1).length === 1)
  assert.equal(holes.length, 5)
  for (const { p } of holes) {
    const low = p.find(v => v[2] === 1)!
    const high = p.find(v => v[2] > 1)!
    const matches = (v: number[], x: number[]) => v.every((n, k) => Math.abs(n - x[k]) < 1e-6)
    const broken = structuredClone(w)
    broken.pieces = broken.pieces.filter(t =>
      !(t.p.filter(v => v[2] === 1).length === 2 && t.p.some(v => matches(v, low)) && t.p.some(v => matches(v, high)) && t.p.length === 3))
    const failures: Finding[] = []
    geometry(broken, issue => failures.push(issue))
    assert.ok(failures.some(t => t.code === 'support'))
  }
  assert.equal(w.pieces.filter(t => t.p.some(v => v[2] > 2)).length, 5)
})
handout('双道赛 · 两条路线等长且独立审校，平台不占球道', () => {
  const w = work('race')
  assert.deepEqual(w.needs, [25, 4])
  const issues: Finding[] = []
  geometry(w, (issue) => issues.push(issue))
  assert.equal(issues.length, 0)
  const m = w.motion
  assert.ok(m?.kind === 'ball' && m.secondPath)
  assert.deepEqual(m.secondPath, m.path.map(([x, y, z]) => [x, y - 2, z]))
  for (const angle of [0, 90, 180, 270]) {
    for (const demo of [0, 0.5, 1]) {
      assert.equal(picture(w, { angle, demo }).match(/<polyline/g)?.length, 4)
    }
  }
  m.secondPath.at(-1)![0] = 4.2
  geometry(w, issue => issues.push(issue))
  assert.ok(issues.some(t => t.code === 'ball-wall'))
  m.secondPath = [[0, 0, 1]]
  assert.throws(() => validateWork(p, w, p.order.indexOf('race')), /路径/)
})
handout('修订结构 · 消除悬空和遮挡，减少多片共边', () => {
  for (const id of p.order) {
    const issues: Finding[] = []
    geometry(work(id), issue => issues.push(issue))
    assert.deepEqual(issues.filter(i => i.level !== 'physical'), [], id)
    if (id === 'cake') assert.ok(issues.length <= 9)
    if (id === 'maze') assert.ok(issues.length <= 6)
  }
  assert.ok(work('jet').pieces.every(t => t.p.every(v => v[2] <= 1)))
  assert.equal(work('rescue').pieces.filter(t => t.shape === 'e').length, 0)
  const slope = work('slide')
  const seam = [Math.sqrt(3) / 2, 0, 0.5]
  const support = slope.pieces.find(t => t.p.some(v => v[2] === 0) &&
    t.p.some(v => v.every((n, i) => Math.abs(n - seam[i]) < 1e-6)) && t.p.length === 4)
  assert.ok(support && support.step < slope.steps.length - 2)
})

handout('水晶钻石球 · 底面贴桌、每顶点五片、每边两片，折角需要两侧支撑', () => {
  const w = work('crystal')
  assert.equal(w.pieces.length, 20)
  assert.equal(w.pieces.filter(t => t.p.every(v => v[2] === 0)).length, 1)
  const vertices = new Map<string, number>()
  const edges = new Map<string, number>()
  for (const { p } of w.pieces) {
    assert.equal(p.length, 3)
    const keys = p.map(v => v.join(','))
    keys.forEach((key, i) => {
      const edge = [key, keys[(i + 1) % 3]].sort().join('/')
      vertices.set(key, (vertices.get(key) ?? 0) + 1)
      edges.set(edge, (edges.get(edge) ?? 0) + 1)
    })
  }
  assert.deepEqual([...vertices.values()], Array(12).fill(5))
  assert.deepEqual([...edges.values()], Array(30).fill(2))
  // Remove one side of the notch before fitting the rear pair.
  w.pieces.splice(w.pieces.findIndex(t => t.step === 2), 1)
  const issues: Finding[] = []
  geometry(w, issue => issues.push(issue))
  assert.ok(issues.some(t => t.code === 'support' && t.step === 6))
})

handout('之字形滚球塔 · 六片坡板都沿整条边接在背板上，球路两次折返', () => {
  const w = work('zigzag')
  assert.deepEqual(w.needs, [13, 21, 0, 1, 0, 0])
  assert.equal(w.onBackSteps, w.steps.length - 1)
  const slopes = w.pieces.filter(t => ['red', 'sun', 'green'].includes(t.color))
  assert.equal(slopes.length, 6)
  for (const slope of slopes) {
    const rear = slope.p.filter(v => v[1] === 1)
    assert.equal(rear.length, 2)
    assert.ok(w.pieces.some(t => t.step < slope.step && t.p.every(v => v[1] === 1) &&
      rear.every(a => t.p.some(b => a.every((n, i) => n === b[i])))))
  }
  const m = w.motion
  assert.ok(m?.kind === 'ball')
  const directions: number[] = []
  for (const [i, [x, y, z]] of m.path.entries()) {
    assert.equal(y, 0.5)
    if (i === 0) continue
    const [prev, , height] = m.path[i - 1]
    assert.ok(z >= 0.18 && z <= height)
    // Check the ball radius against each ramp in the vertical centre section.
    for (let k = 0; k <= 20; k++) {
      const u = prev + (x - prev) * k / 20
      const v = height + (z - height) * k / 20
      for (const { p } of slopes) {
        const [[a, , b], [c, , d]] = p.filter(point => point[1] === 0)
        const dx = c - a, dz = d - b
        const t = Math.max(0, Math.min(1, (u - a) * dx + (v - b) * dz))
        assert.ok(Math.hypot(u - a - dx * t, v - b - dz * t) >= 0.18 - 1e-6)
      }
    }
    const dir = Math.sign(x - prev)
    if (dir !== directions.at(-1)) directions.push(dir)
  }
  assert.deepEqual(directions, [1, -1, 1])
  assert.equal(m.path.at(-1)![2], 0.18)
  const issues: Finding[] = []
  geometry({ ...w, onBackSteps: 0 }, issue => issues.push(issue))
  assert.ok(issues.some(t => t.code === 'support'))
})

handout('扭蛋机 · 两侧都接牢后才装翻板，球仓菱形片需两条斜边托住', () => {
  const w = work('capsule')
  const step = w.gateStep!
  assert.doesNotMatch(picture(w, { step: step - 1 }), /class="gate"/)
  assert.match(picture(w, { step }), /class="gate"/)
  assert.match(picture(w, { step: step + 1 }), /class="gate"><polygon/)
  for (const [remove, inspect] of [[step - 1, step], [step + 2, step + 3]]) {
    const pieces = w.pieces.slice()
    pieces.splice(pieces.findIndex(piece => piece.step === remove), 1)
    const issues: Finding[] = []
    geometry({ ...w, pieces }, issue => issues.push(issue))
    assert.ok(issues.some(issue => issue.code === 'support' && issue.step === inspect + 1))
  }
})

handout('高铁回旋隧道 · 两段下坡，出洞口就在发车台下方', () => {
  const w = work('express')
  const m = w.motion
  assert.ok(m?.kind === 'ball' && m.marker === 'train')
  const turns = m.path.slice(1).map((v, i) => v[2] - m.path[i][2]).filter(Boolean)
  assert.equal(turns.length, 2)
  assert.ok(turns.every(v => Math.abs(v + 1) < 1e-6))
  assert.ok(m.path.at(-1)![1] < 0 && m.path.at(-1)![0] < 0)
  assert.match(picture(w, { demo: 1 }), /class="train"/)
  const slopes = w.pieces.filter(t => ['orange', 'green'].includes(t.color) && t.shape === 'square')
  assert.equal(slopes.length, 4)
  for (const panel of slopes) {
    const ridge = panel.p.filter(v => [0.5, 1.5].includes(v[2]))
    assert.equal(ridge.length, 2)
    assert.ok(w.pieces.some(t => t.shape === 'tri' && t.p.some(v =>
      ridge.some(a => a.every((n, i) => Math.abs(n - v[i]) < 1e-6)))))
  }
})

handout('弹珠机和西安钟楼 · 发球道入口留空，钟楼四面的通道互通', () => {
  const { pieces, motion } = work('pinball')
  assert.ok(motion?.kind === 'ball')
  assert.equal(motion.path[0][0], 3.5)
  assert.equal(motion.path.at(-1)![0], 1.5)
  assert.deepEqual(pieces.filter(t => t.p.every(v => v[1] === 0)).map(t => t.color), ['red', 'blue', 'sun'])
  const piers = work('bell').pieces.filter(t => t.p.some(v => v[2] < 1))
  assert.equal(piers.length, 16)
  for (const { p } of piers)
    for (const axis of [0, 1]) assert.ok(p.every(v => v[axis] >= .5) || p.every(v => v[axis] <= -.5))
})
