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
  await find('[data-pack=origami]').waitFor()
  await shot('desk-tablet')
  await click('[aria-label=我的收藏]')
  await find('.shelf .empty').waitFor()
  await click('.shelf .primary')
  await click('[data-pack=magnets]')
  await num(36)
  await shot('tablet-landscape')
  assert.equal(await find('svg.toy').count(), 0)
  assert(!requests.some((path) => path.includes('/works/')))
  assert(requests.filter((path) => path.endsWith('/tiles.json')).length <= 1)
  const countThumb = requests.filter((s) => s.includes('/thumbs/')).length
  assert(countThumb < 36)
  console.log('首屏缩略图请求数', countThumb)
  await p.setViewportSize({ width: 800, height: 1280 })
  await shot('tablet-portrait')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('phone')
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390)
  await p.setViewportSize(tablet.viewport)
  await click('.switch button:nth-child(2)')
  await num(4)
  await click('.switch button:nth-child(3)')
  await num(32)
  await click('.switch button:first-child')
  await click('.categories button:nth-child(3)')
  await num(5)
  assert.equal(await find('.categories button').count(), 8)
  assert.equal(await find('.categories button').filter({ hasText: '恐龙时代' }).count(), 0)
  assert.match(await find('footer').innerText(), /7 个系列/)
  await p.getByRole('button', { name: '交通工具', exact: true }).click()
  await num(7)
  await find(card('rescue')).waitFor()
  await click('.categories button:first-child')
  const q = find('input[type=search]')
  for (const name of ['56', '彩虹城堡', '高高长颈鹿', '80']) {
    await q.fill(name)
    await num(1)
  }
  for (const [term, id] of [['直升机', 'rescue'], ['快递车', 'delivery'], ['极地冰屋', 'igloo'], ['冲线赛', 'race'], ['钻石球', 'crystal'], ['滚球塔', 'zigzag'], ['扭蛋机', 'capsule'], ['弹珠机', 'pinball'], ['高铁回旋隧道', 'express'], ['西安钟楼', 'bell']]) {
    await q.fill(term)
    await find(card(id)).waitFor()
  }
  for (const removed of [
    '丛林坦克', '回头小兔', '小霸王龙', '红色小汽车', '田野风车',
    '彩背剑龙', '长颈腕龙', '蒸汽小火车', '双层巴士', '敞篷运货车', '云梯消防车',
    '大钳螃蟹', '小直升机', '尖顶小屋', '彩虹小镇', '开合吊桥', '港口吊车',
  ]) {
    await q.fill(removed)
    await num(0)
  }
  await q.fill('飞机')
  for (const id of ['jet', 'biplane']) await find(card(id)).waitFor()
  await q.fill('')
  await click('.searchRow button')
  await p.getByLabel('小车底盘', { exact: true }).fill('0')
  await click('.modalFoot .primary')
  await num(30)
  for (const id of ['delivery', 'farmcart', 'camper', 'jet', 'biplane', 'rescue'])
    assert.equal(await find(card(id)).count(), 0)
  await click('.applied button')
  await num(36)
  await click('.searchRow button')
  await p.getByLabel('方片', { exact: true }).fill('0')
  await click('.ranks button:nth-child(3)')
  await click('.modalFoot .primary')
  assert.equal(await find('.card').count(), 1)
  assert.equal(await find('[data-id=star]').count(), 1)
  assert.equal(await find('.card .rank:not(.rank2)').count(), 0)
  await click('.applied button')
  await num(36)
  await click('.switch button:nth-child(3)')
  await find(card('castle')).scrollIntoViewIfNeeded()
  const y = await p.evaluate(() => scrollY)
  await click(card('castle'))
  await find('.detail').waitFor()
  assert.equal(await find('defs image').count(), 66)
  await find('defs image').evaluateAll((images) => Promise.all(images.map((image) => image.decode())))
  await click('.detail .heart')
  await shot('castle')
  assert.equal(await find('.preview .diagram > img').count(), 20)
  const firstPreview = find('.preview .diagram > img').first()
  await firstPreview.evaluate(async (img) => {
    img.loading = 'eager'
    await img.decode()
    img.dispatchEvent(new Event('error'))
  })
  await find('.preview:first-child .diagram svg.toy').waitFor({ state: 'attached' })
  await click(test('start'))
  await find('.guide').waitFor()
  const before = await find('.guide .toy').innerHTML()
  await click(test('turn'))
  await p.waitForFunction(
    (previous) => document.querySelector('.guide .toy')?.innerHTML !== previous,
    before,
  )
  await click('[aria-label=放大]')
  await find('.stage.zoom').waitFor()
  await click('[aria-label=缩小]')
  for (let i = 0; i < 5; i++) await click(test('next'))
  await shot('step')
  await click(test('focus'))
  await find('.landing').waitFor()
  await shot('focus')
  await click('[aria-label=下一片]')
  await click('[aria-label=返回总图]')
  await find('.landing').waitFor({ state: 'detached' })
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
  await num(32)
  await p.waitForTimeout(120)
  const y2 = await p.evaluate(() => scrollY)
  assert(Math.abs(y2 - y) < 3, JSON.stringify({ y, y2 }))
  await p.reload()
  await click('[data-pack=magnets]')
  await num(36)
  assert.equal(await find('[data-id=castle] .heart').getAttribute('aria-pressed'), 'true')
  await click(test('hero'))
  await find('.guide').waitFor()
  assert.equal(await find('.number').textContent(), '6')
  for (let i = 0; i < 16; i++) await click(test('next'))
  await find('.detail').waitFor()
  await back()
  assert.equal(await find('[data-id=castle] .made').count(), 1)
  for (const id of ['treasure', 'slide', 'track', 'goal', 'maze', 'race', 'zigzag', 'capsule', 'pinball', 'express']) {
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
    if (id === 'express') assert.equal(await find('.trail .train').count(), 1)
    if (id === 'capsule') assert.equal(await find('.trail .gate').count(), 1)
    if (id === 'race') assert.equal(await find('.trail polyline').count(), 4)
    if (['maze', 'treasure', 'race', 'zigzag', 'capsule', 'pinball', 'express'].includes(id)) await shot(id)
    await back()
  }
  const firstPhoto = await find('[data-id=fish] img').elementHandle()
  const startCycle = requests.length
  for (let n = 0; n < 12; n++) {
    await click(card(n % 2 ? 'garage' : 'fish'))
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
  assert.equal(await find('.toy').count(), 0)
  assert(requests.every((s) => s.startsWith(url + '/')))
  // An incomplete texture file should leave the original vector drawing usable.
  await p.route('**/tiles.json', (route) => route.fulfill({ json: {} }))
  await p.reload()
  await click('[data-pack=magnets]')
  await click(card('fish'))
  await find('.cover .drawing').waitFor()
  assert.equal(await find('.stock').count(), 1)
  assert(
    await find('.cover use').evaluateAll(
      (nodes) => nodes.length > 0 && nodes.every((node) => node.getBBox().width > 0),
    ),
  )
  await back()
  await q.fill('双车位车库')
  await num(1)
  await click('.homeKey')
  await click('[data-pack=origami]')
  await num(26)
  for (const [id, steps] of [
    ['airplane', 8],
    ['envelope', 6],
    ['fan', 6],
    ['shirt', 5],
    ['hat', 6],
    ['wallet', 5],
    ['house', 5],
    ['dog', 4],
    ['crane', 11],
    ['coaster', 4],
    ['bookmark', 4],
    ['sailboat', 5],
    ['fortune', 7],
    ['lily', 8],
    ['heart', 7],
    ['fox', 7],
    ['star', 7],
    ['tulip', 4],
    ['cup', 6],
    ['monster', 4],
    ['balloon', 7],
    ['box', 6],
    ['camera', 5],
    ['kabuto', 7],
    ['frog', 8],
  ]) {
    await click(card(id))
    await find('.detail').waitFor()
    assert.equal(await find('.preview').count(), steps)
    await click(test('start'))
    await find('.guide .artwork img').waitFor()
    await find('.guide .artwork img').evaluate((img) => img.decode())
    assert.match(await find('.guide img').getAttribute('src'), new RegExp(id + '-1[.]webp'))
    await click('[aria-label=退出跟搭]')
    await find('.detail').waitFor()
    await back()
  }
  await click(card('boat'))
  await click('.detail .heart')
  await click(test('start'))
  for (let n = 1; n <= 17; n++) {
    await find('.guide .artwork img').evaluate((img) => img.decode())
    assert.match(await find('.guide img').getAttribute('src'), new RegExp('boat-' + n + '[.]webp'))
    if (n === 3) await shot('fold')
    if (n < 17) await click(test('next'))
  }
  await click('[aria-label=退出跟搭]')
  await back()
  await click('.homeKey')
  await shot('desk-resume')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('desk-phone')
  await click('.resume')
  await find('.guide').waitFor()
  assert.equal(await find('.number').innerText(), '17')
  await click(test('next'))
  await click(test('next'))
  await find('.detail').waitFor()
  await p.goBack()
  await click('[aria-label=我的收藏]')
  assert.equal(await find('.sheet').count(), 2)
  await click('.shelf .crumb button')
  await click('[data-pack=magnets]')
  await num(1)
  assert.equal(await q.inputValue(), '双车位车库')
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
        motions: 5,
        errors,
      },
      null,
      2,
    ),
  )
  console.log('浏览器交互测试通过')
})

