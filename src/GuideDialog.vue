<script setup lang="ts">
import { Shapes, Rotate3D, ScanSearch, Heart, Check, FoldVertical } from 'lucide-vue-next'
import type { Catalog } from './types'
defineProps<{ pack: Catalog }>()
</script>
<template>
  <section>
    <template v-if="pack.renderer === 'magnets'">
      <h3><Shapes /> 找零件</h3>
      <p>看材料盘里的形状和数量，找边长相同的方片和等边三角片。颜色可以换，眼睛和车轮是图案。</p>
      <h3><Rotate3D /> 看成品</h3>
      <p>转一转找背面，放大看接缝。机关下方的滑条可以演示动作。</p>
      <h3><ScanSearch /> 找落点</h3>
      <div class="legend"><span>本步新增</span><span>已经搭好</span></div>
      <p>
        找不到位置时点「逐片看」。箭头指向这片，虚线圈出它的边。左右滑动换一片，点中间的叉号回到整步。
      </p>
      <p class="tip">请家长陪同，按玩具标注的适用年龄使用。破裂或磁铁松脱的片要及时收起来。</p>
    </template>
    <template v-else>
      <h3><FoldVertical /> 看折痕</h3>
      <p>先看成品和材料。图里的蓝色虚线表示折痕，沿橙色箭头的方向折。点放大镜可以看清小角。</p>
    </template>
    <h3><Heart /> 收藏 <Check /> 完成</h3>
    <p>
      点爱心收藏。左右滑动翻步，做到最后点「完成」，回首页的「我的作品」里找它。再和孩子试试「再试一招」。
    </p>
  </section>
</template>
<style scoped>
h3 {
  display: flex;
  align-items: center;
  gap: 9px;
}
h3 svg {
  color: #2061cf;
}
</style>
