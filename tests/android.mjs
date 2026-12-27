// Run only on a dedicated emulator with airplane mode enabled and fresh app data.
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import {
  serial,
  id,
  shell,
  el,
  read,
  text,
  until,
  wait,
  tap,
  drag,
  start,
  back,
  forwardOff,
} from './android-device.mjs'
const phone = process.argv.includes('--phone')
const output = phone ? 'reports/android-phone' : 'reports/android'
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
const hold = () =>
  shell('dumpsys', 'window')
    .split('\n')
    .find((s) => s.includes('mHoldScreenWindow'))
    ?.includes(id)
const originalRotation = shell('wm', 'user-rotation').split(/\s+/)
try {
  shell('wm', 'user-rotation', 'lock', '0')
  const pid = await start()
  check(
    '磁力片图鉴 36 件，详情未创建',
    await read('document.querySelectorAll(".card").length===36&&!document.querySelector(".toy")'),
  )
  await shot(phone ? 'home' : 'landscape')
  await tap('[data-test=hero]')
  await wait('.detail')
  check(
    '磁力片纹理按需读取且完整解码',
    await read(`(async () => {
    const images = [...document.querySelectorAll('defs image')]
    await Promise.all(images.map(image => image.decode()))
    return images.length === 66 && performance.getEntriesByType('resource')
       .filter(x => x.name.endsWith('/tiles.json')).length===1
  })()`),
  )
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
  await tap('[data-test=focus]')
  await wait('.landing')
  check('逐片查看不改主步骤', (await text('.number')) === '4')
  await tap('[aria-label=返回总图]')
  await tap('[aria-label=对照成品]')
  await wait('[aria-label=回到本步]')
  check('随时对照城堡成品', await read("document.querySelectorAll('.guide use').length===47"))
  await tap('[aria-label=回到本步]')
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
  for (let i = 0; i < 18; i++) await tap('[data-test=next]')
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
    library.works === 36 && library.images === 36 && library.steps === 377 && library.pieces === 861,
  )
  writeFileSync(output + '-library.json', JSON.stringify(library))
  const poses = []
  for (const name of ['slide', 'track', 'goal', 'maze', 'treasure', 'race', 'zigzag', 'capsule', 'pinball', 'express']) {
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
    '5 个机关各显示三个不同位置',
    poses.every(([, n]) => n === 3),
  )
  writeFileSync(output + '-motions.json', JSON.stringify(poses))
  await back()
  await wait('[data-pack=origami]')
  await shot('desk')
  await tap('[data-pack=origami]')
  await tap('[data-id=boat] .cardLink')
  await tap('[data-test=start]')
  for (let i = 1; i <= 17; i++) {
    await wait('.guide img')
    await read('document.querySelector(".guide img").decode().then(()=>true)')
    assert((await read('document.querySelector(".guide img").src')).endsWith('/boat-' + i + '.webp'))
    if (i === 3) await shot('origami')
    if (i < 17) await tap('[data-test=next]')
  }
  check('折纸小船十七步插图离线解码', true)
  await back()
  await wait('.detail')
  await back()
  await wait('.gallery')
  await back()
  await tap('.resume')
  await wait('.number')
  check('跨包继续折纸', (await text('.number')) === '17')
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