// A partial install can still open a single valid pack. Check recovery without touching device storage.
await run(async (browser, url) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(3800)
  const click = (selector) => page.locator(selector).first().click()
  await page.route('**/content/packs.json', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ json: (await response.json()).filter((p) => p.id === 'magnets') })
  })
  await page.goto(url)
  await click('[data-pack=magnets]')
  await page.locator('[data-id=castle]').scrollIntoViewIfNeeded()
  const y = await page.evaluate(() => scrollY)
  await page.evaluate(() => document.querySelector('.homeKey').click())
  await click('[data-pack=magnets]')
  await page.locator('.gallery').waitFor()
  assert(Math.abs(y - (await page.evaluate(() => scrollY))) < 3)
  await page.route('**/works/castle.json', (r) => r.abort(), { times: 1 })
  await click('[data-id=castle] .cardLink')
  await click('.empty .primary')
  await click('[data-test=start]')
  await click('[data-test=next]')
  await click('[aria-label=对照成品]')
  await page.waitForFunction(() => document.querySelectorAll('.guide use').length === 47)
  await click('[aria-label=回到本步]')
  assert.equal(await page.locator('.number').textContent(), '2')
  await page.route('**/content/packs.json', (r) => r.fulfill({ json: [] }), { times: 1 })
  await page.reload()
  await click('.empty .primary')
  await page.locator('[data-pack=magnets]').waitFor()
  await page.close()
})
