import { pack, works } from '../scripts/railway'
import { checkWork } from '../scripts/review/checks'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  routes,
  bridgeKit,
  openings,
  pierRadius,
  spanCount,
  layout,
  reference,
  closure,
  measure,
  counts,
  isElevated,
  validateRoute,
  inventoryNeeds,
} from '../src/railway/geometry'
import { railway } from '../src/railway/draw'

test('花生环线接合面闭合，改变弯角会同时留下位置与方向误差', () => {
  const [peanut] = layout(routes.peanut)
  assert.equal(peanut.length, 16)
  assert.ok(closure(peanut).gap < 1e-8)
  assert.ok(closure(peanut).angle < 1e-8)
  assert.deepEqual(counts(routes.peanut.groups.flat()), [0, 0, 8, 8, 0])
  assert.ok(measure({ long: 223, large: 211 }).gap < 1e-8)
  assert.ok(measure({ angle: 44 }).gap > 1)
  assert.ok(Math.abs(measure({ angle: 44 }).angle - 8) < 1e-8)
})
test('立体跨线桥是一条连续的 8 字环线，最后一块接回第一块', () => {
  const paths = layout(routes.crossing)
  assert.equal(paths.length, 1)
  const [path] = paths
  assert.equal(path.length, 16)
  for (const [i, t] of path.entries()) {
    const next = path[(i + 1) % path.length]
    assert.ok(t.end.every((x, j) => Math.abs(x - next.start[j]) < 1e-6))
    assert.ok(Math.abs(Math.cos(t.exit - next.heading) - 1) < 1e-8)
  }
  const upper = path.filter(isElevated)
  assert.deepEqual(
    upper.map((t) => [t.kind, t.start[2], t.end[2]]),
    [
      ['up', 0, 64],
      ['down', 64, 0],
    ],
  )
  const added = routes.crossing.groups.map(counts)
  validateRoute(routes.crossing, added, false)
  const bad = structuredClone(routes.crossing)
  bad.groups[2] = ['up', 'up']
  assert.throws(() => validateRoute(bad, added, false))
  assert.throws(() => validateRoute(routes.crossing, added.slice(1), false))
  assert.deepEqual(inventoryNeeds(counts(routes.crossing.groups.flat()), true), [2, 0, 12, 0, 1, 1])
  assert.ok(measure({ large: 216 }).bridge.gap < 1e-6)
  assert.ok(Math.abs(measure({}).bridge.gap - 28 * Math.SQRT2) < 1e-6)
  assert.ok(measure({ large: 216, ramp: 210 }).bridge.gap > 10)
  assert.equal(measure({}).matched, false)
  assert.equal(measure({ large: 216 }).matched, true)
})
test('所有非相邻轨道的平面重叠都集中在两个坡顶和下方两块长直的接缝', () => {
  const [path] = layout(routes.crossing)
  const samples = path.map((t) => Array.from({ length: 65 }, (_, i) => t.point((t.length * i) / 64)))
  const overlaps = []
  for (const [i, points] of samples.entries()) {
    for (let j = i + 2; j < path.length; j++) {
      if (i === 0 && j === path.length - 1) continue
      const other = samples[j]
      let overlap = false
      for (const [x, y, z] of points)
        for (const [u, v, h] of other) {
          if (Math.hypot(x - u, y - v) >= reference.width) continue
          overlap = true
          assert.ok(h - z > reference.thickness)
        }
      if (overlap) overlaps.push([i, j])
    }
  }
  assert.deepEqual(overlaps, [
    [0, 8],
    [0, 9],
    [1, 8],
    [1, 9],
  ])
})
test('桥洞实测值优先，区分待测、碰顶、触边与坡顶反接', () => {
  const empty = measure({})
  assert.equal(empty.space, reference.rise - reference.thickness)
  assert.equal(empty.vertical, null)
  assert.equal(empty.lateral, null)
  assert.equal(empty.joints, '待核对')
  const check = measure({ clearance: 46, trainHeight: 48, opening: 42, trainWidth: 42, left: 'socket' })
  assert.equal(check.vertical, -2)
  assert.equal(check.lateral, 0)
  assert.equal(check.joints, '反接')
  assert.equal(measure({ left: 'plug', right: 'socket' }).joints, '匹配')
  assert.equal(measure({ clearance: 0, trainHeight: 38 }).vertical, -38)
})
test('全部路线逐块显示时，每次只有一块新增，桥下不包含上层轨道', () => {
  for (const route of Object.values(routes)) {
    for (const [step, group] of route.groups.entries())
      for (const focus of group.keys()) {
        const svg = railway(route, { step, focus })
        assert.equal(svg.match(/data-state="next"/g)?.length, 1)
        assert.doesNotMatch(svg, /NaN|Infinity/)
      }
  }
  assert.equal(railway(routes.crossing, { camera: 'lower' }).match(/data-piece=/g)?.length, 14)
})

