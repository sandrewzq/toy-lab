import { launch } from '../scripts/browser.mjs'
import { pathToFileURL } from 'node:url'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const root = 'reports/06-全库审校/'
const browser = await launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.setDefaultTimeout(4500)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(root + '玩具实验室-审校工作台.html').href)
  await page.waitForSelector('#list button')
  const results = []
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const result = await page.evaluate(() => {
      const list = () => [...document.querySelectorAll('#list button')]
      const pages = () => [...document.querySelectorAll('#pages button')]
      let steps = 0,
        count = 0
      for (let i = 0; i < list().length; i++) {
        list()[i].click()
        const name = document.querySelector('h2').textContent
        if (!document.querySelector('.decision')) throw Error('无处置记录 ' + name)
        count++
        const buttons = pages()
        for (const b of buttons) {
          b.click()
          const svg = document.querySelector('#art svg')
          const bounds = svg?.getBBox()
          if (
            !bounds?.width ||
            !bounds.height ||
            !svg.querySelector('use') ||
            /NaN|Infinity|undefined/.test(svg.innerHTML)
          )
            throw Error(name + ' ' + b.textContent)
          if (document.documentElement.scrollWidth > innerWidth + 1) throw Error('页面溢出 ' + name)
          if (b.textContent !== '成品') {
            steps++
            if (!document.querySelector('#caption').textContent.startsWith('第 ' + b.textContent + ' 步'))
              throw Error(name + '文案')
          }
        }
      }
      return { steps, count }
    })
    assert.deepEqual(result, { steps: 585, count: 79 })
    results.push({ width, height, ...result })
  }
  await page.fill('#query', 'fish')
  assert.match(await page.textContent('.decision'), /重设结构/)
  await page.locator('nav button').nth(2).click()
  assert.match(await page.textContent('h2'), /小鱼/)
  await page.locator('nav button').nth(1).click()
  assert.match(await page.textContent('.decision'), /继续下架/)
  await page.locator('nav button').last().click()
  assert.match(await page.textContent('h2'), /甲龙/)
  assert.deepEqual(errors, [])
  await writeFile(root + '浏览器核验.json', JSON.stringify({ offline: true, results, errors }, null, 2))
  console.log(results)
} finally {
  await browser.close()
}
