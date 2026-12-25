// Run only on a dedicated emulator with airplane mode enabled and fresh app data.
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
const serial = process.env.ANDROID_SERIAL
assert(/^emulator-\d+$/.test(serial || ''), 'Set ANDROID_SERIAL to a dedicated emulator')
const phone = process.argv.includes('--phone')
const output = phone ? 'reports/android-phone' : 'reports/android'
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
  version: shell('dumpsys', 'package', id).match(/versionName=(\S+)/)?.[1],
  views: {},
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
    output + '-' + name + '.png',
    execFileSync('adb', ['-s', serial, 'exec-out', 'screencap', '-p'], {
      timeout: 10000,
      maxBuffer: 10e6,
    }),
  )
}
async function drag(selector, from, to) {
  const args = await read(`(() => {
    const r = ${el(selector)}.getBoundingClientRect()
    const y = r.top+r.height/2
    return [r.x+r.width*${from}, y, r.x+r.width*${to}, y].map(n=>String(Math.round(n*devicePixelRatio)))
  })()`)
  shell('input', 'swipe', ...args, '250')
  await delay(280)
}
async function rotate(portrait) {
  shell('wm', 'user-rotation', 'lock', portrait === phone ? '0' : '1')
  await until(portrait ? 'innerWidth<innerHeight' : 'innerWidth>innerHeight')
  await delay(450)
}
async function verifyLayout() {
  const m = await read(`(() => {
    const drawing=document.querySelector('.canvas .drawing').getBoundingClientRect()
    const guide=document.querySelector('.guide').getBoundingClientRect()
    const text=document.querySelector('.instruction')
    const targets=[...document.querySelectorAll('.guide button')].every(b=>{
      const r=b.getBoundingClientRect()
      return r.width>=47.9 && r.height>=47.9 && r.left>=guide.left-1 && r.top>=guide.top-1 &&
        r.right<=guide.right+1 && r.bottom<=guide.bottom+1 &&
        b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    })
    return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio, safeArea:getComputedStyle(document.getElementById('app')).padding,
      drawing:[Math.round(drawing.width), Math.round(drawing.height)],targets,
      fits:text.scrollHeight<=text.clientHeight+1 && text.scrollWidth<=text.clientWidth+1}
  })()`)
  const orientation = m.width > m.height ? 'landscape' : 'portrait'
  result.views[orientation] = m
  check(
    (orientation === 'portrait' ? '竖屏' : '横屏') + '图形、文字与按钮可见',
    m.targets && m.fits && m.drawing[0] > 210 && m.drawing[1] > 145,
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
const originalRotation = shell('wm', 'user-rotation').split(/\s+/)
try {
  shell('wm', 'user-rotation', 'lock', '0')
  const pid = await start()
  check(
    '首页 80 件，详情和图纸未创建',
    await read('document.querySelectorAll(".card").length===80&&!document.querySelector(".toy,#paper")'),
  )
  await shot(phone ? 'home' : 'landscape')
  await tap('[data-test=hero]')
  await wait('.detail')
  await shot('detail')
  await tap('.detail .heart')
  await tap('[data-test=start]')
  await wait('.guide')
  check('跟搭保持亮屏', hold())
  await tap('[data-test=turn]')
  check('转面保持步数', (await text('.number')) === '1')
  await drag('.canvas', 0.84, 0.16)
  await until(el('.number') + '.innerText==="2"')
  await tap('[data-test=next]')
  await tap('[data-test=next]')
  check('左滑和连续翻步', (await text('.number')) === '4')
  await verifyLayout()
  await shot(phone ? 'portrait' : 'guide')
  await tap('[data-test=turn]')
  await tap('[aria-label=放大]')
  await rotate(!phone)
  check(
    '放大时旋转保留视角和步骤',
    await read(
      '!!document.querySelector(".zoom") && document.querySelector("[data-test=turn]").textContent.includes("90°") && document.querySelector(".number").innerText==="4"',
    ),
  )
  await tap('[aria-label=缩小]')
  await verifyLayout()
  await shot(phone ? 'landscape' : 'portrait')
  await drag('.canvas', 0.14, 0.86)
  check('换方向后右滑回到上一步', (await text('.number')) === '3')
  await tap('[data-test=next]')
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
  await rotate(phone)
  check('旋转设备后进度保持', (await text('.number')) === '4' && hold())
  for (let i = 0; i < 6; i++) await tap('[data-test=next]')
  await wait('.detail')
  await back()
  await wait('[data-id=castle] .made')
  check('完成状态', true)
  await tap('[data-id=treasure] .cardLink')
  await wait('.motion input')
  const before = await read(el('.cover .drawing') + '.innerHTML')
  await drag('.motion input', 0.18, 0.82)
  check(
    '拖动机关更新画面且不翻步',
    (await read(el('.cover .drawing') + '.innerHTML')) !== before && !(await read('!!' + el('.guide'))),
  )
  await shot('motion')
  const value = await read(el('.motion input') + '.value')
  await rotate(!phone)
  check('换方向后保留机关位置', (await read(el('.motion input') + '.value')) === value)
  await back()
  await wait('.grid')
  check(
    '横竖切换后返回刚才打开的卡片',
    await read(
      '(()=>{const r=document.querySelector("[data-id=treasure]").getBoundingClientRect();return r.bottom>0 && r.top<innerHeight})()',
    ),
  )
  await rotate(phone)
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
  await back()
  await wait('.grid')
  const library = await read(`(async () => {
    const cards=[...document.querySelectorAll('.card')]
    const totals={works:0,images:0,steps:0,pieces:0}
    for(let i=0;i<cards.length;i+=8){
      await Promise.all(cards.slice(i,i+8).map(async card=>{
        const photo = new Image()
        photo.src = card.querySelector('.art img').src
        const json=await fetch('/content/magnets/works/'+card.dataset.id+'.json')
        const work=await json.json()
        await photo.decode()
        if(photo.naturalWidth) totals.images++
        if(work.id===card.dataset.id) totals.works++
        totals.steps+=work.steps.length
        totals.pieces+=work.pieces.length
      }))
    }
    return totals
  })()`)
  check(
    '全库作品和缩略图离线可读',
    library.works === 80 && library.images === 80 && library.steps === 436 && library.pieces === 1646,
  )
  writeFileSync(output + '-library.json', JSON.stringify(library))
  const poses = []
  for (const name of ['slide', 'track', 'goal', 'maze', 'treasure', 'fold', 'lift']) {
    await read(el('[data-id=' + name + '] .cardLink') + '.click()')
    await wait('.motion input')
    const distinct = await read(`(async()=>{
      const slider = document.querySelector('.motion input')
      const states=new Set()
      for(const value of [0,50,100]){
        slider.value=value
        slider.dispatchEvent(new Event('input'))
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
        states.add(document.querySelector('.cover .drawing').innerHTML)
      }
      return states.size
    })()`)
    poses.push([name, distinct])
    await back()
    await wait('.grid')
  }
  check(
    '7 个机关各显示三个不同位置',
    poses.every(([, n]) => n === 3),
  )
  writeFileSync(output + '-motions.json', JSON.stringify(poses))
  check(
    '所有资源均来自安装包',
    await read(
      'performance.getEntriesByType("resource").every(r=>new URL(r.name).origin===location.origin)',
    ),
  )
  writeFileSync(output + '.json', JSON.stringify(result, null, 2))
} finally {
  forwardOff()
  shell('wm', 'user-rotation', ...originalRotation)
}