const inventory = {
  peanut: [0, 0, 8, 8, 0],
  flower: [0, 0, 4, 12, 0],
  hill: [2, 0, 0, 8, 2],
  hairpin: [0, 0, 0, 8, 2],
  corner: [2, 0, 4, 4, 2],
  station: [4, 2, 0, 8, 2],
  peaks: [0, 0, 8, 0, 4],
}
for (const id of Object.keys(inventory) as (keyof typeof inventory)[]) {
  test(id + ' 用料、接头、层高和方向一致，沿途没有平面相撞', () => {
    const route = routes[id]
    const paths = layout(route)
    const [path] = paths
    assert.equal(paths.length, 1)
    assert.equal(route.groups.length, 4)
    assert.deepEqual(counts(route.groups.flat()), inventory[id])
    const slopes = inventory[id][4]
    validateRoute(route, route.groups.map(counts), slopes === 0)
    assert.throws(() => validateRoute(route, route.groups.map(counts), slopes !== 0))
    assert.ok(closure(path).gap < 1e-8 && closure(path).angle < 1e-8)
    for (const [i, part] of path.entries()) {
      const next = path[(i + 1) % path.length]
      assert.ok(part.end.every((coord, k) => Math.abs(coord - next.start[k]) < 1e-8))
      assert.ok(Math.abs(Math.cos(part.exit - next.heading) - 1) < 1e-8)
    }
    for (const kind of ['up', 'down'])
      assert.equal(path.filter((t) => t.kind === kind).length, slopes / 2)
    assert.equal(path[0].start[2], 0)
    assert.ok(path.every((t) => t.end[2] === 0 || t.end[2] === reference.rise))
    const samples = path.map((t) => Array.from({ length: 33 }, (_, i) => t.point((t.length * i) / 32)))
    for (const [i, points] of samples.entries()) {
      for (let j = i + 2; j < samples.length; j++) {
        if (i === 0 && j === samples.length - 1) continue
        for (const [x, y] of points)
          for (const [u, v] of samples[j])
            assert.ok(Math.hypot(x - u, y - v) >= reference.width, id + ' ' + i + ' / ' + j)
      }
    }
  })
}
test('翻山环线两坡与直道的水平距离应相等', () => {
  assert.ok(Math.abs(measure({ ramp: 210 }, routes.hill).gap - 12) < 1e-8)
  assert.ok(measure({ ramp: 210, long: 210 }, routes.hill).gap < 1e-8)
})

test('高架转弯、平直站台与双峰的支撑只出现在高处接头', () => {
  const highJoints = { hairpin: [0, 1, 2, 3, 4], corner: [0, 1, 2], station: [0, 1], peaks: [0, 6] }
  for (const id of Object.keys(highJoints) as (keyof typeof highJoints)[]) {
    const route = routes[id]
    const [ts] = layout(route)
    assert.deepEqual(
      ts.flatMap((t, i) => (t.end[2] > 0 ? [i] : [])),
      highJoints[id],
    )
    assert.equal(railway(route).match(/data-support=/g)?.length, highJoints[id].length)
    assert.doesNotMatch(railway(route, { camera: 'top' }), /data-support=/)
    assert.equal(railway(route, { step: 0, focus: 0 }).match(/data-support=/g)?.length, 1)
    assert.ok(
      measure({ rise: 72, ramp: 229, long: 229, short: 123, large: 199, small: 115 }, route).gap < 1e-8,
    )
  }
  assert.deepEqual(inventoryNeeds(inventory.peaks, true), [0, 0, 8, 0, 2, 2])
  assert.ok(Math.abs(measure({ ramp: 210 }, routes.station).gap - 12) < 1e-8)
  assert.ok(Math.abs(measure({ ramp: 210 }, routes.corner).gap - 6 * Math.SQRT2) < 1e-8)
  for (const route of [routes.hairpin, routes.peaks]) assert.ok(measure({ ramp: 210 }, route).gap < 1e-8)
})

