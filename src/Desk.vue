<script setup lang="ts">
import { computed } from 'vue'
import { Play, ArrowLeft, Heart, Images } from 'lucide-vue-next'
import type { Catalog, Card } from './types'
import { thumb, key } from './library'
import { value, record } from './progress'
const props = defineProps<{ packs: Catalog[]; shelf: string }>()
defineEmits<{ select: [id: string]; open: [p: Catalog, b: Card, go?: boolean]; back: [] }>()
const covers: Record<string, string> = { magnets: '/gate.webp', origami: '/crane.webp' }
const all = computed(() => props.packs.flatMap((p) => p.items.map((b) => ({ p, b, k: key(p, b) }))))
const latest = computed(() => {
  const item = all.value
    .filter(({ k }) => record(k, 'step') && !value(k, 'done'))
    .sort((a, b) => record(b.k, 'step').at - record(a.k, 'step').at)[0]
  if (item) return { ...item, n: Math.min(value(item.k, 'step') + 1, item.b.length) }
})
const saved = computed(() => props.shelf === 'saved')
const entries = computed(() => all.value.filter(({ k }) => value(k, saved.value ? 'favorite' : 'done')))
</script>
<template>
  <section v-if="shelf" class="shelf">
    <div class="crumb">
      <button @click="$emit('back')"><ArrowLeft />返回首页</button>
      <h2>{{ saved ? '我的收藏' : '我的作品' }} · {{ entries.length }}</h2>
    </div>
    <div v-if="entries.length" class="grid">
      <button v-for="{ p, b, k } of entries" :key="k" class="sheet" @click="$emit('open', p, b)">
        <img :src="thumb(p, b)" loading="lazy" alt="" /><strong>{{ b.name }}</strong
        ><small>{{ p.name }}</small>
      </button>
    </div>
    <div v-else class="empty">
      <Heart v-if="saved" :size="52" color="#ff6c28" /><Images v-else :size="52" color="#2459ce" />
      <h3>
        {{ saved ? '点一下爱心，就能把喜欢的作品放在这里' : '做完作品后，点「完成」就能在这里看到它' }}
      </h3>
      <button class="primary" @click="$emit('back')">去选玩具</button>
    </div>
  </section>
  <section v-else class="desk" aria-label="选择玩具">
    <div class="notebook" :class="{ single: packs.length === 1, triple: packs.length === 3 }">
      <div class="rings" aria-hidden="true"><i v-for="n in 5" :key="n"></i></div>
      <button
        v-for="p in packs"
        :key="p.id"
        class="sticker"
        :data-pack="p.id"
        @click="$emit('select', p.id)"
      >
        <img
          :src="
            covers[p.id] ||
            thumb(
              p,
              p.items.find((b) => b.id === p.featured)!,
            )
          "
          alt=""
          fetchpriority="high"
        />
        <img
          v-if="p.renderer === 'railway'"
          class="railEngine"
          src="./railway/engine.svg?inline"
          alt=""
        />
        <strong>{{ p.name }}</strong>
      </button>
    </div>
    <button v-if="latest" class="resume" @click="$emit('open', latest.p, latest.b, true)">
      <img :src="thumb(latest.p, latest.b)" alt="" />
      <strong>{{ latest.b.name }}</strong><span>第 {{ latest.n }} 步</span>
      <progress :value="latest.n" :max="latest.b.length"></progress>
      <b><Play fill="currentColor" />继续玩</b>
    </button>
  </section>
