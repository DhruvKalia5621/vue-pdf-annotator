<!--
  src/components/PdfOutlineItem.vue
  One row of the outline tree. It renders ITSELF for its children
  (a "recursive component"), so any depth of nesting works.
  A component can refer to itself by its file name: <PdfOutlineItem />.
-->
<script setup>
import { ref } from 'vue'

const props = defineProps({
  // { title, pageNumber, items } (see pdf/pdfOutline.js)
  item: { type: Object, required: true },
  // Nesting level, used for indentation.
  depth: { type: Number, default: 0 },
})

defineEmits(['select'])

// Top-level sections start open, deeper ones start closed.
const expanded = ref(props.depth < 1)
</script>

<template>
  <li class="pdfpv-outline__item">
    <div class="pdfpv-outline__row" :style="{ paddingLeft: depth * 14 + 'px' }">
      <!-- Arrow to open/close children (only if there are any) -->
      <button
        v-if="item.items.length"
        type="button"
        class="pdfpv-outline__toggle"
        :class="{ 'is-open': expanded }"
        :aria-expanded="expanded"
        aria-label="Toggle section"
        @click="expanded = !expanded"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      <span v-else class="pdfpv-outline__spacer" />

      <button
        type="button"
        class="pdfpv-outline__link"
        :disabled="!item.pageNumber"
        @click="$emit('select', item.pageNumber)"
      >
        <span class="pdfpv-outline__title">{{ item.title }}</span>
        <span v-if="item.pageNumber" class="pdfpv-outline__page">{{ item.pageNumber }}</span>
      </button>
    </div>

    <!-- Children: the component calls itself -->
    <ul v-if="item.items.length && expanded" class="pdfpv-outline__list">
      <PdfOutlineItem
        v-for="(child, index) in item.items"
        :key="index"
        :item="child"
        :depth="depth + 1"
        @select="$emit('select', $event)"
      />
    </ul>
  </li>
</template>
