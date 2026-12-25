import { reactive, ref } from 'vue'
export type Field = 'step' | 'favorite' | 'done'
type RecordValue = { value: number; at: number }
const name = 'toy-lab:device:v1'
export const warning = ref('')
function load(): Record<string, RecordValue> {
  try {
    const raw = JSON.parse(localStorage.getItem(name) || '{}')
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
export function change(key: string, field: Field, value: number) {
  state[key + ':' + field] = { value, at: Date.now() }
  try {
    localStorage.setItem(name, JSON.stringify(state))
  } catch {
    warning.value = '本机空间不足，进度可能无法保存'
  }
}
