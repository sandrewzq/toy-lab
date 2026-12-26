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
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Lightbulb,
  PartyPopper,
  ScanSearch,
  Eye,
} from 'lucide-vue-next'
import type { Catalog, Card, Work } from './types'
import { serial, sum, levels } from './types'
import { value, change, record } from './progress'
import { key } from './library'
import Artwork from './Artwork.vue'
import StepPreview from './StepPreview.vue'
import Materials from './Materials.vue'
import { picture, warmViews } from './renderers/magnets'
const props = defineProps<{
  work: Work
  pack: Catalog
  card: Card
  step: number
  position: number
  total: number
}>()
const emit = defineEmits<{ back: []; close: []; step: [n: number]; adjacent: [n: number] }>()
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
const paper = props.pack.id === 'origami'
const focus = ref<number>()
const comparing = ref(false)
function compare() {
  comparing.value = !comparing.value
  zoom.value = false
}
const count = computed(() => (props.work.added[props.step] ? sum(props.work.added[props.step]) : 0))
const view = computed(() => ({
  focus: comparing.value ? undefined : focus.value,
  measure: props.work.id === 'bridge' && props.step === 0,
  angle: angle.value,
  step: guiding.value && !end.value && !comparing.value ? props.step : undefined,
  shadow: !guiding.value || end.value,
}))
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
  if (comparing.value) {
    compare()
    return
  }
  if (focus.value !== undefined) {
    focus.value = focus.value + 1 < count.value ? focus.value + 1 : undefined
    return
  }
  if (end.value) {
    change(k, 'done', 1)
    emit('close')
  } else emit('step', props.step + 1)
}
function backward() {
  if (comparing.value) {
    compare()
    return
  }
  if (focus.value !== undefined) {
    focus.value = focus.value ? focus.value - 1 : undefined
    return
  }
  if (props.step > 0) emit('step', props.step - 1)
}
function keys(e: KeyboardEvent) {
  if (!guiding.value || e.target instanceof HTMLInputElement || document.querySelector('dialog[open]'))
    return
  if (e.key === 'ArrowRight') forward()
  if (e.key === 'ArrowLeft') backward()
}
let touch: { x: number; y: number } | undefined
// Build upcoming step views during idle time so flipping steps only swaps cached SVG.
function warmWork(work: Work) {
  const queue = warmViews(work)
  let next = 0,
    stopped = false,
    idle: number | undefined,
    timer: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(run, { timeout: 800 })
    else timer = setTimeout(() => run(), 16)
  }
  const run = (deadline?: IdleDeadline) => {
    idle = undefined
    timer = undefined
    if (stopped) return
    const until = performance.now() + (deadline ? Math.max(0, deadline.timeRemaining() - 1) : 6)
    while (next < queue.length && performance.now() < until) picture(work, queue[next++])
    if (next < queue.length) schedule()
  }
  schedule()
  return () => {
    stopped = true
    if (idle !== undefined && typeof cancelIdleCallback === 'function') cancelIdleCallback(idle)
    if (timer !== undefined) clearTimeout(timer)
  }
}
let stopWarm: (() => void) | undefined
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
    comparing.value = false
    focus.value = undefined
    angle.value = 0
    zoom.value = false
    touch = undefined
    cancelAnimationFrame(frame)
    demo.value = props.work.motion?.pose || 0
  },
)
onMounted(() => {
  window.addEventListener('keydown', keys)
  stopWarm = warmWork(props.work)
})
onBeforeUnmount(() => {
  stopWarm?.()
  window.removeEventListener('keydown', keys)
  cancelAnimationFrame(frame)
})
</script>
<template>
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
            paper ? '折纸' : work.flat ? '平面拼搭' : '立体拼搭'
          }}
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
        <div class="tray"><strong>准备材料</strong><Materials :pack="pack" :counts="work.needs" /></div>
        <p><Lightbulb color="#df9417" />{{ work.note }}</p>
        <div class="actions">
          <button data-test="start" class="primary" @click="emit('step', done ? 0 : saved)">
            {{ !done && record(k, 'step') ? '继续玩' : paper ? '一步步折' : '一步步搭' }} <ArrowRight />
          </button>
        </div>
      </div>
    </section>
    <div class="play">
      <Sparkles color="#ef9616" />
      <div>
        <h3>再试一招</h3>
        {{ work.play }}
      </div>
      <button class="outline" @click="change(k, 'done', done ? 0 : 1)">
        <Check />{{ done ? '已完成' : '标记完成' }}
      </button>
    </div>
    <h2 class="stepsTitle">{{ paper ? '折纸步骤' : '拼搭步骤' }}</h2>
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
      ><strong v-if="end">{{ work.name }}</strong>
      <button
        v-else
        class="compare"
        :aria-pressed="comparing"
        :aria-label="comparing ? '回到本步' : '对照成品'"
        @click="compare"
      >
        <Eye />{{ comparing ? '回到本步' : '对照成品' }}
      </button>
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
      <div v-if="comparing" class="instruction">
        <h1>{{ work.name }}</h1>
        <p>对照成品，找找刚做好的地方。</p>
      </div>
      <div v-else-if="!end" class="instruction" aria-live="polite" aria-atomic="true">
        <div class="number">{{ step + 1 }}</div>
        <h1>{{ work.steps[step][0] }}</h1>
        <Materials :pack="pack" :counts="work.added[step]" />
        <p>{{ work.steps[step][1] }}</p>
        <div class="legend" v-if="focus !== undefined"><span>只看这一片</span></div>
        <div class="legend" v-else-if="pack.renderer === 'magnets'">
          <span>本步新增</span><span>已经搭好</span>
        </div>
      </div>
      <div v-else class="instruction" aria-live="polite" aria-atomic="true">
        <PartyPopper :size="56" color="#f8ac17" />
        <h1>{{ paper ? '折好啦！' : '搭好啦！' }}</h1>
        <p>{{ work.play }}</p>
      </div>
    </div>
    <div v-if="comparing" class="pager">
      <button class="primary" @click="compare"><ArrowLeft />回到第 {{ step + 1 }} 步</button>
    </div>
    <div v-else-if="focus !== undefined" class="pager split">
      <button class="outline" @click="backward" aria-label="上一片">
        <ChevronLeft />{{ focus ? '上一片' : '总图' }}
      </button>
      <button class="focusToggle" @click="focus = undefined" aria-label="返回总图">
        <X />{{ focus + 1 }} / {{ count }}
      </button>
      <button class="primary" @click="forward" aria-label="下一片">
        {{ focus + 1 === count ? '总图' : '下一片' }}<ChevronRight />
      </button>
    </div>
    <div v-else class="pager" :class="{ split: !work.images && !end }">
      <button class="outline" :disabled="!step" @click="backward"><ArrowLeft />上一步</button>
      <button class="focusToggle" v-if="!work.images && !end" @click="focus = 0" data-test="focus">
        <ScanSearch />{{ count > 1 ? '逐片看' : '看位置' }}
      </button>
      <button class="primary" @click="forward" data-test="next">
        {{ end ? '完成' : step + 1 === work.steps.length ? '看成品' : '下一步'
        }}<Check v-if="end" /><ArrowRight v-else />
      </button>
    </div>
  </section>
</template>
