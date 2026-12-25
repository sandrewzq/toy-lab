import { launch, source, tablet } from '../scripts/browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const p = await browser.newPage(tablet)
  p.setDefaultTimeout(8000)
  await p.goto(source(process.argv[2]))
  const click = async (sel) => p.locator(sel).first().click()
  console.log(
    await p.evaluate(() => [
      books.length,
      document.querySelectorAll('*').length,
      Object.keys(books[0]),
      books.map((b) => b.id),
    ]),
  )
  await p.screenshot({ path: 'reports/prototype.png' })
  await click('[data-action=filter][data-id=solid]')
  assert.equal(await p.locator('.card').count(), 43)
  await click('.cardLink[href="#castle"]')
  await click('.cover [data-action=turn]')
  await click('.cta[data-action=focus]')
  await click('[data-action=forward]')
  await click('.focused [data-action=turn]')
  await p.screenshot({ path: 'reports/prototype-guide.png' })
  await click('[data-action=close]')
  await click('.cover [data-action=print]')
  await p.evaluate(() => (window.print = () => {}))
  await click('[data-action=confirm]')
  console.log('castle pages', await p.locator('.sheet').count())
  await click('.return')
  await click('.cardLink[href="#treasure"]')
  await p.locator('#demo').press('End')
  assert.equal(await p.evaluate(() => demo), 1)
  await p.screenshot({ path: 'reports/prototype-motion.png' })
} finally {
  await browser.close()
}
