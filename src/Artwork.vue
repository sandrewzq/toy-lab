<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch, watchPostEffect } from 'vue'
import { railway, type Camera } from './railway/draw'
import type { Work } from './types'
import { picture, ballLayer, type View } from './renderers/magnets'
const props = defineProps<{ work: Work; view?: View & { camera?: Camera }; demo?: number }>()
const drawing = ref<HTMLElement>()
const movingBall = computed(() => props.work.motion?.kind === 'ball' && props.view?.step === undefined)
const svg = shallowRef('')
let frame = 0
function draw() {
  frame = 0
  if (props.work.images) {
    svg.value = ''
    return
  }
  if (props.work.route) {
    svg.value = railway(props.work.route, props.view)
    return
  }
  const state = movingBall.value ? { separatePath: true } : { demo: props.demo }
  svg.value = picture(props.work, { ...props.view, ...state })
}
draw()
// Rapid step taps update the step number immediately, but the drawing catches up once per frame.
watch([() => props.work, () => props.view, () => props.demo, movingBall], () => {
  if (!frame) frame = requestAnimationFrame(draw)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
watchPostEffect(() => {
  if (!movingBall.value) return
  const layer = drawing.value?.querySelector('.trail')
  if (layer) layer.innerHTML = ballLayer(props.work, props.view?.angle ?? 0, props.demo ?? 0)
})
</script>
<template>
  <div
    class="artwork"
    role="img"
    :aria-label="work.name + (view?.step !== undefined ? ' 第 ' + (view.step + 1) + ' 步' : '')"
  >
    <img v-if="work.images" :src="work.images[view?.step === undefined ? 0 : view.step + 1]" alt="" />
    <div v-else ref="drawing" class="drawing" v-html="svg"></div>
  </div>
</template>
