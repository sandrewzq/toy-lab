<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import {
  BookOpen,
  Heart,
  Settings,
  RotateCw,
  X,
  ArrowLeft,
  Images,
  Layers,
  ChevronDown,
  PackageOpen,
} from 'lucide-vue-next'
import Calibration from './railway/Calibration.vue'
import Desk from './Desk.vue'
import Gallery, { emptyFilters } from './Gallery.vue'
import Viewer from './Viewer.vue'
import FilterDialog from './FilterDialog.vue'
import GuideDialog from './GuideDialog.vue'
import SettingsDialog from './SettingsDialog.vue'
import PacksDialog from './PacksDialog.vue'
import { type Catalog, type Card, type Work } from './types'
import { activeSeries, catalogs, fetchWork, key } from './library'
import { defs, screenDefs } from './renderers/magnets'
import { value, change, warning, upgradeProgress, record } from './progress'
const packKey = 'toy-lab:activePack'
const packs = shallowRef<Catalog[]>([])
const chosen = ref(localStorage.getItem(packKey) || 'magnets')
const pack = computed(() => packs.value.find((p) => p.id === chosen.value) || packs.value[0])
const gallery = ref<InstanceType<typeof Gallery>>()
const desk = ref(true)
const shelf = ref('')
const filters = reactive(new Map<string, ReturnType<typeof emptyFilters>>())
const filter = computed(() => filters.get(pack.value.id)!)
const allFavorites = computed(() =>
  packs.value.reduce((n, p) => n + p.items.filter((b) => value(key(p, b), 'favorite')).length, 0),
)
const card = shallowRef<Card>()
const work = shallowRef<Work>()
const tileBank = shallowRef('')
let tileRequest: Promise<string> | undefined
let tileWarm: number | undefined
let tileTimer: ReturnType<typeof setTimeout> | undefined
// Local SVG <use> instances otherwise trigger repeated WebView resource reads during a drag.
function loadTiles() {
  return (tileRequest ??= fetch('/tiles.json')
    .then((response) => response.json())
    .then(screenDefs)
    .catch(() => defs()))
}
// Start fetching the texture bank while the gallery is idle, without delaying first paint.
function warmTiles() {
  if (tileRequest || !packs.value.some((p) => p.renderer === 'magnets')) return
  const run = () => {
    tileWarm = undefined
    tileTimer = undefined
    if (tileRequest || tileBank.value) return
    void loadTiles().then((bank) => {
      if (!tileBank.value) tileBank.value = bank
    })
  }
  if (typeof requestIdleCallback === 'function') tileWarm = requestIdleCallback(run, { timeout: 1500 })
  else tileTimer = setTimeout(run, 300)
}
const step = ref(-1)
let lastGuideStep = 0
const scopeItems = shallowRef<Card[]>([])
const activeScope = computed(() => (scopeItems.value.length > 1 ? scopeItems.value : pack.value.items))
const idx = computed(() => activeScope.value.findIndex((x) => x.id === card.value?.id))
const loading = ref(true),
  error = ref(''),
  toast = ref('')
