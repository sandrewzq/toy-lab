<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  reference,
  materials,
  measure,
  routes,
  routeNames,
  hasSlopes,
  hasBridge,
  spanCount,
  type Route,
  kinds,
  type Measurements,
  type Dimensions,
} from './geometry'
import { partPicture, railway } from './draw'
const key = 'toy-lab:railway:measurements:v1'
const fields = [
  ['long', '长直', 25, 1000],
  ['short', '短直', 25, 1000],
  ['large', '大弯半径', 45, 1000],
  ['small', '小弯半径', 45, 1000],
  ['angle', '单块转角（°）', 20, 90],
  ['width', '轨宽', 34, 70],
  ['ramp', '坡轨水平长', 40, 1000],
  ['rise', '轨面高差', 1, 500],
  ['thickness', '坡顶厚度', 1, 100],
  ['clearance', '实测净高', 0, 500],
  ['trainHeight', '车高', 1, 500],
  ['opening', '两墩净宽', 0, 1000],
  ['trainWidth', '车宽', 1, 500],
] as const
const sides = ['left', 'right'] as const
const warning = ref('')
function load(): Measurements {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '{}')
    const clean: Measurements = {}
    for (const [id, , min, max] of fields)
      if (Number.isFinite(stored[id]) && stored[id] >= min && stored[id] <= max) clean[id] = stored[id]
    for (const id of sides) if (['plug', 'socket'].includes(stored[id])) clean[id] = stored[id]
    return clean
  } catch {
    return {}
  }
}
const values = ref(load())
const bad = computed(() =>
  fields.filter(([id, , min, max]) => {
    const n = values.value[id]
    return n !== undefined && (!Number.isFinite(n) || n < min || n > max)
  }),
)
const selected = ref<Route['type']>('peanut')
const loops = Object.values(routes).filter((route) => !hasBridge(route))
const bridges = Object.values(routes).filter(hasBridge)
const bridgeId = ref<Route['type']>('crossing')
const bridgeRoute = computed(() => routes[bridgeId.value])
const spans = computed(() => spanCount(bridgeRoute.value))
const result = computed(() =>
  measure(bad.value.length ? {} : values.value, routes[selected.value], bridgeRoute.value),
)
const d = computed(() => result.value.d)
const preset = (id: string) => (id in reference ? String(reference[id as keyof Dimensions]) : '待量')
function update(id: (typeof fields)[number][0], e: Event) {
  const input = e.target as HTMLInputElement
  if (input.value === '' && !input.validity.badInput) delete values.value[id]
  else values.value[id] = input.valueAsNumber
}
watch(
  values,
  () => {
    if (bad.value.length) return
    try {
      localStorage.setItem(key, JSON.stringify(values.value))
      warning.value = ''
    } catch {
      warning.value = '本机无法保存，本次仍可计算。'
    }
  },
  { deep: true },
)
const iso = ref(false)
const fmt = (n: number) => String(Math.round(n * 100) / 100)
const margin = (n: number | null) =>
  n === null ? '待测' : n <= 0 ? '空间不足（' + fmt(n) + ' mm）' : '余 ' + fmt(n) + ' mm'
