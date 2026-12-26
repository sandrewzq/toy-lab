import { mkdir, readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import sharp from 'sharp'
import type { Catalog, Work } from '../src/types'
import { previewPath, previewView } from '../src/preview'
import { defs, picture } from '../src/renderers/magnets'

const root = process.argv[2] || 'dist'
const json = async (file: string) => JSON.parse(await readFile(root + '/content/' + file, 'utf8'))
const stock = defs().match(/<defs>.*<\/defs>/s)![0]
let count = 0
for (const { id } of await json('packs.json')) {
  const pack: Catalog = await json(id + '/index.json')
  if (pack.renderer !== 'magnets') continue
  for (const key of pack.order) {
    const work: Work = await json(id + '/works/' + key + '.json')
    if (!previewPath(id, work, 0)) continue
    await mkdir(dirname(root + previewPath(id, work, 0)), { recursive: true })
    for (const step of work.steps.keys()) {
      const svg = picture(work, previewView(work, step))
        .replace('<svg ', '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ')
        .replace('><', '>' + stock + '<')
        .replaceAll('<use href=', '<use xlink:href=')
      await sharp(Buffer.from(svg), { density: 144 })
        .resize({ width: 560, height: 448, fit: 'inside' })
        .webp({ quality: 88, alphaQuality: 100 })
        .toFile(root + previewPath(id, work, step))
      count++
    }
  }
}
console.log('长教程步骤预览', count)
