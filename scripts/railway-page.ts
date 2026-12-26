// The optional single-file viewer uses the very same compiled pack as the app.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, mkdtemp, rename, rm } from 'node:fs/promises'
import { generate, prepareRailway } from './content'
import type { Catalog } from '../src/types'
const base = process.argv[2] || 'dist'
const read = (path: string) => readFile(base + '/' + path, 'utf8')
const image = async (path: string) =>
  'data:image/webp;base64,' + (await readFile(base + '/' + path)).toString('base64')
// Preserve standalone previews on a sample-only checkout without changing its library.
if (base === '.tools/railway-dist') {
  const manifest = 'content/packs.json'
  const packs = JSON.parse(await read(manifest))
  if (!packs.some((p: { id: string }) => p.id === 'railway')) {
    const staging = await mkdtemp(base + '/.wood-')
    try {
      await prepareRailway(staging, false)
      const extra = await generate(staging)
      await rename(staging + '/railway', base + '/content/railway')
      await writeFile(base + '/' + manifest, JSON.stringify([...packs, ...extra]))
    } finally {
      await rm(staging, { recursive: true, force: true })
    }
  }
}
const index: Catalog = JSON.parse(await read('content/railway/index.json'))
const files: Record<string, unknown> = {
  '/content/packs.json': [{ id: index.id, revision: index.revision }],
  '/content/railway/index.json': index,
}
const thumbs: Record<string, string> = {}
for (const id of index.order) {
  const work = JSON.parse(await read('content/railway/works/' + id + '.json'))
  files['/content/railway/works/' + work.id + '.json'] = work
  thumbs[work.id] = await image('content/railway/thumbs/' + work.id + '.webp')
}
const page = await read('index.html')
const logo = await image('logo.webp')
const js = (await read(page.match(/src="\.\/(assets\/[^"]+\.js)"/)![1]))
  .replaceAll('../logo.webp', logo)
  .replaceAll('</script', '<\\/script')
const digest = createHash('sha256').update(js).digest('base64')
const css = await read(page.match(/href="\.\/(assets\/[^"]+\.css)"/)![1])
const data = JSON.stringify({ files, thumbs }).replaceAll('<', '\\u003c')
await mkdir('reports', { recursive: true })
await writeFile(
  'reports/木质轨道试搭.html',
  page
    .replaceAll('./logo.webp', logo)
    .replace("script-src 'self'", "script-src 'sha256-" + digest + "'")
    .replace(
      /<script type="module".*?<\/script>/,
      () =>
        `<script type="application/json" id="offline-pack">${data}</script><script type="module">${js}</script>`,
    )
    .replace(/<link rel="stylesheet".*?>/, () => `<style>${css}</style>`),
)
