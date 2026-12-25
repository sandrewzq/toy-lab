<script setup lang="ts">
import { computed, ref, watchPostEffect } from 'vue'
import type { Work } from './types'
import { picture, ballLayer, type View } from './renderers/magnets'
const props = defineProps<{ work: Work; view?: View; demo?: number }>()
const drawing = ref<HTMLElement>()
const movingBall = computed(
  () => props.work.motion?.kind === 'ball' && props.view?.step === undefined && !props.view?.paper,
)
const svg = computed(() => {
  if (props.work.images) return ''
  const state = movingBall.value ? { separatePath: true } : { demo: props.demo }
  return picture(props.work, { ...props.view, ...state })
})
watchPostEffect(() => {
  if (!movingBall.value) return
  const layer = drawing.value?.querySelector('.trail')
  if (layer) layer.innerHTML = ballLayer(props.work, props.view?.angle ?? 0, props.demo ?? 0)
})
</script>
<template>
  <div class="artwork" role="img" :aria-label="work.name">
    <img v-if="work.images" :src="work.images[view?.step === undefined ? 0 : view.step + 1]" alt="" />
    <div v-else ref="drawing" class="drawing" v-html="svg"></div>
  </div>
</template>
