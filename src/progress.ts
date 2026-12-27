import type { Catalog } from './types'
import { reactive, ref } from 'vue'
export type Field = 'step' | 'favorite' | 'done'
type RecordValue = { value: number; at: number; edition?: number; restart?: boolean; piece?: number }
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
// Edition 2 keeps all steps before a changed assembly. A piece within a
// rewritten step cannot be carried over even when its step number is unchanged.
export function remapRebuilt(records: Record<string, RecordValue>, packs: Catalog[]) {
  let changed = false
  for (const p of packs) {
    for (const [id, first] of Object.entries(p.rebuildFrom ?? {})) {
      const k = p.id + '/' + id + ':step'
      const saved = records[k]
      if (!saved || (saved.edition ?? 0) >= 2) continue
      records[k] =
        saved.value < first
          ? { ...saved, edition: 2 }
          : {
              value: first,
              at: saved.at,
              edition: 2,
              restart: first === 0 && (saved.value > 0 || !!saved.restart),
            }
      changed = true
    }
  }
  return changed
}
export function upgradeProgress(packs: Catalog[]) {
  const legacy = remapLegacy(state, packs)
  let changed = remapRebuilt(state, packs) || legacy
  // The first trial saved a five-piece open crossing. Its steps and completion
  // do not transfer to the continuous figure eight. Keep the favourite.
  if (
    packs.some((p) => p.id === 'railway' && p.items.some((b) => b.id === 'crossing' && b.length === 4))
  ) {
    const k = 'railway/crossing'
    if (state[k + ':loopEdition']?.value !== 2) {
      const saved = record(k, 'step')
      if (saved) state[k + ':step'] = { value: 0, at: saved.at, edition: 1, restart: true }
      delete state[k + ':done']
      state[k + ':loopEdition'] = { value: 2, at: Date.now() }
      changed = true
    }
  }
  if (changed) persist()
}
export function change(key: string, field: Field, value: number, piece?: number | null) {
  const previous = record(key, field)
  if (field === 'step' && piece === undefined && previous?.value === value) piece = previous.piece
  state[key + ':' + field] = {
    value,
    at: Date.now(),
    ...(field === 'step'
      ? { edition: key.startsWith('magnets/') ? 2 : 1, piece: piece ?? undefined }
      : {}),
  }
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