</template>
<style scoped>
.desk {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: clamp(20px, 3vh, 40px);
  min-height: calc(100dvh - var(--safe-top) - var(--safe-bottom) - clamp(70px, 13vh, 116px));
  padding-block: 4vh 3vh;
}
.notebook {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2.6%;
  padding: 0 3% 0 7%;
  justify-content: center;
  margin-block: auto;
}
.single {
  grid-template-columns: minmax(0, 54%);
}
.rings {
  position: absolute;
  inset: 0 auto 0 0;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  border-left: 2px solid #91b4fa;
  padding-left: 1px;
}
.rings i {
  width: clamp(22px, 4.4vw, 64px);
  height: clamp(14px, 2.65vw, 40px);
  border: clamp(5px, 0.93vw, 13px) solid #2152b8;
  border-bottom-color: transparent;
  border-radius: 52%;
  transform: translateX(-50%) rotate(-17deg);
  box-shadow:
    inset 0 2px 2px #0928727a,
    0 -2px 1px #6bb3ff;
}
.sticker,
.sheet,
.resume {
  background: #fffaf0;
  border: 3px solid white;
  box-shadow:
    0 5px 0 #98b5ed,
    0 9px 15px #305b9636;
}
.sticker {
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  justify-items: center;
  gap: 1.2vh;
  background: linear-gradient(140deg, #e9f6ff, #c8e4ff);
  border-radius: clamp(26px, 4vw, 64px);
  height: clamp(212px, min(43vw, 64vh), 630px);
  padding: 2.4vh 3% 1.6vh;
  transform: rotate(-0.6deg);
}
.sticker:nth-child(odd) {
  background: linear-gradient(155deg, #fff1d7, #ffdbbf);
  transform: rotate(0.65deg);
}
.sticker:before {
  position: absolute;
  content: '';
  inset: -4% 39% auto;
  background: repeating-linear-gradient(-45deg, #ffffff24 0 2px, transparent 2px 4px), #7db1ff;
  height: 8%;
  transform: rotate(-7deg);
  box-shadow: 0 2px 1px #3046772a;
}
.sticker:nth-child(odd):before {
  background-color: #ffbd34;
}
.sticker img {
  width: 92%;
  height: 100%;
  object-fit: contain;
  min-height: 0;
  filter: drop-shadow(0 5px 2px #1d3c7730);
}
.sticker[data-pack='magnets'] img {
  filter: drop-shadow(3px 0 white) drop-shadow(-3px 0 white) drop-shadow(0 3px white)
    drop-shadow(0 -3px white) drop-shadow(0 6px 2px #183c8a45);
}
.sticker strong {
  background: #ffed9c;
  min-width: 63%;
  font-size: clamp(25px, min(4.7vw, 7vh), 76px);
  letter-spacing: 0.07em;
  border-radius: 12px;
  padding: 0.02em 0.45em 0.09em;
  box-shadow: 0 3px 4px #2d49773b;
  transform: rotate(1deg);
  font-weight: 950;
}
.sticker:nth-child(odd) strong {
  background: #bcdfff;
  transform: rotate(-1.5deg);
}
.resume {
  gap: 2vw;
  font-size: clamp(16px, 2.35vw, 35px);
  padding: 1vh 2.5%;
  border-radius: 3vw;
  width: 100%;
}
.resume img {
  width: 15%;
  height: clamp(42px, 10vh, 110px);
  object-fit: contain;
}
.resume strong {
  font-size: 1.3em;
  min-width: 0;
  text-overflow: ellipsis;
  overflow: hidden;
  border-inline: 2px solid #2941713d;
  padding-inline: 2vw;
}
.resume b {
  display: flex;
  align-items: center;
  gap: 0.4em;
  font-size: 1.3em;
  padding: 0.4em 0.85em;
  background: #ff6819;
  border-radius: 3em;
  color: white;
  box-shadow: 0 4px #d94b0a;
}
progress {
  flex: 1;
  min-width: 5%;
  max-width: 24%;
  height: 0.52em;
  border-radius: 1em;
  overflow: hidden;
}
progress::-webkit-progress-bar {
  background: #d9dce5;
}
progress::-webkit-progress-value {
  background: #277bf6;
  border-radius: 1em;
}
.sheet {
  flex-direction: column;
  white-space: normal;
  padding: 15px;
  font-size: 18px;
}
.sheet img {
  height: 145px;
  width: 100%;
  object-fit: contain;
}
.sheet small {
  color: var(--soft);
}
@media (orientation: portrait) {
  .notebook {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 3.5vh;
    padding: 0 6% 0 10%;
  }
  .sticker {
    height: clamp(205px, min(66vw, 34vh), 480px);
  }
  .sticker strong {
    font-size: clamp(26px, 4vh, 48px);
  }
  .resume {
    flex-wrap: wrap;
    border-radius: 24px;
  }
  .resume strong {
    font-size: 1.05em;
    max-width: 33%;
  }
  .resume b {
    font-size: 1.02em;
    padding: 0.55em;
  }
  .resume progress {
    display: none;
  }
}
@media (max-height: 540px) and (orientation: landscape) {
  .sticker {
    height: 58vh;
    min-height: 145px;
  }
  .desk {
    padding-top: 5vh;
    gap: 3vh;
    min-height: calc(100dvh - 54px);
  }
  .resume {
    padding: 3px 2%;
  }
  .resume b {
    font-size: 1em;
  }
  .resume img {
    height: 10vh;
  }
}
.sticker img.railEngine {
  grid-area: 1/1;
  align-self: center;
  width: 51%;
  height: 54%;
  transform: rotate(-5deg);
  filter: drop-shadow(0 3px 0 #fff);
}
.sticker[data-pack='railway'] img:first-child {
  grid-area: 1/1;
}
.sticker[data-pack='railway'] {
  background: linear-gradient(145deg, #edfff1, #a8ead8);
}
.sticker[data-pack='railway']:before {
  background-color: #2cb39a;
}
.sticker[data-pack='railway'] strong {
  background: #fff0b9;
}
@media (orientation: landscape) {
  .triple {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .triple .sticker {
    height: clamp(146px, min(34vw, 58vh), 510px);
  }
  .triple .sticker strong {
    font-size: clamp(17px, 3.85vw, 57px);
  }
}
@media (orientation: portrait) {
  .triple .sticker {
    height: clamp(164px, 23vh, 350px);
  }
  .triple .sticker strong {
    font-size: clamp(22px, 3.2vh, 40px);
  }
}
</style>
