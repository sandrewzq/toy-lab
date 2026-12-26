<script setup lang="ts">
import type { Pack } from './types'
defineProps<{ pack: Pack; counts: number[] }>()
</script>
<template>
  <div v-if="counts.some(Boolean)" class="materials">
    <template v-for="(count, i) in counts" :key="i">
      <span v-if="count"
        ><i v-if="pack.renderer === 'magnets'" :class="i ? 'triangle' : 'square'"></i
        ><i v-else class="paperSheet"></i>{{ pack.materials[i] }} <b>× {{ count }}</b></span
      >
    </template>
  </div>
</template>
