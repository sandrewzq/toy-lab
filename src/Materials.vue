<script setup lang="ts">
import type { Pack } from './types'
import PartIcon from './railway/PartIcon.vue'
import { materialShape } from './shapes'
defineProps<{ pack: Pack; counts: number[]; down?: boolean }>()
</script>
<template>
  <div v-if="counts.some(Boolean)" class="materials">
    <template v-for="(count, i) in counts" :key="i">
      <span v-if="count"
        ><PartIcon v-if="pack.renderer === 'railway'" :index="i" :down="down && i === 4" /><i
          v-else-if="pack.renderer === 'magnets'"
          :class="materialShape(pack, i)"
        ></i
        ><i v-else class="paperSheet"></i>{{ pack.materials[i] }} <b>× {{ count }}</b></span
      >
    </template>
  </div>
</template>
