import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { launch, source } from '../scripts/browser.mjs'
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
}
export async function run(test, root = 'dist') {
  await mkdir('reports', { recursive: true })
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname
    try {
      const relative = path === '/' ? 'index.html' : path.slice(1)
      const file = resolve(root, relative)
      if (!file.startsWith(resolve(root) + sep)) throw Error()
      const bytes = await readFile(path === '/original.html' ? new URL(source(process.argv[2])) : file)
      res.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-store' })
      res.end(bytes)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  let browser
  try {
    browser = await launch()
    await test(browser, 'http://127.0.0.1:' + server.address().port)
  } finally {
    await browser?.close()
    server.closeAllConnections()
    await new Promise((r) => server.close(r))
  }
}
