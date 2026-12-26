import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import type { Pack, Work } from '../../src/types'
import { validateWork } from '../../src/validate'
import { geometry, type Finding, type Send } from './geometry'

export interface RecordData {
  source?: string
  layout?: string
  steps?: {
    before: string
    after: string
    image: string
    digest?: string
    flip: boolean
    crease: boolean
  }[]
}
export const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
export const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))

function instructions(pack: Pack, w: Work, send: Send) {
  const note = (code: string, message: string, step?: number) =>
    send({ level: 'review', code, message, step })
  if (
    !pack.unit.trim() ||
    pack.materials.some((m) => !m.trim()) ||
    (pack.renderer === 'magnets' && pack.unit !== '片') ||
    (pack.id === 'origami' && pack.unit !== '张') ||
    (pack.renderer === 'railway' && pack.unit !== '块')
  )
    send({ code: 'unit', level: 'error', message: '请核对材料名称与单位。' })
  if (!w.needs?.some((n) => n > 0)) send({ code: 'empty', level: 'error', message: '未列出任何材料。' })
  for (const [i, line] of w.steps.entries()) {
    if (
      !Array.isArray(line) ||
      line.length !== 2 ||
      line.some((t) => typeof t !== 'string' || !t.trim())
    ) {
      send({ code: 'instruction', level: 'error', step: i + 1, message: '缺少标题或操作说明。' })
      continue
    }
    const [title, text] = line
    if (title.length > 10 || text.length > 36)
      note('long', '标题超过 10 字或指令超过 36 字，检查能否拆短。', i + 1)
    if (i && JSON.stringify(line) === JSON.stringify(w.steps[i - 1]))
      note('repeat', '与上一步指令完全相同，核对步骤顺序。', i + 1)
    if (pack.renderer !== 'magnets') continue
    if (/小三角片|大三角片|小方片|大方片/.test(text))
      note('size', '材料表只有标准片，请核对大小描述。', i + 1)
    // Only infer a count for the explicit perimeter + middle wall instruction.
    const match = text.match(
      /四周各立([一二两三四五六七八九1-9])片方片.*中缝也立([一二两三四五六七八九1-9])片/,
    )
    if (match) {
      const n = (s: string) => Number(s) || '零一二三四五六七八九'.indexOf(s.replace('两', '二'))
      const need = 4 * n(match[1]) + n(match[2])
      if (need !== w.added?.[i]?.[0])
        note(
          'word-count',
          '按文字共需 ' + need + ' 片方片，本步标注 ' + w.added?.[i]?.[0] + ' 片。核对中墙和支撑。',
          i + 1,
        )
    }
  }
  if (pack.renderer === 'magnets') {
    if (w.flat && !w.motion && /会摆动|能转动|可以滚动/.test(w.desc ?? ''))
      note('action', '平面作品未配置机关，请核对活动描述。')
    if (/沿同色/.test(w.play) && new Set(w.pieces?.map((f) => f?.color)).size > 1)
      note('color', '作品使用多种颜色，请确认同色路径连续。')
  }
}

async function imageBytes(path: string) {
  const bytes = readFileSync(path)
  const img = sharp(bytes, { failOn: 'warning', limitInputPixels: 24000000 })
  const meta = await img.metadata()
  if (!['webp', 'jpeg', 'png'].includes(meta.format)) throw Error('图片格式错误')
  const { data, info } = await img
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  let blue = 0,
    orange = 0,
    left = 0,
    right = 0,
    visible = false
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    visible = true
    const x = ((i / 4) % info.width) / info.width
    if (x > 0.54) right++
    if (x > 0.46) continue
    left++
    if (data[i] < 55 && data[i + 1] > 70 && data[i + 1] < 146 && data[i + 2] > 166) blue++
    if (data[i] > 180 && data[i + 1] < 125 && data[i + 2] < 85) orange++
  }
  if (!visible) throw Error('图片全透明')
  return { blue, orange, left, right, digest: hash(bytes) }
}

async function images(dir: string, pack: Pack, w: Work, record: RecordData, send: Send) {
  const paper = pack.id === 'origami'
  if (paper && (!Array.isArray(record.steps) || record.steps.length !== w.steps.length))
    send({ code: 'states', level: 'review', message: '缺少与教程逐步对应的折纸审校记录。' })
  const seen = new Map<string, number>()
  for (let i = 0; i <= w.steps.length; i++) {
    const file = w.images?.[i]
    const step = i || undefined
    let img
    try {
      if (typeof file !== 'string' || !/^[-a-z0-9_]+\.(webp|png|jpg)$/.test(file)) throw Error()
      img = await imageBytes(join(dir, 'assets', file))
    } catch {
      send({
        code: 'image',
        level: 'error',
        step,
        message: (i ? '步骤图' : '成品图') + '缺失、全透明或无法解码。',
      })
      continue
    }
    if (!i) continue
    const note = (code: string, message: string) => send({ code, level: 'review', step, message })
    if (seen.has(img.digest)) note('reused', '与第 ' + seen.get(img.digest) + ' 步图片完全相同，请核对。')
    seen.set(img.digest, i)
    if (!paper) continue
    const entry = record.steps?.[i - 1]
    if (!entry) continue
    if (entry.image !== file || (entry.digest && entry.digest !== img.digest))
      note('changed', '配图或次序与折纸审校记录不一致，请重新看图。')
    if (
      !entry.before?.trim() ||
      !entry.after?.trim() ||
      (i > 1 && entry.before !== record.steps![i - 2]?.after)
    )
      note('transition', '上一步结果与这一步起始状态未衔接。')
    const text = w.steps[i - 1]?.join('') ?? ''
    if (entry.flip !== /翻面|翻个面|翻到(背面|另一面)/.test(text))
      note('flip', '翻面提示与正反面记录不一致。')
    if (entry.flip && /折|收好/.test(text)) note('combined', '翻面和折叠挤在同一步，建议单独展示翻面。')
    if (typeof entry.crease !== 'boolean') note('crease', '未记录此步是否需要折线。')
    if (record.layout === 'blue-orange') {
      if (entry.crease && img.blue < 40) note('crease', '左图缺少可辨的蓝色折线色块。')
      if (img.orange < 40) note('arrow', '左图缺少橙色方向提示。')
      if (!img.left || !img.right) note('panels', '操作图或结果图为空。')
    }
  }
}

export async function checkWork(
  pack: Pack,
  w: Work,
  index: number,
  dir: string,
  record: RecordData,
  thumb = false,
) {
  const issues: Finding[] = []
  const send: Send = (item) => issues.push(item)
  try {
    validateWork(pack, w, index)
  } catch (e) {
    send({ code: 'schema', level: 'error', message: String(e) })
  }
  if (!record.source?.trim() || !existsSync(record.source))
    send({ code: 'source', level: 'review', message: '未找到本机来源文件，请补全设计或迁移记录。' })
  if (!Array.isArray(w.steps) || w.steps.length > 98) return issues
  instructions(pack, w, send)
  if (pack.renderer === 'magnets') geometry(w, send)
  else if (pack.renderer === 'pictures') await images(dir, pack, w, record, send)
  if (thumb) {
    try {
      await imageBytes(join(dir, 'thumbs', pack.order[index] + '.webp'))
    } catch {
      send({ code: 'thumbnail', level: 'error', message: '图鉴缩略图缺失、全透明或无法解码。' })
    }
  }
  return issues
}
