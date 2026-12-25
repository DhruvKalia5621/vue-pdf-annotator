<!--
  src/components/PdfFindLayer.vue
  The words found with Find in the PDF, on one page: a tinted box on each, and
  a ring around the current one. Clicks pass through (the annotation layer
  under it decides what a click does: see pickFoundWord in PdfPages.vue).

  The boxes are parts of the page (0 to 1), like annotations, so they follow
  the zoom without being measured again. Nothing is drawn without a search.
-->
<script setup>
import { computed, inject } from 'vue'
import { ANNOTATIONS_KEY } from '../annotations/annotationStore.js'

const props = defineProps({
  pageNumber: { type: Number, required: true },
})

const context = inject(ANNOTATIONS_KEY, null)
const EMPTY = []

/** One entry per box: { key, index, rect } (a match over two lines has two). */
const boxes = computed(() => {
  const hits = context?.findHitsByPage?.value.get(props.pageNumber) ?? EMPTY
  return hits.flatMap(({ index, rects }) => rects.map((rect, part) => ({ key: `${index}-${part}`, index, rect })))
})
const current = computed(() => context?.findCurrent?.value ?? -1)
const percent = (value) => `${value * 100}%`
</script>

<template>
  <div v-if="boxes.length" class="pdfpv-find-layer" aria-hidden="true">
    <div
      v-for="box in boxes"
      :key="box.key"
      class="pdfpv-find-hit"
      :class="{ 'is-current': box.index === current }"
      :data-find-index="box.index"
      :style="{ left: percent(box.rect.x), top: percent(box.rect.y), width: percent(box.rect.width), height: percent(box.rect.height) }"
    />
  </div>
</template>
