import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import type { Work, Catalog } from '../src/types'
import { picture } from '../src/renderers/magnets'
import { read } from '../scripts/review/checks'
import { geometry, type Finding } from '../scripts/review/geometry'
import { validateWork, validateCatalog } from '../src/validate'
const base = 'reports/06-全库审校'
const dir = base + '/content/magnets'
const candidate = existsSync(dir + '/index.json') ? test : test.skip
const get = (id: string): Work => read(dir + '/works/' + id + '.json')

test('球道 · 穿过面内和从边外通过要分开判断', () => {
  const w = {
    steps: [['挡板', '立好']],
    added: [[1, 0]],
    needs: [1, 0],
    flat: false,
    pieces: [
      {
        step: 0,
        color: 'aqua',
        p: [
          [0, 0, 0],
          [1, 0, 0],
          [1, 0, 1],
          [0, 0, 1],
        ],
      },
    ],
  } as Work
  for (const x of [0.5, 1.5]) {
    w.motion = {
      kind: 'ball',
      pose: 0,
      from: '起',
      to: '终',
      path: [
        [x, -1, 0.5],
        [x, 1, 0.5],
      ],
    }
    const issues: Finding[] = []
    geometry(w, (f) => issues.push(f))
    assert.equal(
      issues.some((f) => f.code === 'ball-wall'),
      x === 0.5,
    )
  }
})

candidate('第六阶段 · 逐件验证材料、连接、遮挡、分组和机关', () => {
  const p: Catalog = read(dir + '/index.json')
  validateCatalog(p)
  const old: Catalog = read(base + '/before/magnets/index.json')
  assert.deepEqual(p.order, old.order)
  assert.equal(p.items.length, 79)
  assert.equal(p.series.length, 8)
  assert.equal(p.items.filter((b) => b.flat).length, 38)
  assert.equal(
    p.items.reduce((n, b) => n + b.length, 0),
    585,
  )
  assert.equal(
    p.items.reduce((n, b) => n + b.needs[0] + b.needs[1], 0),
    1608,
  )
  const changed: string[] = [],
    pending: string[] = [],
    motions: string[] = []
  for (const [i, card] of p.items.entries()) {
    const w = get(card.id)
    validateWork(p, w, i)
    assert.equal(w.number, old.items[i].number)
    assert.equal(w.steps.length, card.length)
    assert.deepEqual(w.needs, card.needs)
    if (w.needs.some((n, k) => n !== old.items[i].needs[k])) changed.push(w.id)
    const issues: Finding[] = []
    geometry(w, (f) => issues.push(f))
    assert.deepEqual(
      issues.filter((x) => !['placement', 'groups', 'support', 'joint'].includes(x.code)),
      [],
      card.id,
    )
    if (issues.some((x) => x.level === 'review')) pending.push(w.id)
    if (w.motion) {
      motions.push(w.id)
      for (let j = 0; j <= 100; j++)
        assert.doesNotMatch(picture(w, { demo: j / 100 }), /NaN|Infinity|undefined/)
    }
  }
  assert.deepEqual(changed, [
    'fish',
    'bunny',
    'chick',
    'dog',
    'stego',
    'sauropod',
    'train',
    'orbiter',
    'cake',
  ])
  assert.deepEqual(pending, ['gem', 'dog', 'sauropod', 'ship', 'bridge', 'castle', 'table', 'slide'])
  assert.deepEqual(motions, ['treasure', 'fold', 'slide', 'track', 'lift', 'goal', 'maze'])
})

candidate('所有校订步骤的单片定位与成品图案', () => {
  let count = 0
  for (const id of read(dir + '/pack.json').order) {
    const w = get(id)
    for (const [step, [s, t]] of w.added.entries())
      for (const angle of w.flat ? [0] : [0, 90, 180, 270]) {
        const opts = { step, angle, shadow: false }
        const normal = picture(w, opts)
        assert.doesNotMatch(normal, /NaN|Infinity|undefined/)
        for (let focus = 0; focus < s + t; focus++) {
          const svg = picture(w, { ...opts, focus })
          assert.equal(svg.split('class="landing"').length, 2, id)
          assert.equal(svg.match(/viewBox="[^"]+"/)?.[0], normal.match(/viewBox="[^"]+"/)?.[0])
          count++
        }
      }
  }
  assert.equal(count, 4713)
  const fish = get('fish')
  assert.equal(picture(fish), picture({ ...fish, id: 'fish-fan' }))
  assert.deepEqual(fish.needs, [0, 9])
})
candidate('成人复核稿保留编号及完整中墙，未混入候选包', () => {
  const w: Work = read(base + '/hold/ankylo.json')
  const p = read(dir + '/pack.json')
  assert.ok(!p.order.includes(w.id))
  assert.equal(w.number, 33)
  assert.equal(w.steps.length, 17)
  assert.deepEqual(w.needs, [29, 11])
  assert.deepEqual(w.added[6], [2, 0])
  validateWork({ ...p, order: [w.id], featured: w.id }, w, 0)
  const issues: Finding[] = []
  geometry(w, (f) => issues.push(f))
  assert.ok(issues.every((i) => i.level === 'physical'))
})
