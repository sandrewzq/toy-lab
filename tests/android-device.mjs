// These helpers drive a dedicated local Android emulator, including real Android input events.
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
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
  // Android may keep a detached WebView at the same URL after changing windows.
  const page = pages.find((p) => {
    if (!p.url.startsWith('http://tauri.localhost/')) return false
    return !p.description?.startsWith('{') || JSON.parse(p.description).attached !== false
  })
  assert(page, 'No attached Toy Lab WebView')
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  const timer = setTimeout(() => socket.close(), 30000)
  try {
    await once(socket, 'open', { signal: AbortSignal.timeout(5000) })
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
const wait = (s) => until('!!' + el(s) + '?.getClientRects().length')
async function tap(s) {
  await wait(s)
  const moved = await read(`(() => {
    const y = scrollY
    const el = ${el(s)}
    const x = el.getBoundingClientRect().left
    el.scrollIntoView({block:"nearest"})
    return y !== scrollY || x !== el.getBoundingClientRect().left
  })()`)
  // A deliberate tap after bringing an item into view must clear the gallery's
  // 150 ms stop gesture window. Raw touch tests exercise that window separately.
  await delay(moved ? 220 : 100)
  const [x, y] = await read(
    '(()=>{const r=' +
      el(s) +
      '.getBoundingClientRect();return [Math.round((r.x+r.width/2)*devicePixelRatio),Math.round((r.y+r.height/2)*devicePixelRatio)]})()',
  )
  shell('input', 'tap', String(x), String(y))
  await delay(180)
}
async function drag(selector, from, to, ms = 250) {
  const args = await read(`(() => {
    const r = ${el(selector)}.getBoundingClientRect()
    const y = r.top+r.height/2
    return [r.x+r.width*${from}, y, r.x+r.width*${to}, y].map(n=>String(Math.round(n*devicePixelRatio)))
  })()`)
  shell('input', 'swipe', ...args, String(ms))
  await delay(280)
}
async function start({ macTrackpad = false, opensGallery = false } = {}) {
  forwardOff()
  shell('am', 'force-stop', id)
  assert(
    !shell('ps', '-A')
      .split('\n')
      .some((s) => s.endsWith(' ' + id)),
  )
  const flags = macTrackpad ? ['--ez', 'cn.home.toylab.MAC_TRACKPAD', 'true'] : []
  shell('am', 'start', '-W', ...flags, '-n', id + '/cn.home.toylab.MainActivity')
  await delay(1300)
  const pid = shell('pidof', id)
  port = adb('forward', 'tcp:0', 'localabstract:webview_devtools_remote_' + pid)
  // On a cold start the process may exist before its WebView is attached.
  for (let i = 0; i < 30; i++) {
    try {
      if (await read("document.readyState==='complete'")) break
    } catch (e) {
      if (i === 29) throw e
    }
    await delay(180)
  }
  if (!opensGallery) await wait('[data-pack=magnets]')
  await delay(450)
  if (!opensGallery) await tap('[data-pack=magnets]')
  await wait('.card')
  return pid
}
const back = async () => {
  shell('input', 'keyevent', '4')
  await delay(400)
}

export { serial, id, adb, shell, el, read, text, until, wait, tap, drag, start, back, forwardOff }
