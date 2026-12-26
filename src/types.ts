export type Renderer = 'magnets' | 'pictures'
export interface Pack {
  schema: 1
  id: string
  name: string
  title: string
  renderer: Renderer
  version: string
  series: string[]
  materials: string[]
  unit: string
  featured: string
  order: string[]
  legacySteps?: Record<string, number[]>
}
export interface Card {
  id: string
  number: number
  name: string
  level: number
  cat: number
  bg: string
  flat: boolean
  desc?: string
  keywords: string
  needs: number[]
  length: number
  version: string
}
export interface Catalog extends Pack {
  items: Card[]
  revision: string
}
export interface Piece {
  p: number[][]
  color: string
  step: number
  mark?: [string, number, number]
}
export type Motion = {
  from: string
  to: string
  pose: number
  path?: number[][]
} & (
  | { kind: 'hinge'; count: number; max: number }
  | { kind: 'accordion'; start: number; range: number }
  | { kind: 'bridge'; max: number }
  | { kind: 'ball'; path: number[][] }
)
export interface Work extends Omit<Card, 'length' | 'version'> {
  note: string
  play: string
  steps: [string, string][]
  added: number[][]
  images?: string[]
  pieces: Piece[]
  az?: number
  el?: number
  backStep?: number
  labels?: [string, number, number, number?][]
  motion?: Motion
}
export const levels = ['不限', '入门', '进阶', '挑战']
export const serial = (n: number) => String(n).padStart(2, '0')
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const validId = (id: string) => typeof id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(id)
