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
import { counts, bridgeStep, layout, hasBridge, spanCount } from './railway/geometry'
import type { Camera } from './railway/draw'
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
const turning = computed(() => !props.work.route && !props.work.flat && !props.work.images)
const liked = computed(() => value(k, 'favorite'))
const done = computed(() => value(k, 'done'))
const saved = computed(() => Math.min(value(k, 'step'), props.work.steps.length - 1))
const paper = props.pack.id === 'origami'
const focus = ref<number>()
const comparing = ref(false)
const route = props.work.route
const bridge = route && hasBridge(route)
const tracks = route ? layout(route)[0] : []
const cameras: [Camera, string][] = [
  ['top', '俯视'],
  ['iso', '立体'],
]
if (bridge) cameras.push(['side', '看桥下'], ['lower', '看下层'])
const camera = ref<Camera>()
const currentCamera = computed(
  () => camera.value ?? (route && bridgeStep(route, props.step) ? 'iso' : 'top'),
)
const pieceUnit = route ? '块' : '片'
let beforeCompare: Camera | undefined
const railInstruction = computed(() => {
  const i = focus.value
  if (!route || i === undefined) return props.work.steps[props.step][1]
  if (route.type === 'crossing') {
    if (props.step === 0) return i === 0 ? '圆孔朝下，圆头朝上。' : '把第二块长直的圆孔接在圆头上。'
    if (props.step === 2)
      return i === 0
        ? '低端的孔接大弯的圆头，请大人支稳高端。'
        : '高端的孔接坡顶圆头，另一端落到右边地面。'
    if (i === 5)
      return props.step === 3 ? '最后的圆头对准第一块长直的圆孔，轻轻放下。' : '接完第六块，圆头朝右。'
    return '沿' + (props.step === 1 ? '左' : '右') + '边接第 ' + (i + 1) + ' 块大弯。'
  }
  const group = route.groups[props.step]
  const kind = group[i]
  const index = route.groups.slice(0, props.step).flat().length + i
  const track = tracks[index]
  if (spanCount(route)) {
    if (index === 0) return (kind === 'short' ? '短直' : '长直') + '的圆孔朝下，圆头朝上，留好桥下通道。'
    if (kind === 'up') return '低端接弯轨，高端放在第一座桥墩上。'
    if (kind === 'down') return '高端接桥面最后一块长直，低端落地。'
    if (kind === 'long' && track.start[2] > 0) return '长直跨过下层轨道，让两端落在桥墩上。'
  }
  if (kind === 'up')
    return index === 0
      ? '低端圆孔留给最后一块，请大人支稳高端。'
      : '低端圆孔接上一块的圆头，请大人支稳高端。'
  if (kind === 'down') return '高端圆孔接前一块的圆头，低端落到地面。'
  if (kind === 'long' || kind === 'short') {
    if (track.start[2] > 0) return '把长直接在坡顶，请大人用等高支撑托住两端。'
    if (index === 0) return '长直的圆孔朝左，圆头朝右。'
    return kind === 'long' ? '顺着车头接一块长直。' : '顺着车头接一块短直。'
  }
  const turn =
    (kind.startsWith('large') ? '大弯' : '小弯') + (kind.endsWith('Left') ? '向左转' : '向右转')
  if (track.start[2] > 0) return turn + '，请大人把接头支在同一高度。'
  return index === tracks.length - 1 ? turn + '，圆头接回第一块的圆孔。' : '顺着车头，' + turn + '。'
})
function restorePiece() {
  if (!route || !guiding.value || end.value) return
  const saved = record(k, 'step')
  const i = saved?.piece
  if (saved?.value === props.step && i !== undefined && Number.isInteger(i) && i >= 0 && i < count.value)
    focus.value = i
}
watch(focus, (i) => {
  if (route && guiding.value && !end.value) change(k, 'step', props.step, i ?? null)
})

