import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { plastic, tileBounds, tiles } from '../src/renderers/magnets'

const dir = 'public'
const textures: Record<string, string> = {}
const { start, size } = tileBounds
const pixels = size * 5
await mkdir(dir, { recursive: true })
for (const { id, color, sides } of tiles) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}"
               viewBox="${start} ${start} ${size} ${size}">${plastic(color, sides)}</svg>`
  const bytes = await sharp(Buffer.from(svg)).webp({ lossless: true, effort: 2 }).toBuffer()
  textures[id] = bytes.toString('base64')
}
await writeFile(`${dir}/tiles.json`, JSON.stringify(textures))
console.log('生成', tiles.length, '张磁力片纹理')
