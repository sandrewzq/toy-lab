// Local editorial comparison. No changes to installed content, original snapshots or APK.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { audit, output, type ViewData } from './review'
import { checkWork, read } from './review/checks'
import type { Pack, Work } from '../src/types'
import { generate } from './content'

const root = 'reports/06-全库审校'
await generate(root + '/content', true)
const revised = await audit(root + '/content')
const archive = await audit(root + '/before', undefined, true)
const previous = archive.filter((r) => r.scope === '在架')
const original = archive.filter((r) => r.scope === '原稿')
const reasons: Record<string, string> = read(root + '/reasons.json')
const pack: Pack = read(root + '/content/magnets/pack.json')
const hold: Work = read(root + '/hold/ankylo.json')
const source = root + '/sources/lessons.txt'
const issues = await checkWork({ ...pack, order: [hold.id], featured: hold.id }, hold, 0, root, {
  source,
})
const adult: ViewData = {
  scope: '成人复核',
  pack: pack.name,
  series: pack.series[hold.cat],
  id: hold.id,
  number: hold.number,
  name: hold.name,
  source,
  path: root + '/hold/ankylo.json',
  steps: hold.steps,
  materials: pack.materials.map((m, i) => m + ' × ' + hold.needs[i] + '片').join('　'),
  pieces: hold.pieces.length,
  issues,
  automatic: issues.some((x) => x.level === 'error') ? '错误' : '通过',
  physical: '待实搭',
  work: hold,
}
for (const r of archive) assert.equal(r.automatic, '通过', r.id)
for (const r of previous) r.scope = '1.1.0'
for (const r of revised) r.scope = '校订稿'
assert.deepEqual(
  revised.map((r) => r.id),
  previous.map((r) => r.id),
)
assert.deepEqual(
  original.map((r) => r.id),
  Object.keys(reasons),
)
assert.equal(original.length, 80)
assert.equal(revised.length, 79)
const geometry = (w: Work) =>
  w.pieces
    .map((f) =>
      f.p
        .map((p) => p.join(','))
        .sort()
        .join('/'),
    )
    .sort()
    .join('|')
const qty = (r: ViewData) => r.work!.needs.join('/') + ' · ' + r.steps.length + '步'
const ledger = original.map((ref) => {
  const current = previous.find((x) => x.id === ref.id)
  const r = ref.id === hold.id ? adult : revised.find((x) => x.id === ref.id)!
  assert.equal(r.number, ref.number)
  assert.equal(r.automatic, '通过', r.id)
  const old = current ?? ref
  const action =
    r === adult
      ? '继续下架'
      : geometry(old.work!) !== geometry(r.work!)
        ? '重设结构'
        : old.steps.length !== r.steps.length
          ? '重排教学'
          : '重写引导'
  const reason = reasons[ref.id]
  const change = '方片/三角片　' + qty(old) + ' → ' + qty(r)
  const extra = r.issues.filter((i) => i.level === 'review')
  const physical = r.issues.filter((i) => i.level === 'physical')
  const tasks = [
    extra.some((i) => i.code === 'support') ? '试搭时确认手扶和松手位置' : '',
    extra.some((i) => i.code === 'groups') ? '核对分组间距与接合' : '',
    physical.length ? '检查 ' + physical.length + ' 处多片共边' : '',
    r.work?.motion ? '实测机关动作' : '',
    r === adult ? '仅限成人检查双坡中缝' : '待实搭和儿童试读',
  ].filter(Boolean)
  const followUp = tasks.join('，') + '。'
  r.decision = { action, reason, change, followUp }
  return {
    number: r.number,
    id: r.id,
    name: r.name,
    series: r.series,
    ...r.decision,
    original: qty(ref),
    previous: current ? qty(current) : '下架',
    candidate: qty(r),
    originalIssues: ref.issues.filter((i) => i.level !== 'physical'),
    priorIssues: current?.issues.filter((i) => i.level !== 'physical'),
    automatic: r.automatic,
    remaining: r.issues,
    art: '已核对成品预览、步骤用片与次序。逐步视觉和儿童理解仍待复核。',
    external: ['bunny', 'chick'].includes(r.id)
      ? '早期预览同题材，重新设计轮廓。未逐页比对。'
      : '未取得逐件外部对照，未判定独创性。',
    physical: '待实搭',
    child: r === adult ? '暂不安排' : '未试读',
  }
})
writeFileSync(root + '/逐件处置.json', JSON.stringify(ledger, null, 2) + '\n')
await output([...revised, adult, ...previous, ...original], root)
for (const action of new Set(ledger.map((x) => x.action)))
  console.log(action, ledger.filter((x) => x.action === action).length)
