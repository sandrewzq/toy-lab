// Exercise every work and step at two animation frames per action on a dedicated emulator.
// The test uses WebView clicks and modifies local guide progress.
import { id, serial, shell, read, start, forwardOff } from './android-device.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const phone = process.argv.includes('--phone')
const version = shell('dumpsys', 'package', id).match(/versionName=(\S+)/)?.[1]
assert(version)
assert.equal(shell('cmd', 'connectivity', 'airplane-mode'), 'enabled')
async function init() {
  performance.setResourceTimingBufferSize(3000)
  const q = (s) => document.querySelector(s),
    all = (s) => Array.from(document.querySelectorAll(s))
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()))
  const paint = async () => {
    await frame()
    await frame()
  }
  const ids = all('.card').map((c) => c.dataset.id),
    initial = q('.grid')
  const check = (ok, detail) => {
    if (!ok) throw Error(detail + ' ' + location.hash)
  }
  async function enter(s, target) {
    q(s).click()
    for (let i = 0; i < 300; i++) {
      if (q(target)?.getClientRects().length) {
        await paint()
        return
      }
      await frame()
    }
    throw Error('did not show ' + target + ' at ' + location.hash)
  }
  function visible(sel) {
    const svg = q(sel + ' svg.toy'),
      faces = all(sel + ' svg.toy use')
    check(svg?.getBoundingClientRect().height > 90, 'drawing size')
    check(faces.length > 0 && faces.every((f) => f.getBBox().width > 0), 'tile missing')
    return faces.length
  }
  window.checkWork = async (n) => {
    const id = ids[n]
    await enter('[data-id=' + id + '] .cardLink', '.detail')
    check(location.hash.endsWith('/' + id), 'wrong work ' + id)
    const pieces = visible('.cover')
    const count = all('.preview').length
    await enter('.preview', '.guide')
    for (let i = 1; i <= count; i++) {
      check(q('.guide .number')?.innerText === String(i), 'wrong step ' + i)
      visible('.guide')
      q('[data-test=next]').click()
      await paint()
    }
    check(!q('.guide .number'), 'expected end')
    visible('.guide')
    await enter('.guideHead>button', '.detail')
    await enter('.crumb>button', '.gallery')
    check(q('.grid') === initial && !q('.drawing,.guide,.detail,.preview,#paper'), 'teardown')
    return { id, steps: count, pieces, tiles: all('defs image').length, nodes: all('*').length }
  }
  return [innerWidth, innerHeight, ids.length]
}
try {
  const pid = await start()
  const [width, height, count] = await read('(' + init.toString() + ')()')
  assert.equal(count, 80)
  assert.equal(phone, width < height, 'Select portrait for --phone and landscape for a tablet')
  const results = []
  for (let i = 0; i < count; i++) {
    const result = await read('checkWork(' + i + ')')
    assert.equal(result.tiles, 22)
    results.push(result)
    if ((i + 1) % 20 === 0) console.log(serial, i + 1, result.id, result.nodes)
  }
  const tiles = await read(
    'performance.getEntriesByType("resource").filter(e=>e.name.endsWith("/tiles.json")).length',
  )
  assert.equal(tiles, 1)
  const steps = results.reduce((n, r) => n + r.steps, 0)
  assert.equal(steps, 436)
  assert.equal(new Set(results.map((r) => r.id)).size, 80)
  assert.equal(shell('pidof', id), pid)
  await mkdir('reports', { recursive: true })
  const report = { version, width, height, count, steps, textureReads: tiles, sameProcess: true, results }
  await writeFile(
    'reports/android-' + (phone ? 'phone-' : 'tablet-') + 'sweep.json',
    JSON.stringify(report, null, 2),
  )
  console.log('PASS', serial, count, steps, tiles)
} finally {
  forwardOff()
}
