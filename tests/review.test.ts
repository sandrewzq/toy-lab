import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import type { Pack, Work } from '../src/types'
import { audit, output, totals } from '../scripts/review'
import { geometry, intersects, type Finding } from '../scripts/review/geometry'
import { checkWork } from '../scripts/review/checks'

const square = (x = 0, z = 0) => [
  [x, 0, z],
  [x + 1, 0, z],
  [x + 1, 1, z],
  [x, 1, z],
]
const pack: Pack = {
  schema: 1,
  id: 'magnets',
  title: '样例',
  name: '磁力片',
  version: '1',
  renderer: 'magnets',
  unit: '片',
  series: ['基础'],
  order: ['demo'],
  featured: 'demo',
  materials: ['方片', '三角片'],
}
const work = (): Work => ({
  id: 'demo',
  name: '样例',
  number: 1,
  cat: 0,
  level: 1,
  flat: true,
  bg: '#ffffff',
  keywords: '',
  note: '试拼',
  play: '看一看',
  steps: [
    ['起点', '放下第一片'],
    ['向右', '再放一片'],
  ],
  needs: [2, 0],
  added: [
    [1, 0],
    [1, 0],
  ],
  pieces: [0, 1].map((i) => ({ color: 'blue', step: i, p: square(i) })),
})
function inspect(w: Work) {
  const issues: Finding[] = []
  geometry(w, (f) => issues.push(f))
  return issues
}
test('审校 · 独立重算片型、边长、对角线、步骤、材料总数', () => {
  assert.deepEqual(inspect(work()), [])
  for (const [code, p] of [
    ['shape', [[0, 0, 0]]],
    ['edge', square(0).map((v) => v.map((x) => x * 2))],
    [
      'diagonal',
      [
        [0, 0, 0],
        [1, 0, 0],
        [1.5, Math.sqrt(0.75), 0],
        [0.5, Math.sqrt(0.75), 0],
      ],
    ],
  ] as const) {
    const w = work()
    w.pieces[1].p = JSON.parse(JSON.stringify(p))
    assert.ok(inspect(w).some((f) => f.code === code && f.step === 2 && f.pieces?.[0] === 2))
  }
  const w = work()
  w.needs = [1, 1]
  w.added[0] = [0, 1]
  assert.deepEqual(
    inspect(w).map((f) => f.code),
    ['delta', 'total'],
  )
  w.pieces.reverse()
  assert.ok(inspect(w).some((f) => f.code === 'order'))
  w.pieces[0].step = 3
  assert.ok(inspect(w).some((f) => f.code === 'step'))
})
test('审校 · 反向重合、单点接触、悬空、穿插与正常接缝', () => {
  const w = work()
  w.pieces[1].p = square().reverse()
  assert.ok(inspect(w).some((x) => x.code === 'duplicate'))
  w.pieces[1].p = square(1).map(([x, y, z]) => [x, y + 1, z])
  assert.ok(inspect(w).some((x) => x.code === 'disconnected'))
  w.pieces[1].p = square(1, 1)
  assert.ok(inspect(w).some((x) => x.code === 'support'))
  assert.equal(intersects(square(), square(1)), false)
  assert.equal(intersects(square(), square(0.25)), true)
  assert.equal(
    intersects(
      square(),
      square().map(([x, y]) => [x, 0, y]),
    ),
    false,
  )
  w.pieces[1].p = square().map(([x, y]) => [x, 0.5, y - 0.5])
  assert.ok(inspect(w).some((x) => x.code === 'cross'))
})
test('审校 · 错误的机关参数、路径和姿态', () => {
  const w = work()
  const basic = { from: '起', to: '终', pose: 0 }
  for (const m of [
    {
      kind: 'ball',
      path: [
        [0, 0, 0],
        [0, 0, 0],
      ],
    },
    { kind: 'hinge', count: 3, max: 1 },
    { kind: 'bridge', max: -1 },
    { kind: 'accordion', start: 60, range: 40 },
    { kind: 'bridge', max: 1, extra: 'data' },
  ] as const) {
    w.motion = JSON.parse(JSON.stringify({ ...basic, ...m }))
    assert.ok(inspect(w).some((x) => x.level === 'error' && x.code === 'motion'))
  }
  w.motion = { ...basic, kind: 'bridge', max: 1 }
  assert.ok(inspect(w).some((x) => x.code === 'pose' && x.pieces?.[0] === 2))
})
test('审校 · 材料单位、说明、来源、缺图、错序、正反面和折线', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'toy-check-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const p: Pack = { ...pack, renderer: 'pictures', id: 'origami', materials: ['纸'], unit: '片' }
  const w: Work = {
    ...work(),
    needs: [1],
    added: [[1], [0]],
    pieces: [],
    images: ['end.webp', 'one.webp', 'two.webp'],
  }
  w.steps[0] = ['第一步', ' ']
  mkdirSync(join(root, 'assets'))
  writeFileSync(join(root, 'assets', 'end.webp'), 'bad')
  const data = await sharp({ create: { width: 80, height: 40, channels: 3, background: 'white' } })
    .webp()
    .toBuffer()
  for (const name of ['one.webp', 'two.webp']) writeFileSync(join(root, 'assets', name), data)
  const record = {
    layout: 'blue-orange',
    steps: [1, 2].map(() => ({
      before: '纸',
      after: '菱形',
      image: 'one.webp',
      flip: true,
      crease: true,
    })),
  }
  const results = await checkWork(p, w, 0, root, record, true)
  for (const code of [
    'source',
    'unit',
    'image',
    'instruction',
    'thumbnail',
    'changed',
    'reused',
    'transition',
    'flip',
    'crease',
    'arrow',
  ])
    assert.ok(
      results.some((f) => f.code === code),
      code,
    )
})
test('审校 · 坏文件不阻断后续作品，报告中的文字不能插入脚本', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'toy-io-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, 'magnets')
  mkdirSync(join(dir, 'works'), { recursive: true })
  writeFileSync(join(dir, 'pack.json'), JSON.stringify({ ...pack, order: ['broken', 'demo'] }))
  writeFileSync(join(dir, 'works/broken.json'), '{')
  const w = work()
  w.name = '</script><script>bad()</script>'
  writeFileSync(join(dir, 'works/demo.json'), JSON.stringify(w))
  const rows = await audit(root)
  assert.deepEqual(
    rows.map((x) => x.id),
    ['broken', 'demo'],
  )
  assert.equal(totals(rows)[0].errors, 2)
  await output(rows, join(root, 'report'))
  const html = readFileSync(join(root, 'report', '玩具实验室-审校工作台.html'), 'utf8')
  assert.ok(!html.includes(w.name))
  assert.equal(html.match(/<\/script>/gi)?.length, 2)
})
const local =
  existsSync('reports/04-作品试点/magnet-drafts/snail.json') &&
  existsSync('content/.reference/magnets/works/ankylo.json')
