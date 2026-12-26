// Dedicated API 36 emulator only. This restarts the app and updates the test profile.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { forwardOff, read, shell, start, tap, text, wait } from './android-device.mjs'

assert.equal(shell('cmd', 'connectivity', 'airplane-mode'), 'enabled')
assert.equal(shell('getprop', 'ro.hardware'), 'ranchu')

async function measure(macTrackpad) {
  await start({ macTrackpad })
  const [x, y, top] = await read(`[
    innerWidth * devicePixelRatio * .65,
    innerHeight * devicePixelRatio * .76,
    innerHeight * devicePixelRatio * .3
  ].map(n => String(Math.round(n)))`)
  await read(`(() => {
    window.motion = { wheels: 0, touches: 0 }
    addEventListener('wheel', () => motion.wheels++, {passive: true})
    addEventListener('touchstart', () => motion.touches++, {passive: true})
  })()`)
  shell('input', 'mouse', 'scroll', x, y, '--axis', 'VSCROLL,-1')
  await delay(600)
  const wheel = await read('scrollY')
  assert.deepEqual(await read('motion'), { wheels: 1, touches: 0 })
  await read('scrollTo(0,0)')
  await delay(200)
  shell('input', 'swipe', x, y, x, top, '850')
  await delay(550)
  const swipe = await read('scrollY')
  assert.deepEqual(await read('motion'), { wheels: 1, touches: 1 })
  assert(swipe > 100)
  return { wheel, swipe }
}

try {
  const normal = await measure(false)
  const preview = await measure(true)
  console.log({ normal, preview })
  assert(Math.abs(normal.wheel - 64) < 1)
  assert(Math.abs(preview.wheel - 10) < 1)
  assert(Math.abs(preview.swipe - normal.swipe) < normal.swipe * 0.25)

  await tap('[data-id=castle] .cardLink')
  await wait('.detail')
  await read(`(() => {
    // A previous end-to-end run may have completed this work. Only unfinished
    // guides are eligible for the resume button.
    const completed = document.querySelector('.play .outline')
    if (completed.textContent.trim() === '已完成') completed.click()
    const heart = document.querySelector('.detail .heart')
    if (heart.getAttribute('aria-pressed') !== 'true') heart.click()
    document.querySelector('.stepList button:nth-child(6)').click()
  })()`)
  // Restart immediately after the change, without waiting for WebView's storage timer.
  await start()
  assert.equal(await read('document.querySelector("[data-id=castle] .heart").ariaPressed'), 'true')
  await tap('[data-test=hero]')
  await wait('.number')
  assert.equal(await text('.number'), '6')
  console.log('✓ 双指预览校准、触摸滑动、点按与立即重启恢复收藏和第 6 步')
} finally {
  forwardOff()
}
