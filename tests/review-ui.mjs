import { readFile } from 'node:fs/promises'
import { launch } from '../scripts/browser.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1250, height: 870 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 150))
  })
  page.setDefaultTimeout(3000)
  await page.goto(pathToFileURL('reports/05-自动审校/玩具实验室-审校工作台.html').href)
  await page.context().setOffline(true)
  await page.locator('nav button').last().click()
  await page.fill('#query', 'castle')
  await page.selectOption('#rule', 'hidden')

  await page.getByText('定位第 28 片').click()
  assert.equal(await page.locator('#art .landing').count(), 1)
  await page.getByText('90°', { exact: true }).click()
  await page.locator('nav button').nth(1).click()
  assert.equal(await page.locator('h2').textContent(), '彩虹城堡')
  await page.fill('#query', 'boat')
  await page.locator('#pages button').last().click()
  assert.ok(await page.locator('#art img').evaluate((i) => i.decode().then(() => i.naturalWidth > 0)))
  await page.locator('article details').last().locator('summary').click()
  await page.fill('#notes', '试记')
  const ready = page.waitForEvent('download')
  await page.click('#export')
  const download = await ready
  const data = JSON.parse(await readFile(await download.path(), 'utf8'))
  assert.equal(data['样板/折纸/boat'], '试记')
  await download.delete()
  await page.reload()
  await page.locator('nav button').nth(1).click()
  await page.fill('#query', 'boat')
  assert.equal(await page.inputValue('#notes'), '试记')
  await page.locator('nav button').last().click()
  await page.fill('#query', 'ankylo')
  assert.match(await page.locator('#findings').textContent(), /10 片方片/)
  for (const width of [390, 800, 1280]) {
    await page.setViewportSize({ width, height: 840 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors, [])
  console.log('review UI OK')
} finally {
  await browser.close()
}
