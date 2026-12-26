<script setup lang="ts">
import { computed } from 'vue'
import { Heart, Check } from 'lucide-vue-next'
import { key } from './library'
import { value } from './progress'
import type { Catalog } from './types'
import { version } from '../package.json'
const props = defineProps<{ pack: Catalog; packs: Catalog[]; favCount: number }>()
const emit = defineEmits<{ list: [type: string] }>()
const doneCount = computed(() =>
  props.packs.reduce((n, p) => n + p.items.filter((b) => value(key(p, b), 'done')).length, 0),
)
</script>
<template>
  <section>
    <h3>本机图鉴</h3>
    <div v-for="p in packs" :key="p.id">
      <p>
        {{ p.name }} · {{ p.items.length }} 个作品，共 {{ p.items.reduce((n, b) => n + b.length, 0) }} 步
      </p>
    </div>
    <div class="actions">
      <button class="outline" @click="emit('list', 'saved')"><Heart />收藏 {{ favCount }}</button>
      <button class="outline" @click="emit('list', 'done')"><Check />完成 {{ doneCount }}</button>
    </div>
    <h3>跟搭</h3>
    <p>跟搭时屏幕保持常亮。离开跟搭后，恢复设备的休眠设置。</p>
    <p class="tip">收藏、完成记录和上次步骤只存放在这台设备上。卸载应用或清除数据会移除这些记录。</p>
    <small>玩具实验室 {{ version }} · 离线版</small>
  </section>
</template>
