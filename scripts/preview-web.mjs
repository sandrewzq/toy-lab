import { execFile } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'

// Reuse this checkout's preview even if Vite had to pick a different port.
const portFile = 'node_modules/.toy-lab-preview-port'
const previousPort = Number(await readFile(portFile, 'utf8').catch(() => ''))
const previousUrl = `http://localhost:${previousPort}/`
const marker = 'X-Toy-Lab-Preview'
const previous =
  previousPort &&
  (await fetch(previousUrl, {
    method: 'HEAD',
    redirect: 'error',
    signal: AbortSignal.timeout(1000),
  }).catch(() => null))
const reuse = previous?.headers?.get(marker) === '1'
const url = reuse ? previousUrl : await start()
if (reuse) console.log('预览已在运行，正在重新打开', url)
execFile('open', [url], (error) => {
  if (error) console.warn('请在浏览器中打开', url)
})

async function start() {
  const packs = JSON.parse(await readFile('content/packs.json', 'utf8'))
  // Keep the original manuals, reviews, APKs and local tooling out of the LAN preview.
  const allow = ['index.html', 'src', 'public', 'node_modules', 'content/packs.json']
  for (const { id } of packs) {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(id)) throw Error('无效的内容包名称')
    for (const part of ['index.json', 'works', 'thumbs', 'assets']) {
      allow.push(`content/${id}/${part}`)
    }
  }

  const server = await createServer({
    optimizeDeps: { entries: ['index.html'] },
    server: {
      host: '0.0.0.0',
      port: 5173,
      headers: { [marker]: '1' },
      fs: { allow },
      watch: {
        ignored: ['**/{.tools,src-tauri,docs,future,release,reports,inputs}/**'],
      },
    },
  })

  await server.listen()
  const { local, network } = server.resolvedUrls
  await writeFile(portFile, new URL(local[0]).port)
  console.log('\n玩具实验室已启动')
  console.log('本机预览  ', local[0])
  for (const url of network) {
    const lan = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(new URL(url).hostname)
    console.log(lan ? '手机和平板' : '其他网络  ', url)
  }
  console.log('请在可信的同一局域网内访问。保留此窗口，按 Control + C 停止预览。\n')
  process.once('SIGINT', async () => {
    await server.close()
    console.log('\n本地预览已停止。')
  })
  return local[0]
}
