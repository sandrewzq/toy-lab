<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import type { Catalog, Card } from './types'
import { levels, serial, sum } from './types'
import { record, value, change } from './progress'
import { activeSeries, key, thumb } from './library'
import { galleryTapGuard } from './galleryTap'
import {
  ArrowRight,
  ChevronRight,
  Heart,
  Bookmark,
  PawPrint,
  Car,
  Castle,
  Rocket,
  Coffee,
  Settings2,
  Leaf,
  Sailboat,
  SlidersHorizontal,
  Search,
  LayoutGrid,
  Box,
  Shapes,
  Check,
  ArrowUp,
  RotateCcw,
  Play,
} from 'lucide-vue-next'
const categoryIcons: Record<string, typeof Shapes> = {
  基础启蒙: Shapes,
  动物世界: PawPrint,
  恐龙时代: Leaf,
  交通工具: Car,
  建筑天地: Castle,
  太空探索: Rocket,
  生活物品: Coffee,
  创意机关: Settings2,
  水上乐园: Sailboat,
}
const props = defineProps<{ pack: Catalog; filter: Filters; active: boolean }>()
const emit = defineEmits<{
  open: [item: Card, go?: boolean]
  refine: []
  calibrate: []
  results: [items: Card[]]
}>()
const k = (b: Card) => key(props.pack, b)
const liked = (b: Card) => !!value(k(b), 'favorite')
const series = ref<HTMLElement>()
const seriesOptions = computed(() => [{ name: '全部系列', cat: -1 }, ...activeSeries(props.pack)])
const grid = ref<HTMLElement>()
let resize: ResizeObserver | undefined
let remembered: HTMLElement | undefined
let scrollTimer = 0
let gridWidth = 0

const taps = galleryTapGuard()
const showUp = ref(false)
const resume = computed(
  () =>
    props.pack.items
      .filter((b) => record(k(b), 'step') && !value(k(b), 'done'))
      .sort((a, b) => record(k(b), 'step').at - record(k(a), 'step').at)[0],
)
const feature = computed(
  () => resume.value ?? props.pack.items.find((b) => b.id === props.pack.featured) ?? props.pack.items[0],
)
function photo(b: Card) {
  return thumb(props.pack, b)
}
const available = computed(() =>
  props.pack.items.filter((b) => matches(b, props.pack, props.filter, liked(b), !!value(k(b), 'done'))),
)
const split = computed(
  () => props.pack.renderer === 'railway' && props.filter.limits.length === splitMaterials.length,
)
const labels = computed(() => (split.value ? splitMaterials : props.pack.materials))
const limits = computed(() =>
  [
    props.filter.level ? levels[props.filter.level] : '',
    ...props.filter.limits.map((v, i) => (v !== '' ? labels.value[i] + ' ≤ ' + v : '')),
  ].filter(Boolean),
)
function shortages(item: Card) {
  const needs = inventoryNeeds(item.needs, split.value)
  return props.filter.limits.flatMap((n, i) =>
    n !== '' && n < needs[i] ? [labels.value[i] + ' ' + (needs[i] - n) + ' 块'] : [],
  )
}
function reset() {
  Object.assign(props.filter, emptyFilters())
}
function rememberRow() {
  // Look up just one visible card once scrolling settles, outside the scroll frame.
  remembered = undefined
  if (!scrollY || !grid.value || document.querySelector('dialog[open]')) return
  const rect = grid.value.getBoundingClientRect()
  const x = rect.left + rect.width * 0.16
  for (const y of [innerHeight / 2, innerHeight / 2 + 32]) {
    remembered = document.elementFromPoint(x, y)?.closest<HTMLElement>('.card') ?? undefined
    if (remembered) break
  }
}
function scroll(e?: Event) {
  if (e) taps.scroll(e)
  showUp.value = window.scrollY > 820
  clearTimeout(scrollTimer)
  scrollTimer = window.setTimeout(rememberRow, 100)
}
function reflow() {
  if (!props.active || !grid.value || !series.value || gridWidth === grid.value.clientWidth) return
  gridWidth = grid.value.clientWidth
  const chosen = series.value.querySelector<HTMLElement>('[aria-pressed=true]')
  if (chosen && props.filter.cat >= 0) reveal(chosen, 'auto')
  if (remembered?.isConnected) remembered.scrollIntoView({ block: 'center' })
}
function calmMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
function top() {
  window.scrollTo({ top: 0, behavior: calmMotion() ? 'auto' : 'smooth' })
}
function pickSeries(i: number, e: MouseEvent) {
  props.filter.cat = i
  reveal(e.currentTarget as HTMLElement, calmMotion() ? 'auto' : 'smooth')
}
function reveal(btn: HTMLElement, behavior: ScrollBehavior) {
  const rail = series.value!
  if (
    btn.offsetLeft < rail.scrollLeft ||
    btn.offsetLeft + btn.offsetWidth > rail.scrollLeft + rail.offsetWidth
  )
    rail.scrollTo({ left: btn.offsetLeft - 12, behavior })
}
function open(b: Card, go = false, fromHero = false) {
  props.filter.y = scrollY
  props.filter.x = series.value?.scrollLeft || 0
  props.filter.origin = fromHero ? undefined : { id: b.id, width: gridWidth }
  emit('results', available.value)
  emit('open', b, go)
}

