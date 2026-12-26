import { pathToFileURL } from 'node:url'
import { run } from './serve.mjs'
import assert from 'node:assert/strict'
const root = process.argv[2] || '.tools/railway-dist'
await run(async (browser, url) => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    isMobile: true,
    hasTouch: true,
  })
  page.setDefaultTimeout(3400)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (r) => {
    if (!r.url().startsWith(url)) errors.push(r.url())
  })
  const find = (s) => page.locator(s)
  const click = (s) => find(s).first().click()
  const button = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const shot = async (name) => {
    await page.waitForTimeout(100)
    await page.screenshot({ path: 'reports/railway-' + name + '.png' })
  }
  const size = async (width, height) => {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(100)
  }
  await page.goto(url)
  await find('[data-pack=railway]').waitFor()
  if (root === 'dist')
    assert.deepEqual(
      await find('[data-pack]').evaluateAll((els) => els.map((e) => e.getAttribute('data-pack'))),
      ['magnets', 'origami', 'railway'],
    )
  await shot('home')
  await click('[data-pack=railway]')
  assert.equal(await find('article.card').count(), 12)
  assert.equal(await find('article.card').first().getAttribute('data-id'), 'crossing')
  await shot('gallery')
  await click('.railMeasure button')
  await shot('calibration')
  const input = (label, value) => page.getByLabel(label, { exact: true }).fill(value)
  await input('车高', '57')
  await input('两墩净宽', '80')
  await input('车宽', '46')
  await page.getByLabel('左坡高端').selectOption('socket')
  assert.match(await find('.bridge').locator('..').innerText(), /空间不足.*-5.*[\s\S]*余 34.*[\s\S]*反接/)
  await input('实测净高', '60')
  assert.match(await find('.bridge').locator('..').innerText(), /余 3 mm/)
  await input('大弯半径', '216')
  assert.match(await find('.bridge').locator('..').innerText(), /可合拢/)
  const bridgeChoice = page.getByLabel('试算桥洞')
  await bridgeChoice.selectOption('triple')
  await input('小弯半径', '108')
  for (const [id, n] of Object.entries({ butterfly: 1, gourd: 1, twin: 2, triple: 3 })) {
    await bridgeChoice.selectOption(id)
    assert.ok((await find('.bridge').locator('..').innerText()).includes(n + ' 个洞口均对准'))
  }
  await input('小弯半径', '110')
  assert.match(await find('.bridge').locator('..').innerText(), /未闭合/)
  await bridgeChoice.selectOption('crossing')
  await input('坡轨水平长', '210')
  assert.match(await find('.bridge').locator('..').innerText(), /未闭合/)
  const selectLoop = page.getByLabel('试算路线')
  await selectLoop.selectOption('hill')
  assert.match(await find('.result strong').first().innerText(), /翻山环线首尾相差 12 mm/)
  await selectLoop.selectOption('station')
  assert.match(await find('.result strong').first().innerText(), /山顶车站首尾相差 12 mm/)
  await selectLoop.selectOption('corner')
  assert.match(await find('.result strong').first().innerText(), /高架转角首尾相差 8.49 mm/)
  for (const id of ['peanut', 'flower', 'hairpin', 'peaks']) {
    await selectLoop.selectOption(id)
    assert.match(await find('.result strong').first().innerText(), /相差 0 mm，方向差 0°/)
  }
  await input('单块转角（°）', '44')
  await find('.result .problem').first().waitFor()
  await button('关闭')
  await click('.railMeasure button')
  assert.equal(await page.getByLabel('车高', { exact: true }).inputValue(), '57')
  await button('清空实测值')
  await button('关闭')
  await button('材料与难度')
  await input('坡轨', '0')
  await button('查看作品')
  assert.equal(await find('article.card').count(), 2)
  await find('text=翻山环线还缺坡轨 2 块').waitFor()
  await find('text=立体跨线桥还缺坡轨 2 块').waitFor()
  await button('材料与难度')
  await button('分开数')
  await input('上坡', '2')
  await input('下坡', '0')
  await button('查看作品')
  await find('text=立体跨线桥还缺下坡 1 块').waitFor()
  await find('text=双峰环线还缺下坡 2 块').waitFor()
  await click('[data-id=flower] .cardLink')
  await click('[data-test=start]')
  await button('逐块看')
  await button('下一块')
  await button('下一块')
  await shot('flower')
  await button('立体')
  await button('对照成品')
  await button('回到本步')
  await find('[data-piece="2"][data-state=next]').waitFor()
  await size(360, 640)
  await shot('flower-phone')
  await page.reload()
  await click('.resume')
  await find('.guide [data-piece="2"][data-state=next]').waitFor()
  await button('返回总图')
  await button('退出跟搭')
  await click('.crumb button')
  await click('[data-pack=railway]')
  await click('[data-id=crossing] .cardLink')
  await shot('bridge-phone')
  await click('[data-test=start]')
  for (let i = 0; i < 2; i++) await click('[data-test=next]')
  await shot('bridge-step')
  for (const [w, h] of [
    [320, 480],
    [360, 640],
    [640, 360],
    [800, 1280],
    [1280, 800],
  ]) {
    await size(w, h)
    await shot('bridge-' + w)
    assert.equal(await find('.guide .number').innerText(), '3')
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll('.guide button')]
        .filter((b) => {
          const r = b.getBoundingClientRect()
          return (
            r.left < -1 ||
            r.right > innerWidth + 1 ||
            r.bottom > innerHeight + 1 ||
            b.scrollWidth > b.clientWidth + 1 ||
            !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
        })
        .map((b) => b.outerHTML.slice(0, 100)),
    )
    assert.deepEqual(bad, [], w + ' ' + bad)
  }
  await button('看桥下')
  await shot('side')
  await button('看下层')
  await shot('lower')
  assert.equal(await find('.guide [data-piece]').count(), 14)
  await button('立体')
  await click('[data-test=next]')
  await button('逐块看')
  for (let i = 0; i < 5; i++) await button('下一块')
  await find('.guide [data-piece="15"][data-state=next]').waitFor()
  assert.match(await find('.instruction p').innerText(), /第一块/)
  await shot('last-joint')
  await button('返回总图')
  await click('[data-test=next]')
  await shot('complete')
  await button('俯视')
  await shot('loop-top')
  await click('[data-test=next]')
  await find('.detail').waitFor()
  await find('.play button:has-text("已完成")').waitFor()
  assert.deepEqual(errors, [])
  await size(360, 640)
  for (const [id, count] of Object.entries({
    peanut: 16,
    flower: 16,
    hill: 12,
    hairpin: 10,
    corner: 12,
    station: 16,
    peaks: 12,
    butterfly: 16,
    gourd: 19,
    twin: 22,
    triple: 28,
  })) {
    await page.goto(url)
    await click('[data-pack=railway]')
    await click('[data-id=' + id + '] .cardLink')
    await click('[data-test=start]')
    for (let step = 0; step < 4; step++) {
      assert.equal(await find('.guide .number').innerText(), String(step + 1))
      assert.equal(await find('.guide [data-piece]').count(), count)
      if (id === 'station' && step === 0) {
        await button('逐块看')
        await button('下一块')
        assert.match(await find('.instruction p').innerText(), /长直接在坡顶/)
        await button('下一块')
        assert.match(await find('.instruction p').innerText(), /低端落到地面/)
        await button('返回总图')
      }
      if (id === 'hairpin' && step === 1) {
        await button('逐块看')
        assert.match(await find('.instruction p').innerText(), /小弯.*同一高度/)
        await button('返回总图')
      }
      const holes = { butterfly: 1, gourd: 1, twin: 2, triple: 3 }[id]
      if (step === 2 && holes) {
        await button('看桥下')
        await find('.guide [data-opening]').first().waitFor()
        assert.equal(await find('.guide [data-opening]').count(), holes)
        await shot(id + '-side')
        await button('看下层')
        await find('.guide [data-opening]').first().waitFor({ state: 'detached' })
        assert.equal(await find('.guide [data-piece]').count(), count - holes - 2)
        await button('立体')
        await button('逐块看')
        await button('下一块')
        assert.match(await find('.instruction p').innerText(), /长直跨过下层/)
        await button('返回总图')
      }
      if (step === 3) {
        await find('.guide [data-piece="' + (count - 1) + '"][data-state=next]').waitFor()
        const pieces = await find('.guide [data-state=next]').count()
        await button('逐块看')
        for (let j = 1; j < pieces; j++) await button('下一块')
        await find('.guide [data-piece="' + (count - 1) + '"][data-state=next]').waitFor()
        assert.match(await find('.instruction p').innerText(), /第一块/)
        await button('返回总图')
      }
      await click('[data-test=next]')
    }
    await find('.guide [data-piece="' + (count - 1) + '"][data-state=placed]').waitFor()
    assert.equal(await find('.guide [data-state=placed]').count(), count)
    const supports = {
      hairpin: 5,
      corner: 3,
      station: 2,
      peaks: 2,
      butterfly: 2,
      gourd: 2,
      twin: 3,
      triple: 4,
    }
    if (id in supports) assert.equal(await find('.guide [data-support]').count(), supports[id])
    await shot(id + '-complete')
    await click('[data-test=next]')
    await find('.play button:has-text("已完成")').waitFor()
  }
  assert.deepEqual(errors, [])
  if (root === 'dist') {
    console.log('正式构建木质轨道跟搭通过')
    return
  }
  const file = await browser.newPage()
  file.setDefaultTimeout(3000)
  file.on('requestfailed', (r) => errors.push(r.url()))
  file.on('pageerror', (e) => errors.push(e.message))
  await file.context().setOffline(true)
  await file.goto(pathToFileURL('reports/木质轨道试搭.html').href)
  await file.click('[data-pack=railway]')
  assert.equal(await file.locator('article.card').count(), 12)
  await file.click('[data-id=flower] .cardLink')
  await file.click('[data-test=start]')
  await file.click('[data-test=next]')
  await file.reload()
  await file.click('.resume')
  assert.equal(await file.locator('.guide .number').innerText(), '2')
  assert.deepEqual(errors, [])
  console.log('木轨试搭通过')
}, root)
