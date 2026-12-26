// Run against the offline debug APK in a dedicated emulator in landscape.
// This changes local progress, launches the app and resets its Android frame counters.
import { strict as assert } from 'node:assert'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdir, writeFile } from 'node:fs/promises'
import { id, shell, read, start, forwardOff, tap, wait, drag, back } from './android-device.mjs'
const version = shell('dumpsys', 'package', id).match(/versionName=(\S+)/)?.[1]
assert(version)
assert.equal(shell('cmd', 'connectivity', 'airplane-mode'), 'enabled')
const trial = process.argv[2] || '1'
assert(/^\d+$/.test(trial))
const output = `reports/perf-android-${version}-${trial}.json`
const run = (fn) => read('(' + fn.toString() + ')()')
const events = []

// Collect both Chromium animation callback intervals and Android UI frame deadlines.
function counters() {
  const text = shell('dumpsys', 'gfxinfo', id)
  const number = (re) => Number(text.match(re)?.[1])
  const gfx = {
    total: number(/Total frames rendered: (\d+)/),
    jank: number(/Janky frames: (\d+)/),
    p50: number(/50th percentile: (\d+)/),
    p95: number(/95th percentile: (\d+)/),
    p99: number(/99th percentile: (\d+)/),
  }
  assert(gfx.total > 0 && Number.isFinite(gfx.p95))
  return gfx
}
async function measure(stage, job) {
  shell('dumpsys', 'gfxinfo', id, 'reset')
  const before = await read('images()')
  const details = await job()
  await delay(280)
  const gfx = counters()
  const resources = await read('images()')
  for (const key of Object.keys(resources)) resources[key] -= before[key]
  events.push({ stage, ...details, resources, gfx })
  console.log(stage, JSON.stringify({ ...details, resources, gfx }))
}

// Evaluate repeated actions within WebView to keep ADB transport out of frame interval measurements.
function prepare() {
  performance.setResourceTimingBufferSize(4500)
  const q = (s) => document.querySelector(s)
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now())))
  const paint = async () => {
    await frame()
    return frame()
  }
  async function route(source, target) {
    const start = performance.now()
    q(source).click()
    for (let i = 0; i < 400; i++) {
      if (q(target)?.offsetHeight) return Math.round((await paint()) - start)
      await pause(5)
    }
    throw Error(target + ' did not appear')
  }
  async function intervals(count, action) {
    let t = await paint()
    const gaps = []
    for (let i = 0; i < count; i++) {
      action(i)
      const n = await frame()
      gaps.push(n - t)
      t = n
    }
    gaps.sort((a, b) => a - b)
    return {
      avg: Math.round((gaps.reduce((a, b) => a + b, 0) * 10) / count) / 10,
      p95: Math.round(gaps[Math.ceil(count * 0.95) - 1]),
      max: Math.round(gaps.at(-1)),
      slow: gaps.filter((n) => n > 33.33).length,
    }
  }
  function scrollPage(count) {
    const height = document.documentElement.scrollHeight - innerHeight
    if (height <= 0) throw Error('No scroll area')
    return intervals(count, (i) => scrollTo(0, (height * (i + 1)) / count))
  }
  function images() {
    const entries = performance.getEntriesByType('resource')
    const count = (part) => entries.filter((e) => e.name.includes(part)).length
    return { thumbs: count('/thumbs/'), works: count('/works/'), tiles: count('/tiles.json') }
  }
  Object.assign(window, { q, route, paint, pause, intervals, scrollPage, images })
  return {
    viewport: [innerWidth, innerHeight, devicePixelRatio],
    webview: navigator.userAgent.match(/Chrome\/(\S+)/)?.[1],
  }
}
async function browse() {
  const list = []
  for (const id of ['fish', 'whale', 'stego', 'castle', 'town', 'castle']) {
    const open = await route('[data-id=' + id + '] .cardLink', '.detail')
    await pause(170)
    const back = await route('.crumb>button', '.gallery')
    await pause(200)
    list.push({ id, open, back })
  }
  return { list }
}
async function guide() {
  const n = document.querySelectorAll('.preview').length
  const steps = [await route('.preview', '.guide')]
  const turns = []
  async function click(s) {
    const start = performance.now()
    q(s).click()
    return Math.round((await paint()) - start)
  }
  await pause(120)
  for (let i = 0; i < n; i++) {
    steps.push(await click('[data-test=next]'))
    await pause(120)
  }
  if (q('.number') || !q('.guide')) throw Error('Incomplete guide')
  for (let i = 0; i < 4; i++) {
    turns.push(await click('[data-test=turn]'))
    await pause(100)
  }
  return { steps, turns }
}
async function test() {
  const info = await run(prepare)
  const [width, height, scale] = info.viewport
  assert(width > height, 'Use a landscape emulator')
  await measure('scroll', () => run(() => scrollPage(120)))
  await read('scrollTo(0,0)')
  await delay(400)
  await measure('browse', () => run(browse))
  await read("route('[data-id=town] .cardLink','.detail')")
  await delay(300)
  await measure('previews', () => run(() => scrollPage(60)))
  await read('scrollTo(0,0)')
  await delay(400)
  await measure('steps', () => run(guide))
  await read("route('.guideHead>button','.detail')")
  await delay(200)
  await read("route('.crumb>button','.gallery')")
  await delay(220)
  await read("route('[data-id=treasure] .cardLink','.motion')")
  await delay(300)
  await measure('motion', () =>
    run(() =>
      intervals(90, (i) => {
        const slider = q('.motion input')
        slider.value = i
        slider.dispatchEvent(new Event('input'))
      }),
    ),
  )
  // Exercise the Android touch pipeline separately, including browser hit testing and composition.
  await measure('drag', async () => {
    await drag('.motion input', 0.86, 0.15, 900)
    const left = Number(await read('q(".motion input").value'))
    await drag('.motion input', 0.15, 0.86, 900)
    const right = Number(await read('q(".motion input").value'))
    assert(right - left > 50)
    return { left, right }
  })
  await back()
  await wait('.gallery')
  await tap('[data-id=town] .cardLink')
  await wait('.detail')
  await delay(400)
  await measure('swipe', async () => {
    const x = String(Math.round(0.5 * width * scale))
    const y = (f) => String(Math.round(f * height * scale))
    const from = await read('scrollY')
    shell('input', 'swipe', x, y(0.85), x, y(0.15), '700')
    await delay(1200)
    const to = await read('scrollY')
    assert(to - from > 300)
    return { from, to }
  })
  await back()
  await wait('.gallery')
  await mkdir('reports', { recursive: true })
  await writeFile(output, JSON.stringify({ version, ...info, events }, null, 2))
}
try {
  await start({ opensGallery: version === '1.0.3' })
  await delay(500)
  await test()
} finally {
  forwardOff()
}
