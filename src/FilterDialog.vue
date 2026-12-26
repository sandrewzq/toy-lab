<script setup lang="ts">
import { splitMaterials } from './railway/geometry'
import { ref } from 'vue'
import { levels, type Catalog } from './types'
import PartIcon from './railway/PartIcon.vue'
import { materialShape } from './shapes'
const props = defineProps<{ pack: Catalog; limits: (number | '')[]; level: number }>()
const emit = defineEmits<{ apply: [limits: (number | '')[], level: number] }>()
const inventory = ref<(number | '')[]>(props.pack.materials.map((_, i) => props.limits[i] ?? ''))
const tracks = props.pack.renderer === 'railway'
const separate = ref(tracks && props.limits.length === splitMaterials.length)
const slopes = ref<(number | '')[]>(separate.value ? props.limits.slice(4) : ['', ''])
if (separate.value) inventory.value[4] = ''
const rank = ref(props.level)
function reset() {
  rank.value = 0
  slopes.value = ['', '']
  separate.value = false
  inventory.value = inventory.value.map(() => '')
}
function apply() {
  emit(
    'apply',
    separate.value ? [...inventory.value.slice(0, 4), ...slopes.value] : [...inventory.value],
    rank.value,
  )
}
</script>
<template>
  <form @submit.prevent="apply">
    <p>填入手边的数量。留空表示不限，填 0 表示没有。</p>
    <label
      class="inventory"
      v-for="(m, i) in separate ? pack.materials.slice(0, 4) : pack.materials"
      :key="i"
      ><PartIcon v-if="pack.renderer === 'railway'" :index="i" /><i
        v-else-if="pack.renderer === 'magnets'"
        :class="materialShape(pack, i)"
      ></i
      >{{ m
      }}<input
        type="number"
        inputmode="numeric"
        :aria-label="m"
        v-model.number="inventory[i]"
        min="0"
        max="99999"
        placeholder="不限"
    /></label>
    <template v-if="tracks">
      <div class="ranks">
        <button type="button" :aria-pressed="!separate" @click="separate = false">坡轨可互换</button>
        <button type="button" :aria-pressed="separate" @click="separate = true">分开数</button>
      </div>
      <template v-if="separate">
        <p>按图中方向，左坡高端是圆头，右坡高端是圆孔。</p>
        <label class="inventory" v-for="(m, i) in splitMaterials.slice(4)" :key="m">
          <PartIcon :index="4" :down="i === 1" />{{ m }}
          <input
            type="number"
            inputmode="numeric"
            :aria-label="m"
            v-model.number="slopes[i]"
            min="0"
            max="99999"
            placeholder="不限"
          />
        </label>
      </template>
    </template>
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
