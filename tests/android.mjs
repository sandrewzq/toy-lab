// Run only on a dedicated emulator with airplane mode enabled and fresh app data.
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
const serial = process.env.ANDROID_SERIAL
assert(/^emulator-\d+$/.test(serial || ''), 'Set ANDROID_SERIAL to a dedicated emulator')
const id = 'cn.home.toylab.debug'
const adb = (...args) =>
  execFileSync('adb', ['-s', serial, ...args], {
    timeout: 30000,
    encoding: 'utf8',
    maxBuffer: 5e6,
  }).trim()
const shell = (...args) => adb('shell', ...args)
const result = {
  device: serial,
  api: shell('getprop', 'ro.build.version.sdk'),
  airplane: shell('cmd', 'connectivity', 'airplane-mode'),
  checks: [],
}
const check = (name, ok) => {
  assert(ok, name)
  result.checks.push(name)
  console.log('✓', name)
}
check('飞行模式', result.airplane === 'enabled')
mkdirSync('reports', { recursive: true })
let port
const forwardOff = () => {
  if (port) {
    adb('forward', '--remove', 'tcp:' + port)
    port = null
  }
}
async function read(expression) {
  const pages = await (
    await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(2500) })
  ).json()
  const socket = new WebSocket(pages[0].webSocketDebuggerUrl)
  const timer = setTimeout(() => socket.close(), 10000)
  try {
    await once(socket, 'open')
    const msg = new Promise((resolve, reject) => {
      socket.onmessage = (e) => resolve(JSON.parse(e.data))
      socket.onclose = () => reject(Error('CDP closed'))
    })
    socket.send(
      JSON.stringify({
        id: 1,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true, awaitPromise: true },
      }),
    )
    const { result } = await msg
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception.description)
    return result.result.value
  } finally {
    clearTimeout(timer)
    socket.close()
  }
}
const el = (s) => 'document.querySelector(' + JSON.stringify(s) + ')'
const text = (s) => read(el(s) + '?.innerText')
async function until(expr) {
  for (let i = 0; i < 40; i++) {
    if (await read(expr)) return
    await delay(120)
  }
  throw Error('Not found ' + expr)
}
const wait = (s) => until('!!' + el(s))
async function tap(s) {
  await wait(s)
  await read(el(s) + '.scrollIntoView({block:"nearest"})')
  await delay(100)
  const [x, y] = await read(
    '(()=>{const r=' +
      el(s) +
      '.getBoundingClientRect();return [Math.round((r.x+r.width/2)*devicePixelRatio),Math.round((r.y+r.height/2)*devicePixelRatio)]})()',
  )
  shell('input', 'tap', String(x), String(y))
  await delay(180)
}
const shot = async (name) => {
  await delay(400)
  writeFileSync(
    'reports/android-' + name + '.png',
    execFileSync('adb', ['-s', serial, 'exec-out', 'screencap', '-p'], {
      timeout: 10000,
      maxBuffer: 10e6,
    }),
  )
}
async function start() {
  forwardOff()
  shell('am', 'force-stop', id)
  assert(
    !shell('ps', '-A')
      .split('\n')
      .some((s) => s.endsWith(' ' + id)),
  )
  shell('am', 'start', '-W', '-n', id + '/cn.home.toylab.MainActivity')
  await delay(1300)
  const pid = shell('pidof', id)
  port = adb('forward', 'tcp:0', 'localabstract:webview_devtools_remote_' + pid)
  await wait('.card')
  return pid
}
const hold = () =>
  shell('dumpsys', 'window')
    .split('\n')
    .find((s) => s.includes('mHoldScreenWindow'))
    ?.includes(id)
const back = async () => {
  shell('input', 'keyevent', '4')
  await delay(400)
}
try {
  const pid = await start()
  check(
    '首页 80 件，详情和图纸未创建',
    await read('document.querySelectorAll(".card").length===80&&!document.querySelector(".toy,#paper")'),
  )
  await shot('landscape')
  await tap('[data-test=hero]')
  await wait('.detail')
  await tap('.detail .heart')
  await tap('[data-test=start]')
  await wait('.guide')
  check('跟搭保持亮屏', hold())
  await tap('[data-test=turn]')
  check('转面保持步数', (await text('.number')) === '1')
  shell('input', 'swipe', '740', '360', '210', '360', '250')
  await until(el('.number') + '.innerText==="2"')
  await tap('[data-test=next]')
  await tap('[data-test=next]')
  check('左滑和连续翻步', (await text('.number')) === '4')
  await shot('guide')
  await back()
  await wait('.detail')
  check('系统返回退出跟搭并解除亮屏', !hold())
  const restarted = await start()
  check(
    '强停后新进程恢复收藏与步骤',
    pid !== restarted &&
      (await text('.hero')).includes('第 4 步') &&
      (await read(el('[data-id=castle] .heart') + '.getAttribute("aria-pressed")==="true"')),
  )
  await shot('resume')
  await tap('[data-test=hero]')
  await wait('.number')
  check('继续搭回到第 4 步', (await text('.number')) === '4')
  shell('wm', 'user-rotation', 'lock', '1')
  await until('innerWidth<innerHeight')
  await shot('portrait')
  check('旋转平板后进度保持', (await text('.number')) === '4')
  shell('wm', 'user-rotation', 'lock', '0')
  await until('innerWidth>innerHeight')
  for (let i = 0; i < 6; i++) await tap('[data-test=next]')
  await wait('.detail')
  await back()
  await wait('[data-id=castle] .made')
  check('完成状态', true)
  await tap('[data-id=treasure] .cardLink')
  await wait('.motion input')
  const before = await read(el('.cover .drawing') + '.innerHTML')
  const [x, y] = await read(
    '(()=>{const r=' +
      el('.motion input') +
      '.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top+r.height/2)]})()',
  )
  shell('input', 'swipe', String(x + 22), String(y), String(x + 95), String(y), '220')
  await delay(400)
  check(
    '拖动机关更新画面且不翻步',
    (await read(el('.cover .drawing') + '.innerHTML')) !== before && !(await read('!!' + el('.guide'))),
  )
  await shot('motion')
  await back()
  await tap('[data-id=castle] .cardLink')
  await tap('[aria-label=打印本篇]')
  await tap('[data-test=print]')
  await delay(2000)
  check(
    '进入安卓打印预览',
    shell('dumpsys', 'window')
      .split('\n')
      .some((s) => s.includes('mCurrentFocus') && s.includes('printspooler')),
  )
  await shot('print')
  await back()
  await wait('.detail')
  check('退出打印释放图纸', await read('!document.querySelector("#paper")'))
  check(
    '所有资源均来自安装包',
    await read(
      'performance.getEntriesByType("resource").every(r=>new URL(r.name).origin===location.origin)',
    ),
  )
  writeFileSync('reports/android.json', JSON.stringify(result, null, 2))
} finally {
  forwardOff()
  shell('wm', 'user-rotation', 'free')
}