const bridgeCases = {
  butterfly: { needs: [2, 0, 8, 4, 2], holes: 1, crossings: [[0, 8]] },
  gourd: {
    needs: [3, 2, 6, 6, 2],
    holes: 1,
    crossings: [
      [0, 10],
      [1, 10],
    ],
  },
  twin: {
    needs: [4, 0, 8, 8, 2],
    holes: 2,
    crossings: [
      [0, 14],
      [5, 13],
    ],
  },
  triple: {
    needs: [6, 0, 8, 12, 2],
    holes: 3,
    crossings: [
      [0, 20],
      [5, 19],
      [10, 18],
    ],
  },
}
for (const id of Object.keys(bridgeCases) as (keyof typeof bridgeCases)[]) {
  test(id + ' 全程闭环，每个洞口各走一次，桥墩避让下层轨道', () => {
    const route = routes[id],
      { needs, holes, crossings } = bridgeCases[id]
    validateRoute(route, route.groups.map(counts), false)
    assert.equal(spanCount(route), holes)
    assert.deepEqual(counts(route.groups.flat()), needs)
    const paths = layout(route)
    assert.equal(paths.length, 1)
    const [ts] = paths
    assert.ok(closure(ts).gap < 1e-6 && closure(ts).angle < 1e-6)
    assert.deepEqual(
      ts.filter(isElevated).map((t) => t.kind),
      ['up', ...Array(holes).fill('long'), 'down'],
    )
    const slots = openings(route, ts, bridgeKit)
    assert.equal(slots.length, holes)
    assert.ok(slots.every((h) => h.aligned && h.gap > bridgeKit.width))
    const piers = ts.filter((t) => t.end[2] > 0).map((t) => t.end)
    const samples = ts.map((t) => Array.from({ length: 49 }, (_, i) => t.point((t.length * i) / 48)))
    const overlaps = []
    for (const [i, points] of samples.entries()) {
      const t = ts[i],
        next = ts[(i + 1) % ts.length]
      assert.ok(t.end.every((coord, k) => Math.abs(coord - next.start[k]) < 1e-6))
      assert.ok(Math.abs(Math.cos(t.exit - next.heading) - 1) < 1e-6)
      if (!isElevated(t))
        for (const [x, y] of points)
          for (const [u, v] of piers) {
            assert.ok(Math.hypot(x - u, y - v) > bridgeKit.width / 2 + Math.SQRT2 * pierRadius(bridgeKit))
          }
      for (let j = i + 2; j < ts.length; j++) {
        if (i === 0 && j === ts.length - 1) continue
        let overlapsHere = false
        for (const [x, y, z] of points)
          for (const [u, v, h] of samples[j]) {
            if (Math.hypot(x - u, y - v) >= bridgeKit.width) continue
            assert.equal(h - z - bridgeKit.thickness, 52)
            overlapsHere = true
          }
        if (overlapsHere) overlaps.push([i, j])
      }
    }
    assert.deepEqual(overlaps, crossings)
    assert.equal((railway(route, { camera: 'side' }).match(/data-opening=/g) || []).length, holes)
    assert.equal((railway(route).match(/data-support=/g) || []).length, holes + 1)
    assert.equal(
      (railway(route, { camera: 'lower' }).match(/data-piece=/g) || []).length,
      ts.length - holes - 2,
    )
    assert.ok(measure({}, routes.peanut, route).bridge.gap > 1)
    const ok = measure(bridgeKit, routes.peanut, route)
    assert.ok(ok.matched && ok.bridge.gap < 1e-6)
    assert.ok(!measure({ ...bridgeKit, angle: 44 }, routes.peanut, route).matched)
  })
}

test('正式木轨图鉴包含 12 条闭环，审校时使用轨道几何和实际材料', async () => {
  assert.deepEqual(
    works.map((w) => w.id),
    pack.order,
  )
  assert.equal(pack.featured, 'crossing')
  assert.equal(works.length, 12)
  assert.deepEqual(
    works.filter((w) => w.flat).map((w) => w.id),
    ['peanut', 'flower'],
  )
  for (const [i, w] of works.entries()) {
    const issues = await checkWork(pack, w, i, '', { source: 'scripts/railway.ts' })
    assert.deepEqual(
      issues.filter((x) => x.level === 'error'),
      [],
      w.name,
    )
    assert.equal(w.steps.length, 4)
    assert.equal(w.route?.type, w.id)
  }
})
