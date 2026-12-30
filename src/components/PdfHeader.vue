<!--
  src/components/PdfHeader.vue
  The top bar: panel toggles, the title and a slot for the developer's own
  buttons (Save, Export, ...). Presentational only: it holds no state.
-->
<script setup>
import PdfIcon from './PdfIcon.vue'

defineProps({
  // Text shown as the document title.
  title: { type: String, default: '' },
  // Whether the left / right panels are currently open (for the toggle buttons).
  sidebarOpen: { type: Boolean, default: false },
  annotationsOpen: { type: Boolean, default: false },
  // Number shown as a badge on the annotations button.
  annotationCount: { type: Number, default: 0 },
  // What the right panel shows, for the button's name: 'annotations' or 'comments'.
  panelName: { type: String, default: 'annotations' },
  // The number of pages, shown after the title ("5 pages"); 0 = not shown.
  pageCount: { type: Number, default: 0 },
})

defineEmits(['toggle-sidebar', 'toggle-annotations'])
</script>

<template>
  <header class="pdfpv-header">
    <button
      type="button"
      class="pdfpv-iconbtn"
      title="Toggle thumbnails and outline"
      aria-label="Toggle thumbnails and outline"
      :aria-pressed="sidebarOpen"
      @click="$emit('toggle-sidebar')"
    >
      <PdfIcon name="panel-left" />
    </button>

    <div class="pdfpv-header__name">
      <h2 class="pdfpv-header__title" :title="title">{{ title }}</h2>
      <span v-if="pageCount" class="pdfpv-header__meta">{{ pageCount === 1 ? '1 page' : `${pageCount} pages` }}</span>
    </div>

    <!-- Developers can put their own buttons here: <template #header-actions> -->
    <div class="pdfpv-header__actions">
      <slot name="actions" />
    </div>

    <button
      type="button"
      class="pdfpv-iconbtn"
      :class="{ 'has-count': annotationCount > 0 }"
      :title="`Toggle ${panelName} panel`"
      :aria-label="annotationCount > 0 ? `Toggle ${panelName} panel, ${annotationCount}` : `Toggle ${panelName} panel`"
      :aria-pressed="annotationsOpen"
      @click="$emit('toggle-annotations')"
    >
      <PdfIcon name="panel-right" />
      <span v-if="annotationCount > 0" class="pdfpv-badge">{{ annotationCount }}</span>
    </button>
  </header>
</template>
