import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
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
handout('在架 8 系列 · 79 个作品 · 38 平面 · 41 立体 · 585 步 · 1608 片', () => {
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
    [8, 79, 38, 41, 585, 1608],
  )
  assert.deepEqual(
    p.order.filter((id) => work(id).motion),
    ['treasure', 'fold', 'slide', 'track', 'lift', 'goal', 'maze'],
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
    if (b.id === 'ankylo') assert(!p.order.includes(b.id))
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
    for (const [step, [a, c]] of b.added.entries())
      for (const angle of b.flat ? [0] : [0, 90, 180, 270]) {
        const opts = { angle, step, shadow: false }
        const base = picture(b, opts)
        for (let focus = 0; focus < a + c; focus++) {
          const svg = picture(b, { ...opts, focus })
          assert.equal(svg.split('class="landing"').length, 2, id)
          assert.equal(svg.split('<use ').length, base.split('<use ').length)
          assert.equal(svg.match(/viewBox="[^"]+"/)?.[0], base.match(/viewBox="[^"]+"/)?.[0])
          assert(!svg.includes('NaN'))
          seen++
        }
      }
  }
  assert.equal(seen, 4713)
})
handout('校订与材料', () => {
  assert.doesNotMatch(work('fish').desc!, /摆动/)
  assert.doesNotMatch(work('snail').play, /同色/)
  assert.doesNotMatch(work('plesio').steps[4][1], /小三角/)
  assert.match(work('plesio').steps[4][1], /方片/)
  assert.match(work('cube').keywords, /六面魔方/)
  assert.throws(() =>
    validateCatalog({ ...p, items: p.items.map((b, i) => (i === 1 ? { ...b, number: 1 } : b)) }),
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
  const b = work('fold')
  b.pieces[0].color = '"><script>'
  assert.throws(() => validateWork(p, b, p.order.indexOf(b.id)))
  const c = work('treasure')
  Object.assign(c.motion!, { change: '()=>0' })
  assert.throws(() => validateWork(p, c, p.order.indexOf(c.id)))
})
handout('第 81 个作品可接入', () => {
  const b = work('fish')
  const extended = { ...p, order: [...p.order, 'extra'] }
  validateWork(extended, { ...b, id: 'extra', number: 81 }, p.order.length)
})
test('屏幕纹理仅允许已知形状和内嵌图像数据', () => {
  const images = Object.fromEntries(tiles.map(({ id }) => [id, 'QUJD']))
  assert.equal(Object.keys(images).length, 22)
  assert.equal(screenDefs(images).match(/<image /g)?.length, 22)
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