const currentKey = computed(() => (card.value ? key(pack.value, card.value) : ''))
const favCount = computed(
  () => pack.value?.items.filter((b) => value(key(pack.value, b), 'favorite')).length || 0,
)
const dialog = ref<HTMLDialogElement>()
const modal = ref('')
const titles: Record<string, string> = {
  calibrate: '量木轨 · 查路线',
  guide: '读图指南',
  settings: '家长设置',
  filter: '材料与难度',
  packs: '选择玩具',
}
let pending: symbol | undefined
let noticeTimer = 0
function notify(msg: string) {
  toast.value = msg
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => (toast.value = ''), 3200)
}
watch(warning, (v) => {
  if (v) {
    notify(v)
    warning.value = ''
  }
})
async function show(name: string) {
  pending = undefined
  modal.value = name
  await nextTick()
  dialog.value?.showModal()
}
function close() {
  dialog.value?.close()
  modal.value = ''
}
function retry() {
  location.reload()
}
function showList(type: string) {
  close()
  list(type)
}
function applyFilter(limits: (number | '')[], level: number) {
  filter.value.limits = limits
  filter.value.level = level
  close()
}
function toDesk() {
  gallery.value?.rememberPosition()
  pending = undefined
  if (card.value) {
    history.replaceState(null, '', location.pathname)
    home()
  }
  desk.value = true
  shelf.value = ''
  nextTick(() => window.scrollTo(0, 0))
}
function pickWork(p: Catalog, b: Card, go = false) {
  chosen.value = p.id
  scopeItems.value = []
  void open(b, go)
}
function switchPack(id: string) {
  gallery.value?.rememberPosition()
  pending = undefined
  chosen.value = id
  localStorage.setItem(packKey, id)
  desk.value = false
  scopeItems.value = []
  close()
}
function list(s: string) {
  pending = undefined
  if (desk.value) {
    if (card.value) {
      history.replaceState(null, '', location.pathname)
      home()
    }
    shelf.value = shelf.value === s ? '' : s
    window.scrollTo(0, 0)
    return
  }
  const next = filter.value.list === s ? '' : s
  Object.assign(filter.value, emptyFilters(), { list: next })
  if (card.value) {
    history.replaceState(null, '', location.pathname)
    home()
  }
  nextTick(() => {
    window.scrollTo(0, 0)
  })
}
function home() {
  card.value = undefined
  work.value = undefined
  step.value = -1
  loading.value = false
  error.value = ''
}
function pop() {
  pending = undefined
  if (modal.value) close()
  if (work.value && location.hash === '#/guide/' + currentKey.value) {
    step.value = lastGuideStep
    return
  }
  if (location.hash.startsWith('#/work') && card.value) {
    step.value = -1
    return
  }
  home()
}
function back() {
  if (pending) {
    pending = undefined
    return true
  }
  if (modal.value) {
    close()
    return true
  }
  if (card.value) {
    history.back()
    return true
  }
  if (desk.value && shelf.value) {
    toDesk()
    return true
  }
  if (!desk.value && filter.value.list) {
    list('')
    return true
  }
  if (!desk.value) {
    toDesk()
    return true
  }
  return false
}
function keys(e: KeyboardEvent) {
  if (e.key === 'Escape' && !modal.value) {
    e.preventDefault()
    back()
  }
}
function guide(n: number) {
  if (!work.value || n < 0 || n > work.value.steps.length) return
  pending = undefined
  // A guide is one history entry. Replacing state on every step can throttle Android Back.
  if (step.value < 0) {
    history.pushState(null, '', '#/guide/' + currentKey.value)
    window.scrollTo(0, 0)
  }
  lastGuideStep = n
  step.value = n
  if (n === 0 && record(currentKey.value, 'step')?.restart) notify('造型更新啦，从第一步重新搭吧')
  if (n < work.value.steps.length) change(currentKey.value, 'step', n)
}
async function open(b: Card, go = false) {
  const task = Symbol()
  pending = task
  const source = pack.value
  const k = key(source, b)
  // Leave the current screen intact while the offline JSON is being read.
  const [result, bank] = await Promise.all([
    fetchWork(source, b).catch(() => undefined),
    source.renderer === 'magnets' && !tileBank.value ? loadTiles() : undefined,
  ])
  if (task !== pending) return
  pending = undefined
  if (!card.value) history.pushState(null, '', '#/work/' + k)
  else history.replaceState(null, '', '#/work/' + k)
  step.value = -1
  lastGuideStep = 0
  card.value = b
  work.value = result
  error.value = result ? '' : '本机无法读取这个作品，请重试。'
  if (result && bank) tileBank.value = bank
  if (go && result) guide(Math.min(value(k, 'step'), result.steps.length - 1))
  else window.scrollTo(0, 0)
}
function adjacent(n: number) {
  const items = activeScope.value
  void open(items[(idx.value + n + items.length) % items.length])
}
async function boot() {
  try {
    const loaded = await catalogs()
    for (const p of loaded) filters.set(p.id, emptyFilters())
    upgradeProgress(loaded)
    packs.value = loaded
    warmTiles()
  } catch {
    error.value = '没有找到可用的玩具包，请检查安装文件。'
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  history.scrollRestoration = 'manual'
  history.replaceState(null, '', location.pathname)
  window.addEventListener('popstate', pop)
  window.addEventListener('keydown', keys)
  Object.assign(window, { toyBack: back })
  void boot()
})
onBeforeUnmount(() => {
  pending = undefined
  clearTimeout(noticeTimer)
  if (tileWarm !== undefined && typeof cancelIdleCallback === 'function') cancelIdleCallback(tileWarm)
  if (tileTimer !== undefined) clearTimeout(tileTimer)
  window.removeEventListener('popstate', pop)
  window.removeEventListener('keydown', keys)
  Reflect.deleteProperty(window, 'toyBack')
})
</script>
<template>
  <div v-if="tileBank" aria-hidden="true" @error.capture.once="tileBank = defs()" v-html="tileBank"></div>
  <main class="wrap" :class="{ onDesk: desk && !card }">
    <header v-if="step < 0" :class="{ workHeader: !!card }">
      <button v-if="!desk && !card" class="homeKey" aria-label="返回首页" @click="toDesk">
        <ArrowLeft />
      </button>
      <button class="brand" @click="toDesk"><img src="/logo.webp" alt="" />玩具实验室</button>
      <button
        class="toyPicker"
        v-if="pack && !card && !desk"
        @click="packs.length > 1 ? show('packs') : list('')"
      >
        <Layers :size="19" />{{ pack.name }}<ChevronDown v-if="packs.length > 1" :size="17" />
      </button>
      <nav>
        <button v-if="pack && (!desk || card)" aria-label="读图指南" @click="show('guide')">
          <BookOpen /><span>读图指南</span>
        </button>
        <button
          v-if="pack"
          :aria-pressed="(desk ? shelf : filter.list) === 'saved'"
          aria-label="我的收藏"
          @click="list('saved')"
        >
          <Heart /><span>我的收藏</span
          ><b v-if="desk ? allFavorites : favCount">{{ desk ? allFavorites : favCount }}</b>
        </button>
        <button
          v-if="pack"
          :aria-label="desk ? '我的作品' : '已完成'"
          :aria-pressed="(desk ? shelf : filter.list) === 'done'"
          @click="list('done')"
        >
          <Images /><span>{{ desk ? '我的作品' : '已完成' }}</span>
        </button>
        <button v-if="pack" class="settings" aria-label="家长设置" @click="show('settings')">
          <Settings />
        </button>
      </nav>
    </header>
    <div v-if="loading" class="empty">
      <img width="62" src="/logo.webp" alt="" />
      <h2>正在打开{{ card?.name || '图鉴' }}…</h2>
    </div>
    <div v-else-if="error" class="empty">
      <PackageOpen :size="50" />
      <h2>{{ error }}</h2>
      <div class="actions">
        <button v-if="card" class="outline" @click="back"><ArrowLeft />返回图鉴</button
        ><button class="primary" @click="card ? open(card) : retry()"><RotateCw />重试</button>
      </div>
    </div>
    <template v-if="pack">
      <Viewer
        v-if="card && work"
        :key="currentKey"
        :work="work"
        :pack="pack"
        :card="card"
        :position="idx + 1"
        :total="activeScope.length"
        :step="step"
        @step="guide"
        @back="back"
        @close="back"
        @adjacent="adjacent"
      />
      <Desk
        v-if="desk && !card"
        :packs="packs"
        :shelf="shelf"
        @select="switchPack"
        @open="pickWork"
        @back="toDesk"
      />
      <Gallery
        ref="gallery"
        v-if="!desk"
        :active="!card"
        :key="pack.id"
        :filter="filter"
        :pack="pack"
        @calibrate="show('calibrate')"
        @refine="show('filter')"
        @results="scopeItems = $event"
        @open="open"
      />
    </template>
    <footer v-if="pack && step < 0 && !desk">
      {{ pack.title }}　·　{{ activeSeries(pack).length }} 个系列　·　{{ pack.items.length }} 个作品
    </footer>
  </main>
  <dialog ref="dialog" @cancel.prevent="close" @click.self="close" aria-labelledby="modalHeading">
    <div class="modal">
      <div class="modalTitle">
        <h2 id="modalHeading">{{ titles[modal] }}</h2>
        <button @click="close" aria-label="关闭"><X /></button>
      </div>
      <FilterDialog
        v-if="modal === 'filter' && pack"
        :pack="pack"
        :limits="filter.limits"
        :level="filter.level"
        @apply="applyFilter"
      />
      <Calibration v-if="modal === 'calibrate'" />
      <GuideDialog v-if="modal === 'guide' && pack" :pack="pack" />
      <SettingsDialog
        v-if="modal === 'settings' && pack"
        :pack="pack"
        :packs="desk ? packs : [pack]"
        :fav-count="desk ? allFavorites : favCount"
        @list="showList"
      />
      <PacksDialog v-if="modal === 'packs'" :packs="packs" @select="switchPack" />
    </div>
  </dialog>
  <Teleport v-if="toast && dialog" :to="modal ? dialog : 'body'"
    ><div class="toast" role="status">{{ toast }}</div></Teleport
  >
</template>
