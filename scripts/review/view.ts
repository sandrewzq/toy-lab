import { railway, type Camera } from '../../src/railway/draw'
import { hasBridge } from '../../src/railway/geometry'
import type { Scope, ViewData } from '../review'
import type { Finding } from './geometry'
import { defs, picture, stepLayers } from '../../src/renderers/magnets'
const el = (id: string) => document.getElementById(id)!
const field = (id: string) => el(id) as HTMLInputElement
const esc = (s: unknown) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const rows: ViewData[] = JSON.parse(el('data').textContent!)
document.body.insertAdjacentHTML('afterbegin', defs())
const scopes = [...new Set(rows.map((r) => r.scope))]
let scope: Scope = rows[0].scope,
  active = rows[0],
  filter = 'all',
  step = 0,
  angle = 0,
  focus: number | undefined,
  selected: Finding | undefined
const titles: Record<string, string> = {
  hidden: '遮挡',
  groups: '分组搭建',
  support: '支撑',
  placement: '放置顺序',
  cross: '穿插',
  long: '短指令',
  combined: '翻面与折叠',
  joint: '多片共边',
  size: '片型描述',
  action: '活动描述',
  color: '颜色路径',
  'word-count': '文字用量',
  source: '来源',
  flip: '正反面',
  transition: '步骤衔接',
  crease: '折线',
  changed: '图片变动',
}
const notes: Record<string, string> = Object.create(null)
const key = (r: ViewData) => [r.scope, r.pack, r.id].join('/')
const storage = 'toy-lab-audit-1:' + location.pathname
try {
  Object.assign(notes, JSON.parse(localStorage.getItem(storage) || '{}'))
} catch {}
function btn(label: string, click: () => void, on = false) {
  const button = document.createElement('button')
  button.innerHTML = label
  button.setAttribute('aria-pressed', String(on))
  button.onclick = click
  return button
}
const manual = (r: ViewData) => r.issues.filter((x) => x.level === 'review')
const counts = (r: ViewData) =>
  r.automatic === '错误'
    ? '自动检查有误'
    : manual(r).length
      ? '需复核 ' + manual(r).length + ' 项'
      : '自动通过'
