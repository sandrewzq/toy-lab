import type { Card, Catalog, Work } from './types'
import { validId } from './types'
import { validateCatalog, validateWork } from './validate'
export const key = (p: Catalog, b: Card) => p.id + '/' + b.id
// Work categories reference stable indices, even when an entire series is retired.
export function activeSeries(p: Catalog) {
  const used = new Set(p.items.map((b) => b.cat))
  return p.series.map((name, cat) => ({ name, cat })).filter(({ cat }) => used.has(cat))
}
// A standalone trial can embed a small offline pack in the document.
const data = typeof document === 'undefined' ? null : document.getElementById('offline-pack')
const offline = data?.textContent ? JSON.parse(data.textContent) : undefined
const prefix = (p: Catalog) => '/content/' + p.id + '/'
export const thumb = (p: Catalog, b: Card) =>
  offline?.thumbs[b.id] ?? prefix(p) + 'thumbs/' + b.id + '.webp'
async function read<T>(path: string): Promise<T> {
  if (offline) return offline.files[path]
  const response = await fetch(path)
  if (!response.ok) throw Error('缺少本地文件 ' + path)
  return response.json()
}
export async function catalogs() {
  const list = await read<{ id: string; revision: string }[]>('/content/packs.json')
  if (!list.length || !list.every((x) => validId(x.id))) throw Error('内容包清单有误')
  return Promise.all(
    list.map(async (item) => {
      const p = await read<Catalog>('/content/' + item.id + '/index.json')
      validateCatalog(p)
      if (p.id !== item.id || p.revision !== item.revision) throw Error('本地内容版本不一致')
      return p
    }),
  )
}
const recent = new WeakMap<Catalog, Map<string, Promise<Work>>>()
export function fetchWork(p: Catalog, c: Card) {
  let cache = recent.get(p)
  if (!cache) {
    cache = new Map()
    recent.set(p, cache)
  }
  let entry = cache.get(c.id)
  if (entry) cache.delete(c.id)
  else {
    entry = readWork(p, c)
    entry.catch(() => {
      if (cache.get(c.id) === entry) cache.delete(c.id)
    })
  }
  cache.set(c.id, entry)
  if (cache.size > 8) cache.delete(cache.keys().next().value!)
  return entry
}
async function readWork(p: Catalog, c: Card) {
  const w = await read<Work>(prefix(p) + 'works/' + c.id + '.json')
  validateWork(p, w, p.order.indexOf(c.id))
  if (
    w.number !== c.number ||
    c.length !== w.steps.length ||
    c.name !== w.name ||
    String(c.needs) !== String(w.needs)
  )
    throw Error('索引内容不匹配')
  if (p.renderer === 'pictures') w.images = w.images!.map((f) => prefix(p) + 'assets/' + f)
  return w
}
