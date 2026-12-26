// Use Android accessibility and touch events. The signed WebView has no debug socket.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const serial = process.env.ANDROID_SERIAL
assert.match(serial || '', /^emulator-\d+$/, '请指定独立测试模拟器 ANDROID_SERIAL')
const pkg = 'cn.home.toylab'
const adb = (...args) =>
  execFileSync('adb', ['-s', serial, ...args], { timeout: 60000, encoding: 'utf8' }).trim()
const shell = (...args) => adb('shell', ...args)
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const dir = 'reports/' + version + '-public/'
const file = dir + 'ToyLab-android-arm64.apk'
const sha256 = createHash('sha256').update(readFileSync(file)).digest('hex')
const tmp = '/data/local/tmp/toy-ui-' + process.pid + '.xml'
async function ui(label) {
  let text = ''
  for (let attempt = 0; attempt < 5; attempt++) {
    text = await snapshot()
    if (text.includes('package="' + pkg + '"') && text.includes(label)) return text
  }
  throw new Error(
    '页面未载入 ' + label + ' ' + (text.match(/text="[^"]+"/g) || []).slice(0, 15).join(' '),
  )
}
async function snapshot() {
  await sleep(700)
  assert.equal(shell('pidof', pkg), pid, '正式包退出或重启')
  // A cold WebView can have no accessibility root for the first sample.
  if (!shell('uiautomator', 'dump', tmp).includes(tmp)) return ''
  const xml = shell('cat', tmp)
  return xml
}
function tap(xml, label) {
  const node = xml
    .split('<node ')
    .find(
      (n) =>
        n.startsWith('index=') &&
        n.split('>')[0].includes('text="' + label + '"') &&
        n.split('>')[0].includes('clickable="true"'),
    )
  assert(node, '没有找到按钮 ' + label)
  const [, x, y, x2, y2] = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).map(Number)
  shell('input', 'tap', String(Math.floor((x + x2) / 2)), String(Math.floor((y + y2) / 2)))
}
assert.equal(shell('cmd', 'connectivity', 'airplane-mode'), 'enabled')
assert.match(adb('install', '-r', file), /Success/)
const installed = shell('pm', 'path', pkg).replace(/^package:/, '')
assert.match(installed, /^\/data\/app\/[^\s]+\/base.apk$/)
assert.equal(shell('sha256sum', installed).split(' ')[0], sha256)
assert.match(shell('am', 'start', '-S', '-W', '-n', pkg + '/.MainActivity'), /Status: ok/)
await sleep(1500)
const pid = shell('pidof', pkg)
assert.match(pid, /^\d+$/)
try {
  let home = await ui('选择玩具')
  const orientation = home.match(/bounds="\[0,0\]\[(\d+),(\d+)\]"/)
  assert(orientation)
  const layout = Number(orientation[1]) > Number(orientation[2]) ? 'landscape' : 'portrait'
  for (const [name, featured] of [
    ['磁力片', '彩虹城堡'],
    ['折纸', '折纸小船'],
    ['木质轨道', '立体跨线桥'],
  ]) {
    tap(home, name)
    const gallery = await ui(featured)
    assert(gallery.includes(name + '图鉴') && gallery.includes(featured), name + '图鉴未载入')
    shell('input', 'keyevent', 'BACK')
    home = await ui('选择玩具')
    assert(home.includes('选择玩具'))
  }
  const report = { serial, version, layout, sha256, offline: true }
  writeFileSync(dir + layout + '.json', JSON.stringify(report, null, 2))
  console.log(report)
} finally {
  shell('rm', '-f', tmp)
}
