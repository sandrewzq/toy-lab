import { readFile, writeFile, mkdir, readdir, rename } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { existsSync } from 'node:fs'
import { pack as wood, works as routes } from './railway'
import { railway } from '../src/railway/draw'
import sharp from 'sharp'
import type { Pack, Work, Card, Catalog } from '../src/types'
import { validatePack, validateWork, validateCatalog } from '../src/validate'
import { defs, picture } from '../src/renderers/magnets'
const json = async (path: string) => JSON.parse(await readFile(path, 'utf8'))
const fingerprint = (bytes: Buffer | string) =>
  createHash('sha256').update(bytes).digest('hex').slice(0, 20)
async function atomic(file: string, data: string | Buffer) {
  const tmp = file + '.tmp'
  await writeFile(tmp, data)
  await rename(tmp, file)
}
export async function generate(root: string, verify = false) {
  const packs = []
  for (const folder of await readdir(root, { withFileTypes: true })) {
    if (!folder.isDirectory() || folder.name.startsWith('.')) continue
    const dir = join(root, folder.name)
    const pack: Pack = await json(join(dir, 'pack.json'))
    validatePack(pack)
    if (pack.id !== folder.name) throw Error('目录与包名不一致')
    const items: Card[] = []
    if (!verify) await mkdir(join(dir, 'thumbs'), { recursive: true })
    const tiles = defs().match(/<defs>.*<\/defs>/s)![0]
    for (const [i, id] of pack.order.entries()) {
      const raw = await readFile(join(dir, 'works', id + '.json'))
      const b: Work = JSON.parse(raw.toString())
      validateWork(pack, b, i)
      const digest = createHash('sha256').update(raw)
      const dest = join(dir, 'thumbs', id + '.webp')
      let src: Buffer
      if (pack.renderer === 'magnets') {
        const svg = picture(b)
          .replace('<svg ', '<svg xmlns:xlink="http://www.w3.org/1999/xlink" width="900" height="600" ')
          .replace('><', '>' + tiles + '<')
          .replaceAll('<use href=', '<use xlink:href=')
        src = Buffer.from(svg)
      } else if (pack.renderer === 'railway') {
        src = Buffer.from(railway(b.route!).replace('<svg ', '<svg width="940" height="630" '))
      } else {
        const images = await Promise.all(b.images!.map((f) => readFile(join(dir, 'assets', f))))
        for (const img of images) {
          digest.update(img)
          if (!['webp', 'jpeg', 'png'].includes((await sharp(img).metadata()).format))
            throw Error('不是位图')
        }
        src = images[0]
      }
      if (!verify) {
        const bytes = await sharp(src)
          .resize({
            width: pack.featured === id ? 940 : 480,
            height: pack.featured === id ? 630 : 320,
            fit: 'inside',
          })
          .trim({ threshold: 2 })
          .webp({ quality: 90, alphaQuality: 100 })
          .toBuffer()
        await atomic(dest, bytes)
      }
      const thumb = await readFile(dest)
      if ((await sharp(thumb).metadata()).format !== 'webp') throw Error(dest)
      const version = digest.update(thumb).digest('hex').slice(0, 20)
      const { name, number, level, flat, bg, needs, cat, keywords, desc } = b
      items.push({
        id,
        number,
        name,
        cat,
        level,
        flat,
        bg,
        needs,
        keywords,
        desc,
        length: b.steps.length,
        version,
      })
    }
    const revision = fingerprint(JSON.stringify({ pack, items }))
    const catalog: Catalog = { ...pack, items, revision }
    validateCatalog(catalog)
    const index = join(dir, 'index.json')
    if (verify) {
      if (JSON.stringify(await json(index)) !== JSON.stringify(catalog))
        throw Error('索引有变化，请重新生成')
    } else await atomic(index, JSON.stringify(catalog))
    packs.push({ id: pack.id, name: pack.name, version: pack.version, revision })
    console.log(pack.name, items.length, '个作品', revision)
  }
  if (!packs.length) throw Error('没有可用内容包')
  const manifest = join(root, 'packs.json')
  if (!verify) await atomic(manifest, JSON.stringify(packs))
  else if (JSON.stringify(packs) !== JSON.stringify(await json(manifest))) throw Error('包清单需要更新')
  return packs
}
export async function prepareRailway(root: string, verify: boolean) {
  const dir = join(root, wood.id)
  if (!verify) await mkdir(join(dir, 'works'), { recursive: true })
  async function sync(name: string, value: Pack | Work) {
    const file = join(dir, name)
    const raw = JSON.stringify(value)
    if (existsSync(file) && (await readFile(file, 'utf8')) === raw) return
    if (verify) throw Error('木质轨道内容需要更新，请运行 npm run content')
    await atomic(file, raw)
  }
  await sync('pack.json', wood)
  for (const work of routes) await sync('works/' + work.id + '.json', work)
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const root = process.env.CONTENT_DIR || 'content'
  const verify = process.argv.includes('--check')
  // Keep independent examples and review snapshots on the generic generate() path.
  if (
    !process.env.CONTENT_DIR &&
    ['magnets', 'origami'].every((id) => existsSync(join(root, id, 'pack.json')))
  )
    await prepareRailway(root, verify)
  await generate(root, verify)
}
