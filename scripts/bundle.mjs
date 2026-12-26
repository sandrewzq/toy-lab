import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
// Only package data and the images used by it. PDFs and arbitrary files remain outside the APK.
const get = async (path) => JSON.parse(await readFile(path, 'utf8'))
const output = process.argv[2] || 'dist'
async function add(file) {
  const target = join(output, file)
  await mkdir(join(target, '..'), { recursive: true })
  await copyFile(file, target)
}
const manifest = 'content/packs.json'
for (const { id } of await get(manifest)) {
  const dir = 'content/' + id + '/'
  await add(dir + 'index.json')
  const p = await get(dir + 'index.json')
  for (const work of p.order) {
    const path = dir + 'works/' + work + '.json'
    await add(path)
    await add(dir + 'thumbs/' + work + '.webp')
    if (p.renderer === 'pictures') {
      for (const asset of (await get(path)).images) await add(dir + 'assets/' + asset)
    }
  }
}
await add(manifest)
