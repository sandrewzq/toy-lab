// Run only on the supplied trusted prototype, never on content packs.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import assert from 'node:assert/strict'
import { launch, source, tablet } from './browser.mjs'
const origin = source(process.argv[2])
const out = process.argv[3] || 'content/magnets'
const browser = await launch()
try {
  const page = await browser.newPage(tablet)
  await page.route(/^https?:/, (r) => r.abort())
  await page.goto(origin)
  const { pack, items, checks, scene, logo } = await page.evaluate(() => {
    if (books.length !== 80 || !books.every((b) => b.needs)) throw Error('请选择初始化后的 80 个作品版')
    const checks = []
    const specs = {
      treasure: { kind: 'hinge', max: 1.44, count: 2 },
      fold: { kind: 'accordion', start: 16, range: 49 },
      lift: { kind: 'bridge', max: 1.42 },
    }
    const items = books.map((b, i) => {
      const { motion, ...fields } = b
      const result = {
        ...fields,
        flat: !!b.flat,
        number: i + 1,
        keywords: keywords[b.id] || '',
        added: b.steps.map((_, j) => count(b.pieces.filter((f) => f.step === j))),
      }
      if (motion) {
        const { change, ...rest } = motion
        if (change && !specs[b.id]) throw Error(b.id)
        result.motion = {
          ...rest,
          ...(change ? specs[b.id] : { kind: 'ball' }),
        }
      }
      // Reference poses and every projected step are captured before serialization.
      const examples = [
        {},
        ...b.steps.map((_, step) => ({ step, shadow: false })),
        ...(!b.flat ? [{ angle: 90 }] : []),
        ...(motion ? [0, 0.25, 0.5, 0.75, 1].map((demo) => ({ demo })) : []),
      ]
      checks.push({
        id: b.id,
        examples: examples.map((opts) => [opts, picture(b.id, opts)]),
      })
      return result
    })
    return {
      items,
      checks,
      scene: scene(),
      logo: logo(),
      pack: {
        schema: 1,
        id: 'magnets',
        name: '磁力片',
        title: '磁力片拼搭手册',
        renderer: 'magnets',
        version: '1.0.0',
        series,
        materials: ['方片', '三角片'],
        unit: '片',
        featured: 'castle',
        order: items.map((b) => b.id),
      },
    }
  })
  assert.deepEqual(
    [
      pack.series.length,
      items.length,
      items.filter((b) => b.flat).length,
      items.filter((b) => !b.flat).length,
      items.reduce((n, b) => n + b.steps.length, 0),
      items.reduce((n, b) => n + b.pieces.length, 0),
    ],
    [8, 80, 37, 43, 436, 1646],
  )
  const hash = (x) => createHash('sha256').update(x).digest('hex')
  const save = async (path, data) => writeFile(path, JSON.stringify(data, null, 2) + '\n')
  for (const dir of [out + '/works', out + '/assets', 'tests', 'public'])
    await mkdir(dir, { recursive: true })
  await save(out + '/pack.json', pack)
  for (const b of items) {
    if (!/^[a-z][a-z0-9-]*$/.test(b.id)) throw Error(b.id)
    await save(out + '/works/' + b.id + '.json', b)
  }
  await save('tests/baseline.json', {
    source: hash(await readFile(fileURLToPath(origin))),
    checks: checks.map(({ id, examples }, i) => ({
      id,
      data: hash(JSON.stringify(items[i])),
      examples: examples.map(([opts, svg]) => [
        opts,
        hash(svg.replace(/-?\d+\.\d{9,}(?:e[+-]?\d+)?/g, (n) => String(+Number(n).toFixed(8)))),
      ]),
    })),
  })
  for (const [name, svg] of Object.entries({ scene, logo }))
    await writeFile(
      'public/' + name + '.svg',
      svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '),
    )
  const pdf = join(dirname(fileURLToPath(origin)), '磁力片拼搭手册·80个作品·A4打印版.pdf')
  await copyFile(pdf, out + '/assets/manual.pdf')
  console.log(
    '已导入',
    pack.series.length,
    '个系列',
    items.length,
    '个作品，保存',
    checks.flatMap((c) => c.examples).length,
    '组原型投影用于回归测试',
  )
} finally {
  await browser.close()
}
