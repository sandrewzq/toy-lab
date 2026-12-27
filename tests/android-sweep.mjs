// Exercise every work and step at two animation frames per action on a dedicated emulator.
// The test uses WebView clicks and modifies local guide progress.
import { id, serial, shell, read, start, forwardOff } from './android-device.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const phone = process.argv.includes('--phone')
const quick = process.argv.includes('--quick')
const quickIds = ['fish', 'star', 'castle', 'treasure', 'slide', 'cake', 'maze', 'garage', 'delivery', 'farmcart', 'camper', 'jet', 'biplane', 'rescue', 'igloo', 'race', 'crystal', 'zigzag', 'capsule', 'pinball', 'express', 'bell']
const version = shell('dumpsys', 'package', id).match(/versionName=(\S+)/)?.[1]
assert(version)
assert.equal(shell('cmd', 'connectivity', 'airplane-mode'), 'enabled')
async function init(sample) {
  performance.setResourceTimingBufferSize(3000)
  const q = (s) => document.querySelector(s),
    all = (s) => Array.from(document.querySelectorAll(s))
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()))
  const paint = async () => {
    await frame()
    await frame()
  }
  const cards = all('.card')
  const ids = sample
    ? sample.map((id) => cards.find((c) => c.dataset.id === id)?.dataset.id).filter(Boolean)
    : cards.map((c) => c.dataset.id)
  const initial = q('.grid')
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
    const previews = all('.preview .diagram > img')
    if (count > 10) {
      check(previews.length === count, 'missing previews')
      await Promise.all(previews.map(async (img, step) => {
        check(img.src.endsWith('/previews/' + id + '/' + step + '.webp'), 'preview order')
        img.loading = 'eager'
        await img.decode()
        check(img.naturalWidth > 0 && img.naturalHeight > 0, 'blank preview')
      }))
    }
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
    check(q('.grid') === initial && !q('.drawing,.guide,.detail,.preview'), 'teardown')
    return { id, steps: count, previews: previews.length, pieces, tiles: all('defs image').length, nodes: all('*').length }
  }
  return [innerWidth, innerHeight, ids.length, ids]
}
try {
  const pid = await start()
  const [width, height, count, ids] = await read(
    '(' + init.toString() + ')(' + JSON.stringify(quick ? quickIds : null) + ')',
  )
  assert.equal(ids.length, count)
  if (!quick) assert.equal(count, 36)
  assert.equal(phone, width < height, 'Select portrait for --phone and landscape for a tablet')
  const results = []
  for (let i = 0; i < count; i++) {
    const result = await read('checkWork(' + i + ')')
    assert.equal(result.tiles, 66)
    results.push(result)
    if ((i + 1) % 20 === 0) console.log(serial, i + 1, result.id, result.nodes)
  }
  const tiles = await read(
    'performance.getEntriesByType("resource").filter(e=>e.name.endsWith("/tiles.json")).length',
  )
  assert.equal(tiles, 1)
  const steps = results.reduce((n, r) => n + r.steps, 0)
  assert(steps > 0)
  if (!quick) assert.equal(steps, 377)
  if (quick) assert.deepEqual(results.map((r) => r.id), ids)
  else assert.equal(new Set(results.map((r) => r.id)).size, 36)
  assert.equal(shell('pidof', id), pid)
  await mkdir('reports', { recursive: true })
  const report = { version, width, height, count, steps, textureReads: tiles, sameProcess: true, results }
  await writeFile(
    'reports/android-' + (phone ? 'phone-' : 'tablet-') + 'sweep' + (quick ? '-quick' : '') + '.json',
    JSON.stringify(report, null, 2),
  )
  console.log('PASS', serial, count, steps, tiles, quick ? '(quick)' : '')
} finally {
  forwardOff()
}