const options = (id: string, first: string, values: string[]) => {
  el(id).replaceChildren(
    new Option(first, ''),
    ...values.map((v) => new Option((id === 'rule' ? titles[v] : null) || v, v)),
  )
}
function setup() {
  const a = rows.filter((r) => r.scope === scope)
  el('scopes').replaceChildren(
    ...scopes.map((s) =>
      btn(
        s + ' ' + rows.filter((r) => r.scope === s).length,
        () => {
          const other = rows.find((r) => r.scope === s && r.pack === active.pack && r.id === active.id)
          scope = s
          filter = 'all'
          field('query').value = ''
          active = other || rows.find((r) => r.scope === s)!
          setup()
        },
        s === scope,
      ),
    ),
  )
  options('series', '全部玩具与系列', [...new Set(a.map((r) => r.series))])
  options('rule', '全部问题类型', [...new Set(a.flatMap((r) => r.issues.map((x) => x.code)))])
  const hidden = a.reduce(
    (n, r) => n + new Set(r.issues.filter((x) => x.code === 'hidden').map((x) => x.step)).size,
    0,
  )
  el('info').textContent =
    scope +
    ' · ' +
    a.length +
    ' 件作品　' +
    a.reduce((n, r) => n + r.steps.length, 0) +
    ' 步　' +
    hidden +
    ' 步出现明显遮挡。自动通过与人工复核可同时出现。'
  list()
}
function list() {
  const all = rows.filter((r) => r.scope === scope)
  const q = field('query').value.trim().toLowerCase(),
    rule = field('rule').value,
    series = field('series').value
  const groups: [string, string, ViewData[]][] = [
    ['pass', '自动通过', all.filter((r) => r.automatic === '通过')],
    ['error', '确定错误', all.filter((r) => r.automatic === '错误')],
    ['review', '需人工复核', all.filter((r) => manual(r).length)],
    ['physical', '待实搭或复折', all],
  ]
  el('stats').replaceChildren(
    ...groups.map(([k, name, a]) =>
      btn(
        '<b>' + a.length + '</b>' + name,
        () => {
          filter = k === filter ? 'all' : k
          field('rule').value = ''
          list()
        },
        filter === k,
      ),
    ),
  )
  const hits = (filter === 'all' ? all : groups.find((g) => g[0] === filter)![2]).filter(
    (r) =>
      (!series || r.series === series) &&
      (!rule || r.issues.some((x) => x.code === rule)) &&
      [r.name, r.pack, r.id, String(r.number).padStart(2, '0')].some((s) =>
        String(s).toLowerCase().includes(q),
      ),
  )
  el('count').textContent = '当前显示 ' + hits.length + ' 件'
  if (hits.length && !hits.includes(active)) active = hits[0]
  const entries = hits.map((r) =>
    btn(
      esc(String(r.number).padStart(2, '0') + '　' + r.name) +
        '<small>' +
        esc(r.series) +
        ' · ' +
        (r.decision ? esc(r.decision.action) + ' · ' : '') +
        counts(r) +
        '</small>',
      () => {
        active = r
        list()
      },
      active === r,
    ),
  )
  el('list').replaceChildren(...entries)
  if (!hits.length) {
    el('details').textContent = '没有匹配的作品，请调整筛选条件。'
    return
  }
  const entry = entries[hits.indexOf(active)],
    container = el('list')
  const top = entry.getBoundingClientRect().top - container.getBoundingClientRect().top
  if (top < 0 || top + entry.offsetHeight > container.clientHeight) container.scrollTop += top
  details()
}
function details() {
  const r = active,
    rule = field('rule').value
  const issues = r.issues.filter((x) => !rule || x.code === rule)
  const checks = issues.filter((x) => x.level !== 'physical')
  const real = issues.filter((x) => x.level === 'physical')
  el('details').innerHTML =
    '<div class="line"><h2>' +
    esc(r.name) +
    '</h2><div><span class="pill ' +
    (r.automatic === '错误' ? 'error' : '') +
    '">自动' +
    r.automatic +
    '</span>' +
    (manual(r).length ? '<span class="pill warn">需人工复核</span>' : '') +
    '<span class="pill">' +
    r.physical +
    '</span></div></div>' +
    '<p>' +
    esc(r.pack + ' · ' + r.series + '　' + r.steps.length + ' 步　' + r.materials) +
    '</p>' +
    (r.decision
      ? '<div class="decision"><b>' +
        esc(r.decision.action + ' · ' + r.decision.change) +
        '</b><br>' +
        esc(r.decision.reason) +
        '<br><small>' +
        esc(r.decision.followUp) +
        '</small></div>'
      : '') +
    '<div class="preview"><div><div class="sheet"><div class="art" id="art"></div><div class="tools" id="tools"></div></div><div class="pages" id="pages"></div><p id="caption"></p></div>' +
    '<div><h3>定位问题</h3><div class="findings" id="findings"></div></div></div>' +
    '<details><summary>来源与核对依据</summary><p>作品　' +
    esc(r.path) +
    '</p><p>来源　' +
    esc(r.source || '未记录') +
    '</p><p>' +
    esc([r.work?.desc, r.work?.note, r.work?.play].filter(Boolean).join('　')) +
    '</p></details>' +
    '<details><summary>填写复查记录</summary><p>请记录改动理由、原创性复核、实物规格、需手扶的位置和儿童试读结果。</p><textarea rows="4" aria-label="复查记录" id="notes"></textarea><div class="line"><small id="save">仅保存在本机</small><button id="export">导出全部记录</button></div></details>'
  const notesBox = field('notes')
  notesBox.value = notes[key(r)] || ''
  notesBox.oninput = () => {
    notes[key(r)] = notesBox.value
    try {
      localStorage.setItem(storage, JSON.stringify(notes))
      el('save').textContent = '已保存到本机'
    } catch {
      el('save').textContent = '保存失败，请导出备份'
    }
  }
  el('export').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json' }))
    a.download = '玩具实验室-复查记录.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const findings = el('findings')
  function issue(x: Finding) {
    const label = [
      x.step && '第 ' + x.step + ' 步',
      x.pieces?.length && '片号 ' + x.pieces.join('、'),
      titles[x.code] || x.code,
    ]
      .filter(Boolean)
      .join(' · ')
    const b = btn('<b>' + esc(label) + '</b>' + esc(x.message), () => show(x))
    buttons.set(x, b)
    return b
  }
  const buttons = new Map<Finding, HTMLButtonElement>()
  if (!checks.length && !rule)
    findings.textContent = '没有额外的自动提示。仍需核对图文、原创性和实物操作。'
  findings.append(...checks.map(issue))
  if (real.length) {
    const d = document.createElement('details')
    d.open = rule === 'joint' || filter === 'physical'
    d.innerHTML = '<summary>实搭核对 · 共边 ' + real.length + ' 处</summary>'
    d.append(...real.map(issue))
    findings.append(d)
  }
  function show(x?: Finding) {
    selected = x
    step = x?.step || 0
    angle = 0
    focus = undefined
    draw()
    buttons.forEach((b, f) => b.setAttribute('aria-pressed', String(f === x)))
  }
  show(
    r.decision && !rule && filter === 'all'
      ? undefined
      : (checks[0] ?? (rule || filter === 'physical' ? real[0] : undefined)),
  )
}
function draw() {
  const r = active,
    w = r.work
  const line = r.steps[step - 1]
  el('caption').textContent =
    step && Array.isArray(line) ? '第 ' + step + ' 步　' + line.join(' · ') : '成品预览'
  el('pages').replaceChildren(
    ...Array.from({ length: r.steps.length + 1 }, (_, i) =>
      btn(
        i ? String(i) : '成品',
        () => {
          step = i
          angle = 0
          focus = undefined
          draw()
        },
        step === i,
      ),
    ),
  )
  const tools = el('tools'),
    art = el('art')
  el('findings')
    .querySelectorAll('button')
    .forEach((b) => {
      if (selected?.step !== step) b.setAttribute('aria-pressed', 'false')
    })
  tools.replaceChildren()
  if (!w) {
    art.textContent = '请先修正数据错误。'
    return
  }
  if (w.route) {
    const route = w.route
    const views: [Camera, string][] = [
      ['top', '俯视'],
      ['iso', '立体'],
    ]
    if (hasBridge(route)) views.push(['side', '看桥下'], ['lower', '看下层'])
    const show = (camera: Camera) => {
      art.innerHTML = railway(route, { step: step ? step - 1 : undefined, camera })
      tools.replaceChildren(...views.map(([id, label]) => btn(label, () => show(id), id === camera)))
    }
    show(w.flat ? 'top' : 'iso')
    return
  }
  if (r.images) {
    const img = new Image()
    img.src = r.images[step]
    img.alt = el('caption').textContent || ''
    art.replaceChildren(img)
    return
  }
  const opts = { angle, step: step ? step - 1 : 99, focus, shadow: !step }
  if (!w.flat)
    for (const a of [0, 90, 180, 270])
      tools.append(
        btn(
          a + '°',
          () => {
            angle = a
            focus = undefined
            draw()
          },
          angle === a && focus === undefined,
        ),
      )
  if (step) {
    const chosen = selected?.step === step ? selected.pieces?.at(-1) : undefined
    const shown = stepLayers(w, step - 1, angle)
    const added = w.pieces.filter((f) => f.step === step - 1 && shown.some((s) => s.p === f.p))
    const idx = chosen ? added.indexOf(w.pieces[chosen - 1]) : -1
    if (idx >= 0)
      tools.append(
        btn(
          '定位第 ' + chosen + ' 片',
          () => {
            focus = focus === idx ? undefined : idx
            draw()
          },
          focus === idx,
        ),
      )
  }
  art.innerHTML = picture(w, opts)
}
for (const id of ['query', 'series', 'rule'])
  field(id).oninput = () => {
    if (id === 'rule') filter = 'all'
    list()
  }
setup()