</script>
<template>
  <section class="calibration">
    <p>
      量两端接合面之间的距离，不算凸头。灰字是参考值，单位为毫米。填写后自动保存在本机，只调整本页试算图。
    </p>
    <div class="ranks">
      <button :aria-pressed="!iso" @click="iso = false">俯视与坡向</button>
      <button :aria-pressed="iso" @click="iso = true">立体对照</button>
    </div>
    <div class="parts" :class="{ iso }">
      <div v-for="(m, i) in materials" :key="m">
        <div v-html="partPicture(kinds[i], d, iso)"></div>
        {{ i === 4 ? '坡轨 · 上坡' : m }}
      </div>
      <div>
        <div v-html="partPicture('down', d, iso)"></div>
        坡轨 · 下坡
      </div>
    </div>
    <p v-if="warning" role="alert">{{ warning }}</p>
    <template v-for="([id, label, min, max], i) of fields" :key="id">
      <h3 v-if="i === 0">直轨和弯轨</h3>
      <p v-if="id === 'large'">半径量到轨道中心线。八块同种弯轨能合成整圆时，用外径减轨宽，再除以二。</p>
      <section v-if="id === 'ramp'">
        <div class="result" v-if="!bad.length">
          <label class="inventory"
            >试算路线
            <select v-model="selected" aria-label="试算路线">
              <option v-for="loop in loops" :key="loop.type" :value="loop.type">
                {{ routeNames[loop.type] }}
              </option>
            </select>
          </label>
          <div class="plot" v-html="railway(routes[selected], {}, d)"></div>
          <strong
            >{{ routeNames[selected] }}首尾相差 {{ fmt(result.gap) }} mm，方向差
            {{ fmt(result.angle) }}°</strong
          >
          <p v-if="result.gap > 1e-6 || result.angle > 1e-6" class="problem">
            未闭合，请核对单块转角和型号。
          </p>
          <p v-if="hasSlopes(routes[selected])">
            {{
              routes[selected].groups.flat().includes('long')
                ? '坡轨水平长应等于长直长度。'
                : '两侧坡轨需同长、同高。'
            }}
            在下方填写坡轨尺寸，绿色支撑按套装另备。
          </p>
          <p>
            {{
              d.short * 2 === d.long
                ? '两块短直与一块长直等长'
                : '两块短直比一块长直' +
                  (d.short * 2 > d.long ? '长' : '短') +
                  fmt(Math.abs(d.short * 2 - d.long)) +
                  ' mm'
            }}。
          </p>
        </div>
        <h3>坡轨与跨线桥</h3>
        <label class="inventory"
          >试算桥洞
          <select v-model="bridgeId" aria-label="试算桥洞">
            <option v-for="bridge in bridges" :key="bridge.type" :value="bridge.type">
              {{ routeNames[bridge.type] }}
            </option>
          </select>
        </label>
        <p v-if="spans">
          示例用 45° 弯轨。长直、坡轨水平长和大弯半径均为 216 毫米，小弯半径和短直为 108
          毫米。灰字保留原零件表尺寸。多个桥洞请填最窄、最低的实测值。
        </p>
        <p v-else>四段简版用 45° 大弯，中心半径与长直、坡轨水平长相等。灰字按原零件表试算。</p>
        <p>
          坡轨量水平投影。净高从下层车轮行走面量到桥底最低处，填写后优先采用实测值。车高从轮底量到最高点。
        </p>
      </section>
      <label class="inventory"
        >{{ label }}
        <input
          type="number"
          inputmode="decimal"
          :aria-label="label"
          :min="min"
          :max="max"
          step="any"
          :value="values[id]"
          :placeholder="preset(id)"
          @input="update(id, $event)"
        />
      </label>
      <small class="problem" v-if="bad.some((f) => f[0] === id)">试算范围 {{ min }} 至 {{ max }}</small>
    </template>
    <label class="inventory" v-for="id in sides" :key="id"
      >{{ id === 'left' ? '左坡高端' : '右坡高端' }}
      <select v-model="values[id]" :aria-label="id === 'left' ? '左坡高端' : '右坡高端'">
        <option :value="undefined">待核对</option>
        <option value="plug">圆头</option>
        <option value="socket">圆孔</option>
      </select>
    </label>
    <p v-if="bad.length" role="alert" class="problem">
      请检查{{ bad.map((f) => f[1]).join('、') }}。暂未保存改动。
    </p>
    <div v-else class="result" aria-live="polite">
      <div class="plot bridge" v-html="railway(bridgeRoute, { camera: 'iso' }, d)"></div>
      <strong
        >{{ routeNames[bridgeId] }}首尾相差 {{ fmt(result.bridge.gap) }} mm，方向差
        {{ fmt(result.bridge.angle) }}°</strong
      >
      <p class="problem" v-if="result.bridge.gap > 1e-6 || result.bridge.angle > 1e-6">
        未闭合，请核对弯轨半径、转角、直轨与坡轨水平长，不要硬接。
      </p>
      <p v-else-if="!result.matched" class="problem">
        尺寸不匹配，请核对下层轨道是否对准洞口，桥墩是否挡路。
      </p>
      <p v-else-if="spans">按当前尺寸可合拢，{{ spans }} 个洞口均对准下层轨道。请逐个检查实物净空。</p>
      <p v-else>按当前尺寸可合拢。沿 8 字推车一圈，检查桥下和桥上。</p>
      <strong
        >桥下{{ values.clearance == null ? '中心估算' : '实测最低' }}净高
        {{ fmt(result.space) }} mm</strong
      >
      <p v-if="values.clearance == null">
        轨面高差 {{ d.rise }} 减坡顶厚度 {{ d.thickness }}，请量实际最低处。
      </p>
      <p :class="{ problem: result.space <= 0 || (result.vertical ?? 1) <= 0 }">
        车顶间隙　{{ margin(result.vertical) }}
      </p>
      <p :class="{ problem: (result.lateral ?? 1) <= 0 }">两侧合计　{{ margin(result.lateral) }}</p>
      <p :class="{ problem: result.joints === '反接' }">坡顶接口　{{ result.joints }}（图示左头右孔）</p>
      <p>净空有余量仍需实搭。按套装支稳桥面，分别推车检查桥下、坡脚与坡顶。</p>
    </div>
    <button class="outline" @click="values = {}">清空实测值</button>
  </section>
</template>
<style scoped>
.parts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  text-align: center;
  margin: 14px 0;
}
.parts > div,
.result {
  background: #edf6ff;
  border-radius: 16px;
  padding: 10px;
}
.parts > div > div {
  aspect-ratio: 2.5;
}
.iso > div > div {
  aspect-ratio: 1.2;
}
.plot {
  height: 166px;
}
.bridge {
  height: 140px;
}
.result {
  margin: 16px 0;
  color: #174476;
}
.result p {
  margin: 7px 0;
  font-size: 15px;
}
.problem {
  color: #aa3214;
}
select {
  margin-left: auto;
  background: white;
  color: inherit;
  border: 1px solid #ccd8e8;
  border-radius: 14px;
  width: 150px;
  height: 48px;
  padding: 8px;
  font: inherit;
}
</style>
