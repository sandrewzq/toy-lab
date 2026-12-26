// A small independent pack so a checkout can be tried without the family library.
import { mkdir, writeFile, rename, mkdtemp, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { generate } from './content'
import type { Pack, Work } from '../src/types'

const pack: Pack = {
  schema: 1,
  id: 'sample',
  name: '磁力片示例',
  title: '第一座小屋',
  version: '1.0.0',
  renderer: 'magnets',
  series: ['试一试'],
  materials: ['正方形', '三角形'],
  unit: '片',
  featured: 'cabin',
  order: ['cabin'],
}
const cabin: Work = {
  id: 'cabin',
  name: '双子小屋',
  number: 1,
  cat: 0,
  level: 1,
  flat: true,
  keywords: '屋顶 房子',
  bg: '#ffedcf',
  needs: [2, 2],
  added: [
    [2, 0],
    [0, 1],
    [0, 1],
  ],
  note: '找一个平整的桌面，把两座小屋排在一起。',
  play: '再加一座小屋，能排出一条街吗？',
  steps: [
    ['排好两间房', '两块方片并排放，让中间两条边碰在一起。'],
    ['左边的屋顶', '把红色三角片放在左边方片的上方。'],
    ['右边的屋顶', '把黄色三角片放在右边方片的上方。'],
  ],
  pieces: [
    {
      color: 'aqua',
      step: 0,
      p: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ],
    },
    {
      color: 'blue',
      step: 0,
      p: [
        [1, 0, 0],
        [2, 0, 0],
        [2, 1, 0],
        [1, 1, 0],
      ],
    },
    {
      color: 'red',
      step: 1,
      p: [
        [0, 1, 0],
        [1, 1, 0],
        [0.5, 1 + Math.sqrt(3) / 2, 0],
      ],
    },
    {
      color: 'sun',
      step: 2,
      p: [
        [1, 1, 0],
        [2, 1, 0],
        [1.5, 1 + Math.sqrt(3) / 2, 0],
      ],
    },
  ],
}
if (existsSync('content')) throw Error('已有 content 目录，已停止。请在新克隆的仓库中运行。')
const tmp = await mkdtemp('./.example-')
try {
  await mkdir(tmp + '/sample/works', { recursive: true })
  await writeFile(tmp + '/sample/pack.json', JSON.stringify(pack, null, 2))
  await writeFile(tmp + '/sample/works/cabin.json', JSON.stringify(cabin, null, 2))
  await mkdir(tmp + '/sample/review')
  await writeFile(tmp + '/sample/review/cabin.json', JSON.stringify({ source: 'scripts/example.ts' }))
  await generate(tmp)
  await rename(tmp, 'content')
} finally {
  await rm(tmp, { recursive: true, force: true })
}
