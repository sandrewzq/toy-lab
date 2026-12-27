import { run } from './serve.mjs'
import { tablet } from '../scripts/browser.mjs'
import { writeFile } from 'node:fs/promises'
const rounds = 3
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)]
await run(async (browser, base) => {
  const compare = Boolean(process.argv[2] || process.env.SOURCE)
  const runs = compare ? { original: [], offline: [] } : { offline: [] }
  for (let i = 0; i < rounds; i++) {
    const names = Object.keys(runs)
    for (const name of i % 2 ? names.reverse() : names) {
      const context = await browser.newContext(tablet)
      try {
        const p = await context.newPage()
        await p.addInitScript(() => {
          performance.setResourceTimingBufferSize(600)
          window.readyAt = new Promise((resolve) => {
            const observer = new MutationObserver(() => {
              const original = location.pathname === '/original.html'
              if (!original) document.querySelector('[data-pack=magnets]')?.click()
              if (document.querySelectorAll('.card').length !== (original ? 80 : 36)) return
              observer.disconnect()
              const imgs = [...document.images].filter((x) => x.getBoundingClientRect().top < innerHeight)
              Promise.all(imgs.map((x) => x.decode())).then(() =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now()))),
              )
            })
            observer.observe(document, { childList: true, subtree: true })
          })
        })
        const response = await p.goto(base + (name === 'original' ? '/original.html' : '/'), {
          waitUntil: 'domcontentloaded',
        })
        if (!response?.ok()) throw new Error('页面读取失败 · ' + name)
        const stats = await p.evaluate(async () => {
          const start = await window.readyAt
          const dom = document.querySelectorAll('*').length
          const requests = performance.getEntriesByType('resource').length
          const frames = []
          const max = document.documentElement.scrollHeight - innerHeight
          await new Promise((resolve) => {
            let i = 0,
              prev = 0
            const loop = () => {
              const now = performance.now()
              if (i) frames.push(now - prev)
              if (i === 120) {
                resolve()
                return
              }
              prev = now
              window.scrollTo(0, max * ((i + 1) / 120))
              i++
              requestAnimationFrame(loop)
            }
            requestAnimationFrame(loop)
          })
          frames.sort((a, b) => a - b)
          const fmt = (n) => Math.round(n * 10) / 10
          return {
            readyMs: fmt(start),
            dom,
            requests,
            meanMs: fmt(frames.reduce((a, x) => a + x, 0) / frames.length),
            p95Ms: fmt(frames[Math.ceil(frames.length * 0.95) - 1]),
            over33ms: frames.filter((n) => n > 33.33).length,
          }
        })
        console.log(name, stats)
        runs[name].push(stats)
      } finally {
        await context.close()
      }
    }
  }
  const summary = Object.fromEntries(
    Object.entries(runs).map(([k, v]) => [
      k,
      Object.fromEntries(Object.keys(v[0]).map((metric) => [metric, median(v.map((r) => r[metric]))])),
    ]),
  )
  await writeFile(
    'reports/perf.json',
    JSON.stringify({ version: browser.version(), tablet, rounds, summary, runs }, null, 2),
  )
  console.table(summary)
})
