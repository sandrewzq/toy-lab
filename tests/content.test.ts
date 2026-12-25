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
import { picture, screenDefs, tiles } from '../src/renderers/magnets'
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
handout('8 系列 · 80 个作品 · 37 平面 · 43 立体 · 436 步 · 1646 片', () => {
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
    [8, 80, 37, 43, 436, 1646],
  )
  assert.deepEqual(
    p.order.filter((id) => work(id).motion),
    ['treasure', 'fold', 'slide', 'track', 'lift', 'goal', 'maze'],
  )
})
for (const [i, base] of baseline.checks.entries()) {
  test('原版数据、每步用片与投影 · ' + base.id, () => {
    const b = work(base.id)
    validateWork(p, b, i)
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
    if (b.motion) assert.notEqual(picture(b, { demo: 0 }), picture(b, { demo: 1 }))
  })
}
handout('拒绝非法几何和可执行内容', () => {
  const b = work('fold')
  b.pieces[0].color = '"><script>'
  assert.throws(() => validateWork(p, b, b.number - 1))
  const c = work('treasure')
  Object.assign(c.motion!, { change: '()=>0' })
  assert.throws(() => validateWork(p, c, c.number - 1))
})
handout('第 81 个作品可接入', () => {
  const b = work('fish')
  const extended = { ...p, order: [...p.order, 'extra'] }
  validateWork(extended, { ...b, id: 'extra', number: 81 }, 80)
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
