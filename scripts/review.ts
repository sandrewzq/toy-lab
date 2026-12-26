import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { build } from 'vite'
import { validatePack } from '../src/validate'
import type { Pack, Work } from '../src/types'
import { checkWork, read, type RecordData } from './review/checks'
import type { Finding } from './review/geometry'

export type Scope = '在架' | '样板' | '原稿' | '校订稿' | '成人复核' | '1.1.0'
export interface Row {
  scope: Scope
  pack: string
  series: string
  id: string
  number: number
  name: string
  source: string
  path: string
  steps: [string, string][]
  materials: string
  pieces: number
  decision?: { action: string; reason: string; change: string; followUp: string }
  issues: Finding[]
  automatic: '通过' | '错误'
  physical: '待实搭' | '待复折'
}
export interface ViewData extends Row {
  work?: Work
  images?: string[]
}
const pilots = ['tent', 'fish', 'snail', 'ankylo', 'castle', 'treasure']

export async function audit(root: string, pilotRoot?: string, archive = false) {
  const results: ViewData[] = []
  async function group(scope: Scope, dir: string, packId: string, drafts = false) {
    let current = join(dir, 'pack.json')
    function failure(error: unknown, id = packId) {
      results.push({
        scope,
        pack: packId,
        series: '读取错误',
        id,
        number: 0,
        name: id,
        path: current,
        source: '',
        steps: [],
        materials: '',
        pieces: 0,
        automatic: '错误',
        physical: packId === 'origami' ? '待复折' : '待实搭',
        issues: [{ code: 'read', level: 'error', message: String(error) }],
      })
    }
    let p: Pack
    try {
      p = read(current)
      validatePack(p)
      if (p.id !== packId) throw Error('目录与包名不一致')
      if (drafts)
        p = { ...p, order: pilots.map((id) => (id === 'fish' ? 'fish-fan' : id)), featured: 'castle' }
    } catch (e) {
      failure(e)
      return
    }
    const numbers = new Set<number>()
    for (const [i, id] of p.order.entries()) {
      current = drafts
        ? join(pilotRoot!, 'magnet-drafts', pilots[i] + '.json')
        : join(dir, 'works', id + '.json')
      try {
        const w: Work = read(current)
        const sidecar = join(dir, 'review', id + '.json')
        const record: RecordData = !drafts && existsSync(sidecar) ? read(sidecar) : {}
        if (p.id === 'railway' && p.renderer === 'railway' && !record.source)
          record.source = 'scripts/railway.ts'
        if (drafts)
          record.source =
            id === 'fish-fan'
              ? join(pilotRoot!, '..', '04-泡泡小鱼', 'fish-fan.候选.json')
              : join(pilotRoot!, 'sources', 'magnets.ts')
        if (scope === '原稿') record.source = 'tests/baseline.json'
        if (!record.source && scope === '在架') {
          const src = join(root, '.reference', p.id, 'works', id + '.json')
          if (existsSync(src)) {
            try {
              if (read(src).id === id) record.source = src
            } catch {
              /* Missing provenance is reported separately. */
            }
          }
        }
        const issues = await checkWork(p, w, i, dir, record, scope === '在架')
        if (numbers.has(w.number))
          issues.push({ code: 'serial', level: 'error', message: '包内编号重复。' })
        numbers.add(w.number)
        const automatic = issues.some((x) => x.level === 'error') ? '错误' : '通过'
        const row: ViewData = {
          scope,
          pack: p.name,
          series: p.series[w.cat] || '未分类',
          id,
          number: w.number,
          name: w.name || id,
          path: current,
          source: record.source || '',
          steps: Array.isArray(w.steps) ? w.steps : [],
          materials: p.materials
            .map((m, k) => {
              const n = w.needs?.[k] ?? 0
              return n ? m + ' × ' + n + p.unit : ''
            })
            .filter(Boolean)
            .join('　'),
          pieces: w.route ? w.route.groups.flat().length : w.pieces?.length || 0,
          issues,
          automatic,
          physical: p.id === 'origami' ? '待复折' : '待实搭',
        }
        if (automatic === '通过') {
          row.work = w
          if (p.renderer === 'pictures')
            row.images = w.images!.map(
              (file) =>
                'data:image/' +
                file.split('.').pop()!.replace('jpg', 'jpeg') +
                ';base64,' +
                readFileSync(join(dir, 'assets', file)).toString('base64'),
            )
        }
        results.push(row)
      } catch (e) {
        failure(e, id)
      }
    }
  }
  for (const f of readdirSync(root, { withFileTypes: true }))
    if (f.isDirectory() && !f.name.startsWith('.')) await group('在架', join(root, f.name), f.name)
  if (!results.length) throw Error('没有可用内容包')
  if (pilotRoot) {
    await group('样板', join(root, 'magnets'), 'magnets', true)
    await group('样板', join(pilotRoot, 'origami'), 'origami')
  }
  if (archive) await group('原稿', join(root, '.reference', 'magnets'), 'magnets')
  return results
}

export function totals(rows: Row[]) {
  return [...new Set(rows.map((r) => r.scope))].map((scope) => {
    const a = rows.filter((r) => r.scope === scope)
    return {
      scope,
      works: a.length,
      steps: a.reduce((n, r) => n + r.steps.length, 0),
      pieces: a.reduce((n, r) => n + r.pieces, 0),
      errors: a.filter((r) => r.automatic === '错误').length,
      review: a.filter((r) => r.issues.some((x) => x.level === 'review')).length,
      hiddenSteps: a.reduce(
        (n, r) => n + new Set(r.issues.filter((x) => x.code === 'hidden').map((x) => x.step)).size,
        0,
      ),
      pending: a.length,
    }
  })
}
export async function output(rows: ViewData[], out: string) {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    build: {
      lib: { entry: resolve('scripts/review/view.ts'), name: 'Review', formats: ['iife'] },
      write: false,
    },
  })
  if (!Array.isArray(result) && !('output' in result)) throw Error('未生成报告脚本')
  const js = (Array.isArray(result) ? result[0] : result).output[0].code
  const template = readFileSync('scripts/review/report.html', 'utf8')
  const html = template
    .replace('<!--script-->', () => js)
    .replace('<!--data-->', () => JSON.stringify(rows).replaceAll('<', '\\u003c'))
  mkdirSync(out, { recursive: true })
  const summary = totals(rows)
  const details = rows.map(({ work, images, ...rest }) => rest)
  writeFileSync(join(out, '审校清单.json'), JSON.stringify({ summary, details }, null, 2) + '\n')
  writeFileSync(join(out, '玩具实验室-审校工作台.html'), html)
  console.table(summary)
  console.log('本机报告', out)
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { all: { type: 'boolean' }, out: { type: 'string' } } })
  const rows = await audit(
    process.env.CONTENT_DIR || 'content',
    values.all ? 'reports/04-作品试点' : undefined,
    values.all,
  )
  await output(rows, values.out ?? (values.all ? 'reports/05-自动审校' : 'reports/在架审校'))
  if (rows.some((r) => r.automatic === '错误')) process.exitCode = 1
}
