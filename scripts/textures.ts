import { mkdir, stat, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { plastic, tileBounds, tiles } from '../src/renderers/magnets'

const dir = 'public'
const output = `${dir}/tiles.json`
async function upToDate() {
  try {
    const [target, ...sources] = await Promise.all([
      stat(output),
      stat('src/renderers/magnets.ts'),
      stat('src/renderers/chassis.ts'),
      stat('src/shapes.ts'),
      stat('scripts/textures.ts'),
    ])
    return target.mtimeMs >= Math.max(...sources.map((file) => file.mtimeMs))
  } catch {
    return false
  }
}
if (await upToDate()) {
  console.log('磁力片纹理已是最新，跳过生成')
} else {
  const textures: Record<string, string> = {}
  const { start, size } = tileBounds
  const pixels = size * 5
  await mkdir(dir, { recursive: true })
  for (const { id, color, shape } of tiles) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}"
               viewBox="${start} ${start} ${size} ${size}">${plastic(color, shape)}</svg>`
    const bytes = await sharp(Buffer.from(svg)).webp({ lossless: true, effort: 2 }).toBuffer()
    textures[id] = bytes.toString('base64')
  }
  await writeFile(output, JSON.stringify(textures))
  console.log('生成', tiles.length, '张磁力片纹理')
}