defineExpose({ available, rememberPosition })
function restore() {
  if (!props.active || !series.value || !grid.value) return
  series.value.scrollLeft = props.filter.x
  window.scrollTo(0, props.filter.y)
  const origin = props.filter.origin
  if (origin && origin.width !== grid.value.clientWidth)
    remembered = grid.value.querySelector<HTMLElement>(`[data-id="${origin.id}"]`) ?? undefined
  reflow()
  resize = new ResizeObserver(reflow)
  resize.observe(grid.value)
  scroll()
  window.addEventListener('scroll', scroll, { passive: true })
}
function suspend() {
  taps.reset()
  window.removeEventListener('scroll', scroll)
  clearTimeout(scrollTimer)
  resize?.disconnect()
  remembered = undefined
  gridWidth = 0
}
// Keep lazy image elements alive across navigation. Only the visible gallery tracks scroll and resize.
onMounted(restore)
watch(
  () => props.active,
  (active) => (active ? restore() : suspend()),
  { flush: 'post' },
)
function rememberPosition() {
  if (props.active) {
    props.filter.y = scrollY
    props.filter.x = series.value?.scrollLeft || 0
    props.filter.origin = undefined
  }
}
onBeforeUnmount(suspend)
</script>
<script lang="ts">
import { splitMaterials, inventoryNeeds } from './railway/geometry'
export interface Filters {
  q: string
  level: number
  limits: (number | '')[]
  cat: number
  type: number
  list: string
  x: number
  y: number
  origin?: { id: string; width: number }
}
export function emptyFilters(): Filters {
  return { q: '', level: 0, limits: [], cat: -1, type: 0, list: '', x: 0, y: 0, origin: undefined }
}
export function matches(b: Card, p: Catalog, f: Filters, favorite: boolean, done: boolean) {
  const needs = inventoryNeeds(
    b.needs,
    p.renderer === 'railway' && f.limits.length === splitMaterials.length,
  )
  const text = [b.name, b.keywords, b.id, p.series[b.cat], b.flat ? '平面' : '立体', levels[b.level]]
    .join(' ')
    .toLowerCase()
  return (
    (!f.list || (f.list === 'saved' ? favorite : done)) &&
    (f.cat < 0 || f.cat === b.cat) &&
    (!f.type || b.flat === (f.type === 1)) &&
    (!f.level || f.level === b.level) &&
    f.limits.every((v, i) => v === '' || v == null || (needs[i] ?? 0) <= v) &&
    f.q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((v) => (/^\d+$/.test(v) ? Number(v) === b.number : text.includes(v)))
  )
}
</script>
<template>
  <div v-if="active && pack.renderer === 'railway'" class="railMeasure">
    <span>按套装尺寸试算</span>
    <button class="outline" @click="emit('calibrate')">量木轨 · 查路线</button>
  </div>
  <section
    v-if="!filter.list && (pack.renderer !== 'railway' || available.includes(feature))"
    v-show="active"
    v-bind="taps.listeners"
    class="hero"
    :style="{ '--paper': feature.bg }"
  >
    <div class="heroCopy">
      <span class="badge"
        ><component :is="resume ? Play : Bookmark" :size="17" fill="currentColor" />{{
          resume
            ? '继续玩 · 第 ' + Math.min(value(k(feature), 'step') + 1, feature.length) + ' 步'
            : '今天试一试'
        }}</span
      >
      <h1>{{ feature.name }}</h1>
      <p v-if="feature.desc">{{ feature.desc }}</p>
      <div class="stats">
        <span :class="'rank rank' + feature.level">{{ levels[feature.level] }}</span><span
          >{{ sum(feature.needs) }} {{ pack.unit }}</span
        ><span>{{ feature.length }} 步</span>
      </div>
      <button class="primary" data-test="hero" @click="open(feature, !!resume, true)">
        {{ resume ? '继续玩' : '打开教程' }} <ArrowRight />
      </button>
    </div>
    <div class="landscape" @click="open(feature, !!resume, true)">
      <img class="heroToy" :alt="feature.name" fetchpriority="high" :src="photo(feature)" />
    </div>
  </section>
  <section v-show="active" v-bind="taps.listeners" class="gallery">
    <div class="tools">
      <h2>
        <LayoutGrid :size="28" color="#3267ed" />{{
          filter.list === 'saved' ? '我的收藏' : filter.list === 'done' ? '已完成' : pack.name + '图鉴'
        }}<small>{{ available.length }}</small>
      </h2>
      <div class="switch" v-if="pack.renderer === 'magnets'">
        <button
          v-for="(name, i) of ['全部', '平面', '立体']"
          :key="name"
          :aria-pressed="filter.type === i"
          @click="filter.type = i"
        >
          <Shapes v-if="i === 1" :size="19" /><Box v-if="i === 2" :size="19" />{{ name }}
        </button>
      </div>
      <div class="searchRow">
        <label class="search"
          ><Search :size="20" /><input
            v-model="filter.q"
            type="search"
            maxlength="50"
            placeholder="搜索作品或编号"
            aria-label="搜索作品或编号"
        /></label>
        <button class="outline" @click="emit('refine')" :aria-pressed="limits.length > 0">
          <SlidersHorizontal :size="18" />材料与难度
        </button>
      </div>
    </div>
    <div class="categories" ref="series" @scroll.passive="taps.scroll">
      <button
        v-for="{ name, cat } in seriesOptions"
        :key="cat"
        :aria-pressed="filter.cat === cat"
        @click="pickSeries(cat, $event)"
      >
        <component :is="categoryIcons[name] ?? LayoutGrid" aria-hidden="true" />{{ name }}
      </button>
    </div>
    <div v-if="limits.length || filter.list" class="applied">
      {{ limits.join(' · ') }} <button @click="reset"><RotateCcw :size="16" />全部作品</button>
    </div>
    <template v-if="pack.renderer === 'railway' && limits.length">
      <template v-for="item in pack.items" :key="item.id">
        <p v-if="shortages(item).length">{{ item.name }}还缺{{ shortages(item).join('、') }}</p>
      </template>
    </template>
    <div class="grid" ref="grid">
      <article
        v-for="b of available"
        :key="b.id"
        v-memo="[b, liked(b), value(k(b), 'done')]"
        class="card"
        :style="{ '--paper': b.bg }"
        :data-id="b.id"
      >
        <button class="cardLink" @click="open(b)" :aria-label="b.name">
          <span class="art">
            <span :class="'rank rank' + b.level">{{ levels[b.level] }}</span>
            <img loading="lazy" decoding="async" :src="photo(b)" :alt="b.name" />
            <span v-if="value(k(b), 'done')" class="tag made"><Check :size="17" />完成</span>
          </span>
          <span class="base"
            ><span
              ><strong>{{ b.name }}</strong> <small>{{ serial(b.number) }}</small><span class="stats"
                ><span>{{ sum(b.needs) }} {{ pack.unit }}</span
                ><span>{{ b.length }} 步</span></span
              ></span
            >
            <span class="go"><ChevronRight :size="24" /></span
          ></span>
        </button>
        <button
          class="heart"
          :aria-pressed="liked(b)"
          :aria-label="(liked(b) ? '取消收藏' : '收藏') + b.name"
          @click="change(k(b), 'favorite', liked(b) ? 0 : 1)"
        >
          <Heart :size="23" :fill="liked(b) ? 'currentColor' : 'none'" />
        </button>
      </article>
    </div>
    <div v-if="!available.length" class="empty">
      <Shapes :size="46" />
      <h3>没有找到作品，试试别的条件吧</h3>
      <button class="primary" @click="reset">查看全部</button>
    </div>
    <button v-if="showUp" class="up" @click="top" aria-label="回到顶部"><ArrowUp /></button>
  </section>
</template>
<style scoped>
.railMeasure {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  align-items: center;
  font-size: clamp(13px, 2vw, 17px);
  margin-bottom: 12px;
  color: #35547c;
}
.railMeasure button {
  padding-inline: 10px;
}
</style>
