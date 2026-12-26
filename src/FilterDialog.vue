<script setup lang="ts">
import { ref } from 'vue'
import { levels, type Catalog } from './types'
const props = defineProps<{ pack: Catalog; limits: (number | '')[]; level: number }>()
const emit = defineEmits<{ apply: [limits: (number | '')[], level: number] }>()
const inventory = ref<(number | '')[]>(props.pack.materials.map((_, i) => props.limits[i] ?? ''))
const rank = ref(props.level)
function reset() {
  rank.value = 0
  inventory.value = inventory.value.map(() => '')
}
function apply() {
  emit('apply', [...inventory.value], rank.value)
}
</script>
<template>
  <form @submit.prevent="apply">
    <p>填入手边的数量。留空表示不限，填 0 表示没有。</p>
    <label class="inventory" v-for="(m, i) in pack.materials" :key="i"
      ><i v-if="pack.renderer === 'magnets'" :class="i ? 'triangle' : 'square'"></i>{{ m
      }}<input
        type="number"
        inputmode="numeric"
        :aria-label="m"
        v-model.number="inventory[i]"
        min="0"
        max="99999"
        placeholder="不限"
    /></label>
    <h3>难度</h3>
    <div class="ranks">
      <button
        type="button"
        v-for="(s, i) in levels"
        :key="s"
        @click="rank = i"
        :aria-pressed="rank === i"
      >
        {{ s }}
      </button>
    </div>
    <div class="modalFoot">
      <button type="button" class="outline" @click="reset">重置</button
      ><button class="primary">查看作品</button>
    </div>
  </form>
</template>
