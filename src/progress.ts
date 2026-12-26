import type { Catalog } from './types'
import { reactive, ref } from 'vue'
export type Field = 'step' | 'favorite' | 'done'
type RecordValue = { value: number; at: number; edition?: number; restart?: boolean }
const name = 'toy-lab:device:v1'
interface AndroidProgress {
  read(): string | null
  save(snapshot: string): boolean
}
const android = (globalThis as typeof globalThis & { ToyProgress?: AndroidProgress }).ToyProgress
export const warning = ref('')
function load(): Record<string, RecordValue> {
  try {
    // Earlier APKs used the browser store. Carry it forward on the first change.
    const raw = JSON.parse(android?.read() ?? localStorage.getItem(name) ?? '{}')
    return Object.fromEntries(
      Object.entries(raw).filter(([, item]) => {
        const v = item as RecordValue
        return v && Number.isInteger(v.value) && v.value >= 0 && Number.isFinite(v.at)
      }),
    ) as Record<string, RecordValue>
  } catch {
    return {}
  }
}
const state = reactive(load())
export const record = (key: string, f: Field) => state[key + ':' + f]
export const value = (key: string, f: Field) => record(key, f)?.value ?? 0
// A step is the current instruction. Only pieces from earlier steps are known to be in place.
export function remapLegacy(records: Record<string, RecordValue>, packs: Catalog[]) {
  let changed = false
  for (const p of packs) {
    for (const [id, map] of Object.entries(p.legacySteps ?? {})) {
      const k = p.id + '/' + id + ':step'
      const saved = records[k]
      if (!saved || saved.edition !== undefined) continue
      const value = map[saved.value] ?? 0
      records[k] = { value, at: saved.at, edition: 1, restart: value === 0 && saved.value > 0 }
      changed = true
    }
  }
  return changed
}
export function upgradeProgress(packs: Catalog[]) {
  if (remapLegacy(state, packs)) persist()
}
export function change(key: string, field: Field, value: number) {
  state[key + ':' + field] = { value, at: Date.now(), ...(field === 'step' ? { edition: 1 } : {}) }
  persist()
}
function persist() {
  try {
    const snapshot = JSON.stringify(state)
    if (android) {
      if (!android.save(snapshot)) throw Error('进度写入失败')
    } else localStorage.setItem(name, snapshot)
  } catch {
    warning.value = '进度未能保存，请检查本机存储空间'
  }
}
