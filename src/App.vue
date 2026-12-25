<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import {
  BookOpen,
  Heart,
  Printer,
  Settings,
  RotateCw,
  X,
  ArrowLeft,
  Check,
  Layers,
  ChevronDown,
  PackageOpen,
} from 'lucide-vue-next'
import Gallery, { emptyFilters } from './Gallery.vue'
import Viewer from './Viewer.vue'
import PrintBook from './PrintBook.vue'
import { levels, type Catalog, type Card, type Work } from './types'
import { catalogs, fetchWork, key } from './library'
import { defs, screenDefs } from './renderers/magnets'
import { value, change, warning } from './progress'
import { version } from '../package.json'
const packKey = 'toy-lab:activePack'
const packs = shallowRef<Catalog[]>([])
const chosen = ref(localStorage.getItem(packKey) || 'magnets')
const pack = computed(() => packs.value.find((p) => p.id === chosen.value) || packs.value[0])
const filter = reactive(emptyFilters())
const gallery = ref<InstanceType<typeof Gallery>>()
const card = shallowRef<Card>()
const work = shallowRef<Work>()
const tileBank = shallowRef('')
let tileRequest: Promise<string> | undefined
// Local SVG <use> instances otherwise trigger repeated WebView resource reads during a drag.
function loadTiles() {
  return (tileRequest ??= fetch('/tiles.json')
    .then((response) => response.json())
    .then(screenDefs)
    .catch(() => defs()))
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
const limits = ref<(number | '')[]>([])
const level = ref(0)
const titles: Record<string, string> = {
  guide: '读图指南',
  settings: '家长设置',
  filter: '材料与难度',
  print: '打印图纸',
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
  if (name === 'filter') {
    limits.value = pack.value.materials.map((_, i) => filter.limits[i] ?? '')
    level.value = filter.level
  }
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
function resetOptions() {
  level.value = 0
  limits.value = limits.value.map(() => '')
}
function showList(type: string) {
  close()
  list(type)
}
function filterApply() {
  filter.limits = [...limits.value]
  filter.level = level.value
  close()
}
function switchPack(id: string) {
  pending = undefined
  chosen.value = id
  localStorage.setItem(packKey, id)
  Object.assign(filter, emptyFilters())
  close()
  window.scrollTo(0, 0)
}
function list(s: string) {
  pending = undefined
  const next = filter.list === s ? '' : s
  Object.assign(filter, emptyFilters(), { list: next })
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
  if (filter.list) {
    list('')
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
function preparePrint() {
  if (!card.value && gallery.value) scopeItems.value = gallery.value.available
  show('print')
}
async function boot() {
  try {
    packs.value = await catalogs()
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
  window.removeEventListener('popstate', pop)
  window.removeEventListener('keydown', keys)
  Reflect.deleteProperty(window, 'toyBack')
})
</script>
<template>
  <div v-if="tileBank" aria-hidden="true" @error.capture.once="tileBank = defs()" v-html="tileBank"></div>
  <main class="wrap">
    <header v-if="step < 0" :class="{ workHeader: !!card }">
      <button class="brand" @click="list('')"><img src="/logo.svg" alt="" />玩具实验室</button>
      <button class="toyPicker" v-if="pack && !card" @click="packs.length > 1 ? show('packs') : list('')">
        <Layers :size="19" />{{ pack.name }}<ChevronDown v-if="packs.length > 1" :size="17" />
      </button>
      <nav>
        <button v-if="pack" aria-label="读图指南" @click="show('guide')">
          <BookOpen /><span>读图指南</span>
        </button>
        <button
          v-if="pack"
          :aria-pressed="filter.list === 'saved'"
          aria-label="我的收藏"
          @click="list('saved')"
        >
          <Heart /><span>我的收藏</span><b v-if="favCount">{{ favCount }}</b>
        </button>
        <button
          v-if="pack"
          aria-label="已完成"
          :aria-pressed="filter.list === 'done'"
          @click="list('done')"
        >
          <Check /><span>已完成</span>
        </button>
        <button v-if="pack" class="outline" aria-label="打印图纸" @click="preparePrint">
          <Printer /><span>打印图纸</span>
        </button>
        <button class="settings" aria-label="家长设置" @click="show('settings')"><Settings /></button>
      </nav>
    </header>
    <div v-if="loading" class="empty">
      <img width="62" src="/logo.svg" alt="" />
      <h2>正在打开{{ card?.name || '图鉴' }}…</h2>
    </div>
    <div v-else-if="error" class="empty">
      <PackageOpen :size="50" />
      <h2>{{ error }}</h2>
      <div class="actions">
        <button v-if="card" class="outline" @click="back"><ArrowLeft />返回图鉴</button
        ><button v-else class="outline" @click="show('settings')">家长设置</button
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
        @print="preparePrint"
        @adjacent="adjacent"
      />
      <Gallery
        :active="!card"
        ref="gallery"
        :key="pack.id"
        :filter="filter"
        :pack="pack"
        @refine="show('filter')"
        @results="scopeItems = $event"
        @open="open"
      />
    </template>
    <footer v-if="pack && step < 0">
      {{ pack.title }}　·　{{ pack.series.length }} 个系列　·　{{ pack.items.length }} 个作品
    </footer>
  </main>
  <dialog
    ref="dialog"
    @cancel.prevent="close"
    @click.self="close"
    :class="{ wide: modal === 'print' }"
    aria-labelledby="modalHeading"
  >
    <div class="modal">
      <div class="modalTitle">
        <h2 id="modalHeading">{{ titles[modal] }}</h2>
        <button @click="close" aria-label="关闭"><X /></button>
      </div>
      <form v-if="modal === 'filter'" @submit.prevent="filterApply">
        <p>填入手边的数量。留空表示不限，填 0 表示没有。</p>
        <label class="inventory" v-for="(m, i) in pack.materials" :key="i"
          ><i v-if="pack.renderer === 'magnets'" :class="i ? 'triangle' : 'square'"></i>{{ m
          }}<input
            type="number"
            inputmode="numeric"
            :aria-label="m"
            v-model.number="limits[i]"
            min="0"
            max="99999"
            placeholder="不限"
        /></label>
        <h3>拼搭难度</h3>
        <div class="ranks">
          <button
            type="button"
            v-for="(s, i) in levels"
            :key="s"
            @click="level = i"
            :aria-pressed="level === i"
          >
            {{ s }}
          </button>
        </div>
        <div class="modalFoot">
          <button type="button" class="outline" @click="resetOptions">重置</button
          ><button class="primary">查看作品</button>
        </div>
      </form>
      <section v-if="modal === 'guide'">
        <h3>先找形状，再看数量</h3>
        <p v-if="pack.renderer === 'magnets'">
          用边长相同的方片和等边三角片，颜色可以换。眼睛、轮子和舷窗是装饰图案。
        </p>
        <p>跟搭时，每步只准备图上标出的新增用量。左右滑动可以翻步，点放大镜看细节。</p>
        <div v-if="pack.renderer === 'magnets'" class="legend">
          <span>本步新增</span><span>已经搭好</span>
        </div>
        <h3>转个面，试一试</h3>
        <p>立体作品每次转 90°，回到起始视角再对照文字。拖动机关下方的滑条看看它怎样动。</p>
        <p class="tip">按玩具标注的适用年龄使用，请家长陪同。破裂或磁铁松脱的片要及时收起来。</p>
      </section>
      <section v-if="modal === 'settings'">
        <template v-if="pack">
          <h3>本机图鉴 · {{ pack.name }}</h3>
          <p>
            {{ pack.items.length }} 个作品，共
            {{ pack.items.reduce((n, b) => n + b.length, 0) }} 步。无需连接网络，打开就能搭。
          </p>
          <div class="actions">
            <button class="outline" @click="showList('saved')"><Heart />收藏 {{ favCount }}</button>
            <button class="outline" @click="showList('done')">
              <Check />完成 {{ pack.items.filter((b) => value(key(pack, b), 'done')).length }}
            </button>
          </div>
          <h3>跟搭与打印</h3>
          <p>
            跟搭时屏幕保持常亮。离开跟搭后，恢复设备的休眠设置。打印时可勾选作品，选择 A4 纸张或保存为
            PDF。
          </p>
          <p class="tip">
            收藏、完成记录和上次步骤只存放在这台设备上。卸载应用或清除数据会移除这些记录。
          </p>
          <small>玩具实验室 {{ version }} · {{ pack.title }} v{{ pack.version }}</small>
        </template>
      </section>
      <div v-if="modal === 'packs'" class="packList">
        <button class="outline" v-for="p of packs" :key="p.id" @click="switchPack(p.id)">
          {{ p.name }} · {{ p.items.length }} 个作品
        </button>
      </div>
      <template v-if="modal === 'print'">
        <PrintBook :pack="pack" :initial="card ? [card] : scopeItems" @close="close" />
      </template>
    </div>
  </dialog>
  <Teleport v-if="toast && dialog" :to="modal ? dialog : 'body'"
    ><div class="toast" role="status">{{ toast }}</div></Teleport
  >
</template>
