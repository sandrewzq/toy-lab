import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import sharp from 'sharp'
const pkg = JSON.parse(readFileSync('content/magnets/index.json', 'utf8'))
const compact = (s) => s.replace(/\s+/g, '')
for (const [name, n] of [
  ['single', 1],
  ['selected-mono', 5],
  ['full-color', 114],
]) {
  const file = 'reports/' + name + '.pdf'
  const info = execFileSync('pdfinfo', [file], { encoding: 'utf8' })
  assert(info.includes('(A4)'))
  assert.equal(Number(info.match(/Pages:\s+(\d+)/)[1]), n)
  const pages = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' })
    .split('\f')
    .map(compact)
  assert.equal(pages.filter(Boolean).length, n)
  for (let i = 0; i < n; i++) assert(pages[i].includes(i + 1 + '/' + n), '页脚 ' + (i + 1))
  if (name === 'full-color') {
    let i = 5
    for (const b of pkg.items) {
      const steps = JSON.parse(readFileSync('content/magnets/works/' + b.id + '.json', 'utf8')).steps
      for (let j = 0; j < steps.length; j += 4) {
        const page = pages[i++]
        assert(page.includes(compact(b.name)), b.id)
        for (const [title] of steps.slice(j, j + 4))
          assert(page.includes(compact(title)), b.id + ' ' + title)
      }
    }
    assert.equal(i, 114)
  }
  const bytes = execFileSync(
    'pdftoppm',
    ['-scale-to', '850', '-f', String(n), '-l', String(n), '-singlefile', '-png', file],
    { maxBuffer: 8e6 },
  )
  const { data } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let color = 0,
    ink = 0
  for (let i = 0; i < data.length; i += 3) {
    if (Math.abs(data[i] - data[i + 1]) > 3 || Math.abs(data[i] - data[i + 2]) > 3) color++
    if (data[i] < 230) ink++
  }
  assert(ink > 2000)
  if (name.endsWith('mono')) assert.equal(color, 0)
  else assert(color > 500)
  console.log(name, n + ' 页，末页非白像素 ' + ink + '，彩色像素 ' + color)
}