test(
  '审校 · 复现甲龙缺支撑、蜗牛跳格、小鱼摆尾、片型描述、城堡遮挡与折纸合并动作',
  { skip: !local },
  async () => {
    const rows = await audit('content', 'reports/04-作品试点', true)
    const get = (scope: string, id: string) => rows.find((r) => r.id === id && r.scope === scope)!.issues
    const original = (id: string) => get('原稿', id)
    assert.ok(
      original('ankylo').some(
        (f) => f.code === 'word-count' && f.step === 4 && /10 .*9 /.test(f.message),
      ),
    )
    assert.ok(
      original('ankylo').some((f) => f.code === 'support' && f.step === 7 && f.pieces?.includes(33)),
    )
    assert.ok(original('fish').some((f) => f.code === 'action'))
    assert.ok(original('plesio').some((f) => f.code === 'size'))
    assert.ok(original('snail').some((f) => f.code === 'color'))
    assert.deepEqual(
      original('snail')
        .filter((x) => x.code === 'placement')
        .map((x) => x.step),
      [2, 4],
    )
    assert.ok(
      original('castle').some(
        (f) => f.code === 'hidden' && f.step === 6 && f.pieces?.includes(28) && f.angle === 90,
      ),
    )
    assert.deepEqual(
      get('在架', 'boat')
        .filter((x) => x.code === 'combined')
        .map((x) => x.step),
      [],
    )
    for (const r of rows.filter((r) => r.scope === '样板')) assert.equal(r.automatic, '通过', r.id)
    assert.ok(!get('样板', 'castle').some((f) => f.code === 'hidden'))
    assert.ok(get('样板', 'castle').some((f) => f.code === 'groups' && f.level === 'review'))
    assert.ok(!get('样板', 'ankylo').some((f) => ['support', 'word-count'].includes(f.code)))
    assert.ok(get('样板', 'ankylo').some((f) => f.code === 'joint' && f.level === 'physical'))
    assert.deepEqual(get('样板', 'snail'), [])
    assert.deepEqual(get('样板', 'boat'), [])
  },
)
