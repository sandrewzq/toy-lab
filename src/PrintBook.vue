<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue'
import type { Catalog, Card, Work } from './types'
import { levels, sum, serial } from './types'
import { defs } from './renderers/magnets'
import { fetchWork } from './library'

import Artwork from './Artwork.vue'
import Materials from './Materials.vue'
import { Printer } from 'lucide-vue-next'
const props = defineProps<{ pack: Catalog; initial: Card[] }>()
const emit = defineEmits<{ close: [] }>()
const selected = ref(props.initial.map((c) => c.id))
const mono = ref(false),
  toc = ref(props.initial.length >= 8),
  busy = ref(false),
  error = ref('')
const books = shallowRef<Work[]>([])
const groups = computed(() =>
  props.pack.series.map((name, i) => ({ name, items: props.pack.items.filter((b) => b.cat === i) })),
)
const items = computed(() => props.pack.items.filter((c) => selected.value.includes(c.id)))
const front = computed(() => (toc.value ? 1 + Math.ceil(items.value.length / 20) : 0))
const total = computed(() => items.value.reduce((n, b) => n + Math.ceil(b.length / 4), front.value))
const pages = computed(() =>
  books.value.flatMap((b) =>
    Array.from({ length: Math.ceil(b.steps.length / 4) }, (_, j) => ({ b, start: j * 4 })),
  ),
)
const view = computed(() => ({ paper: mono.value ? ('mono' as const) : ('ink' as const), shadow: false }))
function choose(list: Card[]) {
  selected.value = list.map((x) => x.id)
  toc.value = list.length >= 8
}
function chosen(list: Card[]) {
  return list.filter((c) => selected.value.includes(c.id)).length
}
function group(list: Card[]) {
  const rest = selected.value.filter((id) => !list.some((b) => b.id === id))
  selected.value = chosen(list) === list.length ? rest : rest.concat(list.map((b) => b.id))
}
function finish() {
  books.value = []
  window.removeEventListener('afterprint', finish)
  emit('close')
}
function printError() {
  error.value = '本机没有可用的系统打印服务。'
  books.value = []
}
window.addEventListener('printerror', printError)
let cancelled = false
onBeforeUnmount(() => {
  cancelled = true
  window.removeEventListener('printerror', printError)
  window.removeEventListener('afterprint', finish)
})
async function print() {
  busy.value = true
  error.value = ''
  try {
    const result: Work[] = []
    for (let i = 0; i < items.value.length; i += 6) {
      if (cancelled) return
      result.push(
        ...(await Promise.all(
          items.value.slice(i, i + 6).map(async (c) => {
            return fetchWork(props.pack, c)
          }),
        )),
      )
    }
    if (cancelled) return
    books.value = result
    await nextTick()
    const paper = document.getElementById('paper')!
    if (mono.value) {
      for (const node of paper.querySelectorAll('[fill],[stroke]'))
        for (const attr of ['fill', 'stroke']) {
          const col = node.getAttribute(attr) || ''
          if (/^#[a-f0-9]{6}$/i.test(col)) {
            const [r, g, b] = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16))
            const v = Math.round(0.3 * r + 0.59 * g + 0.11 * b)
            node.setAttribute(attr, 'rgb(' + [v, v, v].join(',') + ')')
          }
        }
    }
    await Promise.all(Array.from(paper.querySelectorAll('img')).map((img) => img.decode()))
    await document.fonts.ready
    if (cancelled) return
    window.addEventListener('afterprint', finish)
    const native = (window as Window & { ToyPrint?: { print(): void } }).ToyPrint
    if (native) {
      // Keep the DOM alive while the system adapter measures and writes pages.
      native.print()
    } else window.print()
  } catch {
    books.value = []
    error.value = '图纸生成失败，请重新选择后再试。'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <p>A4 竖向，每页最多四步。请关闭浏览器页眉和页脚。</p>
  <fieldset :disabled="busy" class="picker">
    <div class="pickTools">
      <label
        ><input
          type="checkbox"
          :checked="items.length === pack.items.length"
          :indeterminate="items.length > 0 && items.length < pack.items.length"
          @change="choose(items.length === pack.items.length ? [] : pack.items)"
        />全选 {{ pack.items.length }} 个</label
      >
      <button @click="choose(initial)">按当前选择</button><button @click="choose([])">清空</button>
    </div>
    <div class="pool">
      <section v-for="g in groups" :key="g.name">
        <label class="group"
          ><input
            type="checkbox"
            :checked="chosen(g.items) === g.items.length"
            :indeterminate="chosen(g.items) > 0 && chosen(g.items) < g.items.length"
            @change="group(g.items)"
          />{{ g.name }}</label
        >
        <div class="options">
          <label v-for="b in g.items" :key="b.id"
            ><input type="checkbox" :value="b.id" v-model="selected" /><small>{{
              serial(b.number)
            }}</small
            >{{ b.name }}</label
          >
        </div>
      </section>
    </div>
    <div class="pickTools">
      <label><input type="checkbox" v-model="mono" />黑白打印</label
      ><label><input type="checkbox" v-model="toc" />封面和目录</label>
    </div>
    <div class="modalFoot">
      <small>{{ items.length }} 个作品，共 {{ items.length ? total : 0 }} 页</small
      ><button class="primary" data-test="print" :disabled="!items.length" @click="print">
        <Printer />{{ busy ? '正在准备图纸…' : '打印 / 存为 PDF' }}
      </button>
    </div>
  </fieldset>
  <p role="alert" v-if="error">{{ error }}</p>
  <Teleport to="body">
    <div id="paper" v-if="books.length" :class="{ mono }">
      <div v-if="pack.renderer === 'magnets'" class="printDefs" v-html="defs(view.paper)"></div>
      <template v-if="toc">
        <section class="sheet printCover">
          <b>玩具实验室　/　小小搭建师</b>
          <h1>{{ pack.title }}</h1>
          <h2>{{ books.length }} 个作品</h2>
          <Artwork :work="books.find((b) => b.id === pack.featured) || books[0]" :view="view" />
          <h3>这本手册属于 ____________________</h3>
          <div class="how">
            <h2>从哪儿开始？</h2>
            <p>在目录中挑一个喜欢的作品，翻到右边标出的页码，完成后记得打勾。</p>
            <p v-if="pack.renderer === 'magnets'">
              选择边长相同的方片和三角片。颜色可以换，眼睛和轮子是装饰图案。每一步只加粗边的片，浅灰色是已经搭好的部分。
            </p>
            <p>图为缩放示意。请按玩具标注的适用年龄，在大人陪同下拼搭。</p>
          </div>
          <div class="pageFoot">
            玩具实验室 <b>1 / {{ total }}</b>
          </div>
        </section>
        <section v-for="i in front - 1" :key="i" class="sheet toc" :id="'toc-' + i">
          <div class="stripe">
            {{ pack.title }}<b>作品目录 · {{ i }} / {{ front - 1 }}</b>
          </div>
          <h2>挑一个，开始搭</h2>
          <div class="entries">
            <a v-for="b in books.slice((i - 1) * 20, i * 20)" :key="b.id" :href="'#sheet-' + b.id">
              <i></i><Artwork :work="b" :view="view" />
              <div>
                <strong>{{ b.name }}</strong>
                <p>{{ pack.series[b.cat] }} · {{ b.steps.length }} 步</p>
              </div>
              <b>{{ front + 1 + pages.findIndex((s) => s.b.id === b.id) }}</b>
            </a>
          </div>
          <div class="pageFoot">
            右侧是起始页码 <b>{{ i + 1 }} / {{ total }}</b>
          </div>
        </section>
      </template>
      <section
        v-for="({ b, start }, j) in pages"
        :key="j"
        class="sheet"
        :id="'sheet-' + b.id + (start ? '-' + start : '')"
      >
        <div class="stripe">
          <b>{{ pack.title }}　/　{{ pack.series[b.cat] }}　{{ serial(b.number) }}</b
          ><a v-if="toc" :href="'#toc-' + (Math.floor(books.indexOf(b) / 20) + 1)">返回目录</a
          ><span
            >{{ b.flat ? '平面' : '立体' }} · {{ levels[b.level] }} · 共 {{ b.steps.length }} 步</span
          >
        </div>
        <div class="overview">
          <div>
            <h1>{{ b.name }}</h1>
            <b>全篇需要 {{ sum(b.needs) }} {{ pack.unit }}</b
            ><Materials :pack="pack" :counts="b.needs" />
            <p>{{ b.note }}</p>
          </div>
          <Artwork :work="b" :view="view" />
        </div>
        <div class="printTitle">
          <strong>第 {{ start + 1 }}–{{ Math.min(start + 4, b.steps.length) }} 步</strong>
          <div class="legend" v-if="pack.renderer === 'magnets'">
            <span>本步新增</span><span>已经搭好</span>
          </div>
        </div>
        <div class="printSteps">
          <article v-for="([title, text], n) in b.steps.slice(start, start + 4)" :key="n">
            <h3>{{ start + n + 1 }}　{{ title }}</h3>
            <Artwork :work="b" :view="{ ...view, step: start + n }" />
            <Materials :pack="pack" :counts="b.added[start + n]" />
            <p>{{ text }}</p>
          </article>
        </div>
        <div class="pageFoot">
          <span>{{
            start + 4 >= b.steps.length
              ? '搭好以后　' + b.play
              : '翻到下一页　接着搭第 ' + (start + 5) + ' 步「' + b.steps[start + 4][0] + '」'
          }}</span
          ><b>{{ front + j + 1 }} / {{ total }}</b>
        </div>
      </section>
    </div>
  </Teleport>
</template>
