// Exercise the production Vue handlers, including capture on nested images and icons.
import assert from 'node:assert/strict'
import { run } from './serve.mjs'

await run(async (browser, url) => {
  for (const [width, height, pack] of [
    [1280, 800, 'magnets'],
    [390, 844, 'origami'],
    [390, 844, 'railway'],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true })
    page.setDefaultTimeout(5000)
    const cdp = await page.context().newCDPSession(page)
    const card = page.locator('.cardLink').first()
    const heart = page.locator('.card .heart').first()
    const series = page.locator('.categories button').nth(1)
    async function touch(target, distance, hold = 0) {
      const rect = await target.boundingBox()
      const x = Math.floor(rect.x + rect.width / 2)
      const y = Math.floor(rect.y + rect.height / 2)
      const event = (type, dy) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - dy }],
        })
      await event('touchStart', 0)
      if (distance) await event('touchMove', distance)
      if (hold) await page.waitForTimeout(hold)
      await event('touchEnd', distance)
    }
    async function settle(target) {
      await target.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }))
      await page.waitForTimeout(220)
    }
    async function stillHere() {
      await page.waitForTimeout(100)
      assert.equal(await page.locator('.gallery').isVisible(), true)
      assert.equal(await page.locator('.detail,.guide').count(), 0)
      assert.equal(await heart.getAttribute('aria-pressed'), 'false')
      assert.equal(await series.getAttribute('aria-pressed'), 'false')
    }
    try {
      await page.goto(url)
      await page.locator('[data-pack=' + pack + ']').tap()
      await card.waitFor()
      for (const target of [
        page.locator('.hero .landscape'),
        page.locator('[data-test=hero]'),
        series,
        heart,
        card,
      ]) {
        if (!(await target.isVisible())) continue
        await settle(target)
        await touch(target, 7)
        await stillHere()
      }
      // A finger landing immediately after scroll must not trigger even on a late release.
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            addEventListener('scroll', () => resolve(), { once: true })
            scrollBy(0, 15)
          }),
      )
      await touch(card, 0, 200)
      await stillHere()
      await heart.tap()
      assert.equal(await heart.getAttribute('aria-pressed'), 'true')
      await touch(card, 3)
      await page.locator('.detail').waitFor()
      await page.goBack()
      await card.waitFor()
      await settle(series)
      await series.tap()
      assert.equal(await series.getAttribute('aria-pressed'), 'true')
      console.log(pack, width, height, '✓ 短划、停滚、正常收藏、整卡打开、分类切换')
    } finally {
      await cdp.detach()
      await page.close()
    }
  }
})
