<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount, onMounted } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  X,
  Check,
  Rotate3D,
  ZoomIn,
  ZoomOut,
  Heart,
  Printer,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Lightbulb,
  PartyPopper,
} from 'lucide-vue-next'
import type { Catalog, Card, Work } from './types'
import { serial, sum, levels } from './types'
import { defs } from './renderers/magnets'
import { value, change, record } from './progress'
import { key } from './library'
import Artwork from './Artwork.vue'
import StepPreview from './StepPreview.vue'
import Materials from './Materials.vue'
const props = defineProps<{
  work: Work
  pack: Catalog
  card: Card
  step: number
  position: number
  total: number
}>()
const emit = defineEmits<{ back: []; close: []; step: [n: number]; print: []; adjacent: [n: number] }>()
const k = key(props.pack, props.card)
const angle = ref(0),
  zoom = ref(false),
  demo = ref(props.work.motion?.pose || 0)
const end = computed(() => props.step === props.work.steps.length)
const guiding = computed(() => props.step >= 0)
const turning = computed(() => !props.work.flat && !props.work.images)
const liked = computed(() => value(k, 'favorite'))
const done = computed(() => value(k, 'done'))
const saved = computed(() => Math.min(value(k, 'step'), props.work.steps.length - 1))
const view = computed(() => ({
  angle: angle.value,
  step: guiding.value && !end.value ? props.step : undefined,
  shadow: !guiding.value || end.value,
}))
const tiles = props.work.images ? '' : defs()
const stage = ref<HTMLElement>()
let frame = 0
function slide(e: Event) {
  const next = (e.target as HTMLInputElement).valueAsNumber / 100
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => (demo.value = next))
}
watch(
  zoom,
  (active, _, cleanup) => {
    const el = stage.value
    if (!el) return
    if (!active) return el.scrollTo(0, 0)
    // The old pixel offsets point to a different part of the drawing after rotation.
    const observer = new ResizeObserver(() =>
      el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2),
    )
    observer.observe(el)
    cleanup(() => observer.disconnect())
  },
  { flush: 'post' },
)
function turn() {
  angle.value = (angle.value + 90) % 360
}
function forward() {
  if (end.value) {
    change(k, 'done', 1)
    emit('close')
  } else emit('step', props.step + 1)
}
function backward() {
  if (props.step > 0) emit('step', props.step - 1)
}
function keys(e: KeyboardEvent) {
  if (!guiding.value || e.target instanceof HTMLInputElement || document.querySelector('dialog[open]'))
    return
  if (e.key === 'ArrowRight') forward()
  if (e.key === 'ArrowLeft') backward()
}
let touch: { x: number; y: number } | undefined
function begin(e: TouchEvent) {
  touch = undefined
  if (zoom.value || e.touches.length !== 1 || (e.target as Element).closest('input,button,label')) return
  touch = { x: e.touches[0].clientX, y: e.touches[0].clientY }
}
function swipe(e: TouchEvent) {
  if (!touch || zoom.value) return
  const x = e.changedTouches[0].clientX - touch.x,
    y = e.changedTouches[0].clientY - touch.y
  touch = undefined
  if (Math.abs(x) > 62 && Math.abs(x) > 1.7 * Math.abs(y)) {
    if (x < 0 && !end.value) forward()
    if (x > 0) backward()
  }
}
watch(
  () => props.step,
  () => {
    angle.value = 0
    zoom.value = false
    touch = undefined
    demo.value = props.work.motion?.pose || 0
  },
)
onMounted(() => window.addEventListener('keydown', keys))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', keys)
  cancelAnimationFrame(frame)
})
</script>
<template>
  <div v-if="tiles" v-html="tiles"></div>
  <template v-if="!guiding">
    <div class="crumb">
      <button @click="emit('back')"><ArrowLeft />返回图鉴</button>
      <div v-if="total > 1">
        <button class="outline" aria-label="上一个作品" @click="emit('adjacent', -1)">
          <ChevronLeft /></button
        >{{ position }} / {{ total
        }}<button class="outline" aria-label="下一个作品" @click="emit('adjacent', 1)">
          <ChevronRight />
        </button>
      </div>
    </div>
    <section class="detail">
      <div class="cover" :style="{ '--paper': work.bg }">
        <div class="stage" :class="{ zoom }" ref="stage">
          <Artwork :work="work" :view="view" :demo="demo" />
        </div>
        <div class="controls">
          <button v-if="turning" @click="turn" data-test="turn">
            <Rotate3D />{{ angle ? angle + '°' : '转个面' }}</button
          ><button @click="zoom = !zoom" :aria-label="zoom ? '缩小' : '放大'">
            <ZoomOut v-if="zoom" /><ZoomIn v-else />
          </button>
        </div>
        <label v-if="work.motion" class="motion"
          ><b>{{ work.motion.from }}</b
          ><input
            aria-label="拖动试一试"
            type="range"
            min="0"
            max="100"
            :value="Math.round(demo * 100)"
            @input="slide"
          /><b>{{ work.motion.to }}</b></label
        >
      </div>
      <div class="copy">
        <div class="eyebrow">
          {{ serial(work.number) }}　/　{{ pack.series[work.cat] }}　·　{{
            work.flat ? '平面' : '立体'
          }}拼搭
        </div>
        <div class="heading">
          <h1>{{ work.name }}</h1>
          <button
            class="heart"
            :aria-label="liked ? '取消收藏' : '收藏'"
            :aria-pressed="!!liked"
            @click="change(k, 'favorite', liked ? 0 : 1)"
          >
            <Heart :fill="liked ? 'currentColor' : 'none'" />
          </button>
        </div>
        <div class="stats">
          <span :class="'rank rank' + work.level">{{ levels[work.level] }}</span><span
            >{{ sum(work.needs) }} {{ pack.unit }}</span
          ><span>{{ work.steps.length }} 步</span>
        </div>
        <Materials :pack="pack" :counts="work.needs" />
        <p><Lightbulb color="#df9417" />{{ work.note }}</p>
        <div class="actions">
          <button data-test="start" class="primary" @click="emit('step', done ? 0 : saved)">
            {{ !done && record(k, 'step') ? '继续搭' : '一步步搭' }} <ArrowRight />
          </button>
          <button class="outline" aria-label="打印本篇" @click="emit('print')">
            <Printer />打印本篇
          </button>
        </div>
      </div>
    </section>
    <div class="play">
      <Sparkles color="#ef9616" />
      <div>
        <h3>搭好了，玩一玩！</h3>
        {{ work.play }}
      </div>
      <button class="outline" @click="change(k, 'done', done ? 0 : 1)">
        <Check />{{ done ? '已完成' : '标记完成' }}
      </button>
    </div>
    <h2 class="stepsTitle">拼搭步骤</h2>
    <div class="stepList">
      <StepPreview
        v-for="(_, i) in work.steps"
        :key="i"
        :work="work"
        :pack="pack"
        :index="i"
        @click="emit('step', i)"
      />
    </div>
  </template>
  <section class="guide" v-else>
    <div class="guideHead">
      <button class="outline" @click="emit('close')" aria-label="退出跟搭"><X /></button
      ><strong>{{ work.name }}</strong>
      <div class="progress">
        <i v-for="(_, i) in work.steps" :key="i" :class="{ passed: step >= i }"></i>
      </div>
      <b>{{ end ? '完成' : step + 1 + ' / ' + work.steps.length }}</b>
      <div class="controls">
        <button v-if="turning" @click="turn" data-test="turn" aria-label="转个面">
          <Rotate3D /><span>{{ angle ? angle + '°' : '转个面' }}</span>
        </button>
        <button @click="zoom = !zoom" :aria-label="zoom ? '缩小' : '放大'">
          <ZoomOut v-if="zoom" /><ZoomIn v-else />
        </button>
      </div>
    </div>
    <div
      class="lesson"
      @touchstart.passive="begin"
      @touchend.passive="swipe"
      @touchcancel="touch = undefined"
    >
      <div class="canvas">
        <div class="stage" ref="stage" :class="{ zoom }">
          <Artwork :work="work" :view="view" :demo="demo" />
        </div>
      </div>
      <div v-if="!end" class="instruction">
        <div class="number">{{ step + 1 }}</div>
        <h1>{{ work.steps[step][0] }}</h1>
        <Materials :pack="pack" :counts="work.added[step]" />
        <p>{{ work.steps[step][1] }}</p>
        <div class="legend" v-if="pack.renderer === 'magnets'">
          <span>本步新增</span><span>已经搭好</span>
        </div>
      </div>
      <div v-else class="instruction">
        <PartyPopper :size="56" color="#f8ac17" />
        <h1>搭好啦！</h1>
        <p>{{ work.play }}</p>
      </div>
    </div>
    <div class="pager">
      <button class="outline" :disabled="!step" @click="backward"><ArrowLeft />上一步</button
      ><button class="primary" @click="forward" data-test="next">
        {{ end ? '完成' : step + 1 === work.steps.length ? '看成品' : '下一步'
        }}<Check v-if="end" /><ArrowRight v-else />
      </button>
    </div>
  </section>
</template>
