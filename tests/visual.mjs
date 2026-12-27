// Run with tsx after a production build. --original requires a separate historical import.
// Compare the new on-screen textures with the original vector tiles in the same Chrome process.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { launch } from '../scripts/browser.mjs'
import { defs, screenDefs, picture } from '../src/renderers/magnets.ts'

const load = async (path) => JSON.parse(await readFile(path, 'utf8'))
const current = !process.argv.includes('--original')
const textures = await load('dist/tiles.json')
const variants = []
if (current) {
  const pack = await load('dist/content/magnets/index.json')
  for (const id of pack.order) {
    const work = await load('dist/content/magnets/works/' + id + '.json')
    variants.push({ work, view: {} })
    work.steps.forEach((_, step) => variants.push({ work, view: { step, shadow: false } }))
  }
  assert.equal(variants.length, 413)
} else {
  const { checks } = await load('tests/baseline.json')
  for (const { id, examples } of checks) {
    const work = await load('content/.reference/magnets/works/' + id + '.json')
    for (const [view] of examples) variants.push({ work, view })
  }
  assert.equal(variants.length, 594)
}
const cols = 4,
  rows = 4,
  w = 360,
  h = 264
const batch = rows * cols
const viewport = { width: cols * w, height: rows * h }
const browser = await launch()
async function makePage(definitions) {
  const page = await browser.newPage({ viewport })
  await page.setContent(`<style>
 body{margin:0;background:white} main{display:grid;grid-template-columns:repeat(${cols},1fr)}
 section{height:${h}px;overflow:hidden;padding:10px;box-sizing:border-box}
 .toy{display:block;width:100%;height:100%}
 </style>${definitions}<main></main>`)
  await page.evaluate(() =>
    Promise.all(Array.from(document.querySelectorAll('defs image'), (e) => e.decode())),
  )
  return page
}
async function render(page, markup) {
  await page.evaluate((html) => {
    document.querySelector('main').innerHTML = html
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  }, markup)
  const png = await page.screenshot()
  return sharp(png).removeAlpha().raw().toBuffer()
}
function score(oldPixels, newPixels, index) {
  let difference = 0,
    ink = 0
  for (let y = 0; y < h; y++) {
    const start = ((Math.floor(index / cols) * h + y) * viewport.width + (index % cols) * w) * 3
    for (let i = start; i < start + w * 3; i++) {
      difference += Math.abs(oldPixels[i] - newPixels[i])
      if (newPixels[i] < 240) ink++
    }
  }
  return { mae: Number((difference / (w * h * 3)).toFixed(3)), ink }
}
try {
  const oldPage = await makePage(defs())
  const newPage = await makePage(screenDefs(textures))
  const results = []
  for (let start = 0; start < variants.length; start += batch) {
    const cases = variants.slice(start, start + batch)
    const markup = cases
      .map(({ work, view }) => '<section>' + picture(work, view) + '</section>')
      .join('')
    const vectors = await render(oldPage, markup)
    const screen = await render(newPage, markup)
    for (const [index, { work, view }] of cases.entries()) {
      results.push({ id: work.id, view, ...score(vectors, screen, index) })
    }
  }
  const summary = {
    chrome: browser.version(),
    size: [w, h],
    count: results.length,
    mean: Number((results.reduce((n, r) => n + r.mae, 0) / results.length).toFixed(3)),
    worst: results.reduce((a, b) => (a.mae > b.mae ? a : b)),
  }
  console.log(JSON.stringify(summary))
  await mkdir('reports', { recursive: true })
  await writeFile(
    current ? 'reports/visual-current.json' : 'reports/visual.json',
    JSON.stringify({ ...summary, results }, null, 2),
  )
  for (const result of results) {
    assert(result.ink > 100, 'Blank drawing: ' + result.id)
    assert(result.mae < 5, 'Large pixel difference: ' + JSON.stringify(result))
  }
} finally {
  await browser.close()
}
