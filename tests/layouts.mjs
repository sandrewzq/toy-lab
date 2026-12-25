// Measure the actual Vue views with the local content installed. One gallery per viewport.
import { run } from './serve.mjs'
import { strict as assert } from 'node:assert'
import { writeFile } from 'node:fs/promises'

const devices = [
  [320, 480],
  [320, 568],
  [360, 540],
  [360, 640],
  [360, 720],
  [360, 800],
  [390, 844],
  [412, 915],
  [540, 720],
  [600, 800],
  [600, 960],
  [600, 1024],
  [700, 960],
  [768, 1024],
  [800, 1280],
]
const viewports = devices.flatMap(([w, h]) => [
  [w, h],
  [h, w],
])

async function inspect() {
  const q = (s) => document.querySelector(s)
  const all = (s) => [...document.querySelectorAll(s)]
  const view = [innerWidth, innerHeight]
  const failures = {}
  let work = 'home',
    step = 0
  const check = (ok, name) => {
    if (ok) return
    const entry = (failures[name] ??= { count: 0, first: work + ' / ' + step })
    entry.count++
  }
  const wait = async (selector, card) => {
    // While the next work is read, the previous detail intentionally stays visible.
    const ready = () =>
      q(selector) &&
      (!card || (location.hash.endsWith('/' + card.id) && q('.detail h1')?.textContent === card.name))
    await Promise.resolve()
    if (ready()) return
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        observer.disconnect()
        reject(new Error(selector + ' ' + (card?.id || '') + ' timeout on ' + location.hash))
      }, 4000)
      const observer = new MutationObserver(() => {
        if (!ready()) return
        clearTimeout(timer)
        observer.disconnect()
        resolve()
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
  }
  const tap = async (s) => {
    q(s).click()
    await Promise.resolve()
  }
  function touch(selector, visible = true) {
    for (const el of all(selector)) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      check(r.width >= 47.9 && r.height >= 47.9, selector + ' touch')
      check(el.scrollWidth <= el.clientWidth + 1, selector + ' text fits')
      check(r.left >= -1 && r.right <= innerWidth + 1, selector + ' width')
      if (visible) {
        check(r.top >= -1 && r.bottom <= innerHeight + 1, selector + ' height')
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        check(el.contains(top), selector + ' accessible')
      }
    }
  }
  const bounds = () => check(document.documentElement.scrollWidth <= view[0] + 1, 'page width')
  await wait('.card')
  const cards = all('.card').map((card) => ({
    id: card.dataset.id,
    name: card.querySelector('strong').textContent,
  }))
  const count = cards.length
  check(count === 80 && new Set(cards.map((c) => c.id)).size === 80, 'catalog')
  touch('header button')
  touch('.hero .primary')
  touch('.tools button', false)
  bounds()
  for (const trigger of [
    '.searchRow button',
    'nav [aria-label=读图指南]',
    'nav [aria-label=打印图纸]',
    'nav .settings',
  ]) {
    await tap(trigger)
    await wait('dialog[open]')
    const el = q('dialog')
    check(el.scrollWidth <= el.clientWidth + 1, trigger + ' dialog')
    await tap('.modalTitle button')
  }
  await tap('.cardLink')
  let steps = 0,
    minDrawing = Infinity,
    minWidth = Infinity,
    minSlider = Infinity
  for (let i = 0; i < count; i++) {
    await wait('.detail', cards[i])
    work = location.hash.split('/').pop()
    step = 0
    bounds()
    touch('.crumb button')
    touch('.detail .controls button')
    touch('.detail .actions button')
    if (q('.motion input')) {
      const slider = q('.motion input').getBoundingClientRect()
      minSlider = Math.min(minSlider, Math.round(slider.width))
      check(slider.width >= 64, 'slider travel')
      touch('.motion input')
    }
    const n = all('.preview').length
    await tap('.preview')
    await wait('.guide')
    for (let j = 0; j <= n; j++) {
      step = j + 1
      const el = q('.instruction')
      const r = q('.canvas .drawing').getBoundingClientRect()
      const b = q('.canvas').getBoundingClientRect()
      check(el.scrollHeight <= el.clientHeight + 1, 'instruction height')
      check(el.scrollWidth <= el.clientWidth + 1, 'instruction width')
      check(r.top >= b.top && r.bottom <= b.bottom + 1, 'drawing bounds')
      minDrawing = Math.min(minDrawing, Math.round(r.height))
      minWidth = Math.min(minWidth, Math.round(r.width))
      check(r.height >= 145 && r.width >= 210, 'drawing size')
      check(q('.guide').scrollWidth <= q('.guide').clientWidth + 1, 'guide width')
      check(q('.guide').scrollHeight <= q('.guide').clientHeight + 1, 'guide height')
      touch('.guideHead button')
      touch('.pager button')
      if (j < n) {
        check(q('.number')?.innerText === String(step), 'step number')
        steps++
        await tap('[data-test=next]')
      } else check(!q('.number'), 'finished')
    }
    await tap('.guideHead > button')
    await wait('.detail')
    if (i + 1 < count) await tap('[aria-label=下一个作品]')
  }
  check(steps === 436, 'step count')
  return { view, count, steps, minDrawing, minWidth, minSlider, failures }
}

await run(async (browser, base) => {
  const results = []
  const errors = []
  for (const [width, height] of viewports) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true })
    try {
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(base)
      const r = await page.evaluate(inspect)
      console.log(
        width + '×' + height,
        r.count,
        r.steps,
        r.minDrawing,
        r.minWidth,
        r.minSlider,
        JSON.stringify(r.failures),
      )
      results.push(r)
    } finally {
      await page.close()
    }
  }
  await writeFile(
    'reports/layouts.json',
    JSON.stringify({ chrome: browser.version(), results, errors }, null, 2),
  )
  assert.deepEqual(errors, [])
  for (const data of results) assert.deepEqual(data.failures, {}, String(data.view))
})
