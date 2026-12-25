import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME || (existsSync(chrome) ? chrome : undefined),
  })
export const tablet = {
  viewport: { width: 1280, height: 800 },
  hasTouch: true,
  deviceScaleFactor: 1,
}
export function source(path = process.env.SOURCE) {
  const name = '磁力片拼搭手册·80个作品.html'
  const input =
    path || ['inputs', '.', '../../调研报告'].map((dir) => resolve(dir, name)).find(existsSync)
  if (!input) throw new Error('缺少 80 作品原稿，请传入文件路径或将原稿放入 inputs 目录')
  return pathToFileURL(resolve(input)).href
}
