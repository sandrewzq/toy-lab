<script setup lang="ts">
import type { Catalog } from './types'
defineProps<{ packs: Catalog[] }>()
const emit = defineEmits<{ select: [id: string] }>()
</script>
<template>
  <div class="packList">
    <button class="outline" v-for="p of packs" :key="p.id" @click="emit('select', p.id)">
      {{ p.name }} · {{ p.items.length }} 个作品
    </button>
  </div>
</template>
