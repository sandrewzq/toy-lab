<script setup lang="ts">
import { kinds } from './geometry'
import { partPicture } from './draw'
defineProps<{ index: number; down?: boolean }>()
</script>
<template>
  <span class="railIcon" aria-hidden="true" v-html="partPicture(down ? 'down' : kinds[index])"></span>
</template>
<style scoped>
.railIcon {
  display: block;
  width: clamp(60px, 7vw, 100px);
  height: auto;
  aspect-ratio: 2.5;
  flex: none;
}
.railIcon :deep(svg) {
  width: 100%;
  height: 100%;
  stroke-width: 0;
}
</style>
