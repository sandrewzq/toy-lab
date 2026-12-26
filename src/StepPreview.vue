<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import type { Work, Pack } from './types'
import Artwork from './Artwork.vue'
import Materials from './Materials.vue'
import { ZoomIn } from 'lucide-vue-next'
import { previewPath, previewView } from './preview'
const props = defineProps<{ work: Work; pack: Pack; index: number }>()
const failed = ref(false)
const bitmap = computed(() =>
  import.meta.env.PROD && !failed.value ? previewPath(props.pack.id, props.work, props.index) : '',
)
const element = ref<HTMLElement>()
const visible = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (bitmap.value) return
  observer = new IntersectionObserver(
    ([entry]) => {
      visible.value = entry.isIntersecting
    },
    { rootMargin: '80px' },
  )
  observer.observe(element.value!)
})
onBeforeUnmount(() => observer?.disconnect())
</script>
<template>
  <button class="preview" :aria-label="'放大第 ' + (index + 1) + ' 步'">
    <span class="caption"
      ><b>{{ index + 1 }}</b
      >{{ work.steps[index][0] }}<ZoomIn
    /></span>
    <div class="diagram" ref="element">
      <img
        v-if="bitmap"
        :src="bitmap"
        loading="lazy"
        decoding="async"
        alt=""
        @error="failed = true"
      />
      <Artwork
        v-else-if="visible || failed"
        :work="work"
        :view="previewView(work, index)"
      />
    </div>
    <Materials :pack="pack" :counts="work.added[index]" />
    <span class="hint">{{ work.steps[index][1] }}</span>
  </button>
</template>
<style scoped>
.preview {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: start;
  gap: 13px;
  padding: 17px;
  font-size: 17px;
}
.caption {
  display: flex;
  align-items: center;
  gap: 9px;
  font-weight: 750;
}
.caption svg {
  margin-left: auto;
  color: #4a6a99;
}
.diagram {
  height: clamp(145px, 14vw, 224px);
  padding: 5px;
}
.diagram img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.preview .materials {
  font-size: 15px;
  gap: 10px;
}
.preview :deep(.materials i) {
  width: 23px;
  height: 23px;
}
.hint {
  font-size: 15px;
  font-weight: 500;
  line-height: 1.65;
  color: #415d80;
}
@media screen and (max-width: 620px) {
  .preview {
    padding: 11px;
    gap: 10px;
    font-size: 15px;
  }
  .caption {
    gap: 5px;
  }
  .caption b {
    width: 30px;
    height: 30px;
  }
  .caption svg {
    display: none;
  }
  .diagram {
    height: 110px;
  }
  .hint {
    font-size: 14px;
  }
}
</style>
