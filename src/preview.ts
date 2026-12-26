import type { Work } from './types'

// Only long magnetic guides need bitmaps to avoid mounting whole rows of SVG during a fling.
export function previewPath(pack: string, work: Work, step: number) {
  if (work.route || work.images || work.steps.length <= 10) return ''
  return `/content/${pack}/previews/${work.id}/${step}.webp`
}

export function previewView(work: Work, step: number) {
  return { step, shadow: false, measure: work.id === 'bridge' && step === 0 }
}
