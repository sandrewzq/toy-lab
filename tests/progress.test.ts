import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { validateCatalog } from '../src/validate'
import { remapLegacy, remapRebuilt } from '../src/progress'
import type { Catalog } from '../src/types'

const local = existsSync('content/magnets/index.json') && existsSync('content/origami/index.json')
const load = (id: string): Catalog => JSON.parse(readFileSync('content/' + id + '/index.json', 'utf8'))

test('升级只换算一次，收藏、完成、时间戳和隐藏作品记录保持原值', { skip: !local }, () => {
  const p = [load('magnets'), load('origami')]
  const data = {
    'magnets/fish:step': { value: 3, at: 100 },
    'magnets/fish:favorite': { value: 1, at: 110 },
    'magnets/kite:done': { value: 1, at: 120 },
    'magnets/castle:step': { value: 5, at: 140 },
    'magnets/ankylo:step': { value: 6, at: 150 },
    'origami/boat:step': { value: 7, at: 160 },
    'magnets/snail:step': { value: 3, at: 170, edition: 1 },
  }
  const previous = structuredClone(data)
  assert.ok(remapLegacy(data, p))
  assert.deepEqual(data, {
    ...previous,
    'magnets/fish:step': { value: 0, at: 100, edition: 1, restart: true },
    'magnets/castle:step': { value: 9, at: 140, edition: 1, restart: false },
    'origami/boat:step': { value: 11, at: 160, edition: 1, restart: false },
  })
  const once = structuredClone(data)
  assert.equal(remapLegacy(data, p), false)
  assert.deepEqual(data, once)
})

test('纸船十个旧位置按动作对应，拒绝倒退和越界的映射', { skip: !local }, () => {
  const p = load('origami')
  validateCatalog(p)
  assert.deepEqual(p.legacySteps?.boat, [0, 1, 2, 3, 4, 8, 10, 11, 13, 15])
  assert.equal(p.items[0].length, 17)
  for (const map of [[0, 17], [0, 1, 0], [1], [], [0, -1], [0, 0.5]])
    assert.throws(() => validateCatalog({ ...p, legacySteps: { boat: map } }))
})

test('改版只回到首个变动步骤，保留未受影响的单片进度和完成记录', { skip: !local }, () => {
  const packs = [load('magnets')]
  const data = {
    'magnets/cake:step': { value: 19, piece: 1, at: 7, edition: 1 },
    'magnets/cake:done': { value: 1, at: 8 },
    'magnets/rescue:step': { value: 12, piece: 1, at: 11, edition: 1 },
    'magnets/dog:step': { value: 1, piece: 1, at: 14, edition: 1 },
    'magnets/jet:step': { value: 10, at: 15, edition: 1 },
    'magnets/maze:step': { value: 6, at: 21 },
  }
  const done = data['magnets/cake:done']
  remapLegacy(data, packs)
  assert.ok(remapRebuilt(data, packs))
  assert.deepEqual(data['magnets/cake:step'], { value: 0, at: 7, edition: 2, restart: true })
  assert.deepEqual(data['magnets/rescue:step'], { value: 10, at: 11, edition: 2, restart: false })
  assert.deepEqual(data['magnets/dog:step'], { value: 1, piece: 1, at: 14, edition: 2 })
  assert.equal(data['magnets/jet:step'].value, 9)
  assert.equal(data['magnets/maze:step'].value, 0)
  assert.equal(data['magnets/cake:done'], done)
  assert.equal(remapRebuilt(data, packs), false)
})
