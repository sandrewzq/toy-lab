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
  if (!path) throw new Error('历史对照需显式指定外部文件路径')
  return pathToFileURL(resolve(path)).href
}