function compare() {
  comparing.value = !comparing.value
  if (route) {
    if (comparing.value) {
      beforeCompare = camera.value
      if (currentCamera.value === 'lower') camera.value = 'iso'
    } else camera.value = beforeCompare
  } else zoom.value = false
}
const count = computed(() => (props.work.added[props.step] ? sum(props.work.added[props.step]) : 0))
const canFocus = computed(() => !props.work.images && !end.value && (!route || count.value > 1))
const view = computed(() => ({
  camera: route ? currentCamera.value : undefined,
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
    camera.value = undefined
    restorePiece()
    angle.value = 0
    zoom.value = false
    touch = undefined
    cancelAnimationFrame(frame)
    demo.value = props.work.motion?.pose || 0
  },
)
onMounted(() => {
  window.addEventListener('keydown', keys)
  if (route) restorePiece()
  else stopWarm = warmWork(props.work)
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
            route ? '参考尺寸 · 待实搭验证' : paper ? '折纸' : work.flat ? '平面拼搭' : '立体拼搭'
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
        <h3>{{ route ? '推车试一试' : '再试一招' }}</h3>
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
  <section class="guide" :class="{ railGuide: route }" v-else>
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
        <div class="cameras" v-if="route">
          <button
            v-for="[id, label] of cameras"
            :key="id"
            :aria-pressed="currentCamera === id"
            @click="camera = id"
          >
            {{ label }}
          </button>
        </div>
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
        <Materials
          :pack="pack"
          :counts="route && focus !== undefined ? counts([route.groups[step][focus]]) : work.added[step]"
          :down="route?.groups[step][focus ?? 0] === 'down'"
        />
        <p>{{ railInstruction }}</p>
        <div class="railKey" v-if="route">
          <template v-if="currentCamera === 'lower' && bridgeStep(route, step)"
            >上层已隐藏，点「立体」继续搭</template
          >
          <template v-else-if="currentCamera === 'side'">参考净高 · 请按实物复核</template>
          <template v-else-if="currentCamera === 'iso' && route.type !== 'crossing' && !work.flat"
            >蓝边是新增，绿色支撑另备</template
          >
          <template v-else>蓝边是新增，虚线是空位</template>
        </div>
        <div class="legend" v-else-if="focus !== undefined"><span>只看这一片</span></div>
        <div class="legend" v-else-if="pack.renderer === 'magnets'">
          <span>本步新增</span><span>已经搭好</span>
        </div>
      </div>
      <div v-else class="instruction" aria-live="polite" aria-atomic="true">
        <PartyPopper :size="56" color="#f8ac17" />
        <h1>{{ route ? '推车试一试' : paper ? '折好啦！' : '搭好啦！' }}</h1>
        <p>{{ work.play }}</p>
      </div>
    </div>
    <div v-if="comparing" class="pager">
      <button class="primary" @click="compare"><ArrowLeft />回到第 {{ step + 1 }} 步</button>
    </div>
    <div v-else-if="focus !== undefined" class="pager split">
      <button class="outline" @click="backward" :aria-label="'上一' + pieceUnit">
        <ChevronLeft />{{ focus ? '上一' + pieceUnit : '总图' }}
      </button>
      <button class="focusToggle" @click="focus = undefined" aria-label="返回总图">
        <X />{{ focus + 1 }} / {{ count }}
      </button>
      <button class="primary" @click="forward" :aria-label="'下一' + pieceUnit">
        {{ focus + 1 === count ? '总图' : '下一' + pieceUnit }}<ChevronRight />
      </button>
    </div>
    <div v-else class="pager" :class="{ split: canFocus }">
      <button class="outline" :disabled="!step" @click="backward">
        <ArrowLeft />{{ route ? '上一段' : '上一步' }}
      </button>
      <button class="focusToggle" v-if="canFocus" @click="focus = 0" data-test="focus">
        <ScanSearch />{{ route ? '逐块看' : count > 1 ? '逐片看' : '看位置' }}
      </button>
      <button class="primary" @click="forward" data-test="next">
        {{ end ? '完成' : step + 1 === work.steps.length ? '看成品' : route ? '下一段' : '下一步'
        }}<Check v-if="end" /><ArrowRight v-else />
      </button>
    </div>
  </section>
</template>

<style scoped>
.cameras {
  display: flex;
  justify-content: center;
  gap: 4px;
  padding: 5px 0 0;
}
.cameras button {
  padding: 4px clamp(6px, 1.3vw, 24px);
  font-size: clamp(14px, 1.45vw, 21px);
  color: #456384;
}
.cameras button[aria-pressed='true'] {
  background: #1f60d3;
  color: white;
}
.railKey {
  color: #365d91;
  font-size: clamp(13px, 1.4vw, 18px);
}
@media (orientation: portrait) {
  .railGuide .guideHead .controls {
    position: static;
  }
  .railGuide .canvas .stage:not(.zoom) > .artwork {
    padding: 2%;
  }
  .railGuide .guideHead {
    gap: 6px;
  }
  .railGuide .progress {
    gap: 2px;
    margin: 0;
  }
}
@media (max-width: 540px), (max-height: 540px) {
  .cameras {
    gap: 0;
  }
  .cameras button {
    padding: 3px 7px;
  }
  .railGuide .instruction .materials {
    font-size: 14px;
  }
}
</style>
