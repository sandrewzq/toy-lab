import { run } from './serve.mjs'
import { tablet } from '../scripts/browser.mjs'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
await run(async (browser, url) => {
  const p = await browser.newPage(tablet)
  p.setDefaultTimeout(4500)
  const errors = [],
    requests = []
  p.on('pageerror', (err) => errors.push(String(err)))
  p.on('request', (r) => requests.push(r.url()))
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  const find = (s) => p.locator(s)
  const click = async (s) => find(s).first().click()
  const test = (s) => '[data-test="' + s + '"]'
  const num = async (n) => {
    await p.waitForFunction((n) => document.querySelectorAll('article.card').length === n, n)
  }
  const shot = async (name) => {
    await p.waitForTimeout(200)
    await p.screenshot({ path: 'reports/' + name + '.png' })
  }
  const card = (id) => '[data-id="' + id + '"] .cardLink'
  const back = async () => {
    await p.goBack()
    await find('.gallery').waitFor()
  }
  await p.goto(url)
  await num(80)
  await shot('tablet-landscape')
  assert.equal(await find('svg.toy,#paper,.sheet').count(), 0)
  assert(!requests.some((path) => path.includes('/works/')))
  assert(!requests.some((path) => path.endsWith('/tiles.json')))
  const countThumb = requests.filter((s) => s.includes('/thumbs/')).length
  assert(countThumb < 80)
  console.log('首屏缩略图请求数', countThumb)
  await p.setViewportSize({ width: 800, height: 1280 })
  await shot('tablet-portrait')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('phone')
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390)
  await p.setViewportSize(tablet.viewport)
  await click('.switch button:nth-child(2)')
  await num(37)
  await click('.switch button:nth-child(3)')
  await num(43)
  await click('.switch button:first-child')
  await click('.categories button:nth-child(3)')
  await num(15)
  await click('.categories button:first-child')
  const q = find('input[type=search]')
  for (const name of ['56', '彩虹城堡', '长脖子恐龙', '80']) {
    await q.fill(name)
    await num(1)
  }
  await q.fill('')
  await click('.searchRow button')
  await p.getByLabel('方片', { exact: true }).fill('0')
  await click('.ranks button:nth-child(3)')
  await click('.modalFoot .primary')
  assert.equal(await find('.card').count(), 1)
  assert.equal(await find('[data-id=star]').count(), 1)
  assert.equal(await find('.card .rank:not(.rank2)').count(), 0)
  await click('.applied button')
  await num(80)
  await click('.switch button:nth-child(3)')
  await find(card('castle')).scrollIntoViewIfNeeded()
  const y = await p.evaluate(() => scrollY)
  await click(card('castle'))
  await find('.detail').waitFor()
  assert.equal(await find('defs image').count(), 22)
  await find('defs image').evaluateAll((images) => Promise.all(images.map((image) => image.decode())))
  await click('.detail .heart')
  await shot('castle')
  await click(test('start'))
  await find('.guide').waitFor()
  const before = await find('.guide .toy').innerHTML()
  await click(test('turn'))
  assert.notEqual(before, await find('.guide .toy').innerHTML())
  await click('[aria-label=放大]')
  await find('.stage.zoom').waitFor()
  await click('[aria-label=缩小]')
  for (let i = 0; i < 5; i++) await click(test('next'))
  await shot('step')
  assert.equal((await find('.number').textContent()).trim(), '6')
  await p.setViewportSize({ width: 800, height: 1280 })
  await shot('step-portrait')
  await p.setViewportSize(tablet.viewport)
  await click('[aria-label=退出跟搭]')
  await find('.detail').waitFor()
  await p.goForward()
  await find('.guide').waitFor()
  assert.equal((await find('.number').textContent()).trim(), '6')
  await p.goBack()
  await find('.detail').waitFor()
  await back()
  await num(43)
  await p.waitForTimeout(120)
  const y2 = await p.evaluate(() => scrollY)
  assert(Math.abs(y2 - y) < 3, JSON.stringify({ y, y2 }))
  await p.reload()
  await num(80)
  assert.equal(await find('[data-id=castle] .heart').getAttribute('aria-pressed'), 'true')
  await click(test('hero'))
  await find('.guide').waitFor()
  assert.equal(await find('.number').textContent(), '6')
  for (let i = 0; i < 4; i++) await click(test('next'))
  await find('.detail').waitFor()
  await back()
  assert.equal(await find('[data-id=castle] .made').count(), 1)
  for (const id of ['treasure', 'fold', 'slide', 'track', 'lift', 'goal', 'maze']) {
    await click(card(id))
    await find('.motion input').press('Home')
    await p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    const a = await find('.cover .drawing').innerHTML()
    await find('.motion input').press('End')
    await p.waitForFunction(
      (previous) => document.querySelector('.cover .drawing').innerHTML !== previous,
      a,
    )
    assert.equal(await find('.motion input').inputValue(), '100', id)
    assert.equal(await find('.guide').count(), 0)
    if (id === 'maze' || id === 'treasure') await shot(id)
    await back()
  }
  const firstPhoto = await find('[data-id=fish] img').elementHandle()
  const startCycle = requests.length
  for (let n = 0; n < 12; n++) {
    await click(card(n % 2 ? 'house' : 'fish'))
    await find('.detail').waitFor()
    if (!n) await shot('flat')
    await back()
    assert.equal(await find('.stock,.toy,.drawing,.guide').count(), 0)
  }
  assert(await firstPhoto.evaluate((img) => img === document.querySelector('[data-id=fish] img')))
  await firstPhoto.dispose()
  const workReads = requests.slice(startCycle).filter((path) => path.includes('/works/')).length
  assert.equal(workReads, 2)
  assert.equal(requests.filter((path) => path.endsWith('/tiles.json')).length, 2) // One per app load.
  await p.evaluate(() => (window.print = () => {}))
  const print = async (name, count) => {
    await click(test('print'))
    await p.waitForSelector('#paper .sheet', { state: 'attached', timeout: 30000 })
    assert.equal(await find('#paper .sheet').count(), count)
    await p.emulateMedia({ media: 'print' })
    const overflow = await p.evaluate(() =>
      Array.from(document.querySelectorAll('.sheet,.printSteps article,.entries,.overview'))
        .filter((e) => e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 3)
        .map((s) => [s.className, s.innerText.slice(0, 16), s.clientHeight, s.scrollHeight]),
    )
    assert.deepEqual(overflow, [])
    await p.pdf({
      path: 'reports/' + name + '.pdf',
      format: 'A4',
      preferCSSPageSize: true,
      printBackground: true,
      timeout: 90000,
    })
    await p.emulateMedia({ media: 'screen' })
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint')))
    await p.waitForSelector('#paper', { state: 'detached' })
    console.log(name, count, '页')
  }
  await click(card('fish'))
  await click('[aria-label=打印本篇]')
  await print('single', 1)
  await back()
  await click('[aria-label=打印图纸]')
  await p.getByText('清空', { exact: true }).click()
  await find('.options input[value=fish]').check()
  await find('.options input[value=castle]').check()
  await p.getByText('黑白打印', { exact: true }).click()
  await p.getByText('封面和目录', { exact: true }).click()
  await print('selected-mono', 5)
  await click('[aria-label=打印图纸]')
  await print('full-color', 114)
  assert.equal(await find('#paper,.toy').count(), 0)
  assert(requests.every((s) => s.startsWith(url + '/')))
  // An incomplete texture file should leave the original vector drawing usable.
  await p.route('**/tiles.json', (route) => route.fulfill({ json: {} }))
  await p.reload()
  await click(card('fish'))
  await find('.cover .drawing').waitFor()
  assert.equal(await find('.stock').count(), 1)
  assert(
    await find('.cover use').evaluateAll(
      (nodes) => nodes.length > 0 && nodes.every((node) => node.getBBox().width > 0),
    ),
  )
  assert.deepEqual(errors, [])
  await writeFile(
    'reports/e2e.json',
    JSON.stringify(
      {
        chrome: browser.version(),
        countThumb,
        y,
        y2,
        cycles: 12,
        workReads,
        motions: 7,
        printSheets: [1, 5, 114],
        errors,
      },
      null,
      2,
    ),
  )
  console.log('浏览器交互测试通过')
})
