<!--
  src/components/PdfOutline.vue
  BUILDING BLOCK: the document's table of contents (its "bookmarks").
  Clicking an entry goes to its page.

    <PdfOutline :annotator="annotator" style="height: 400px" />

  It scrolls by itself, so give it (or its parent) a height.

  Props:   annotator, theme
  Event:   select(pageNumber), after the instance went to that page
-->
<script setup>
import PdfOutlineItem from './PdfOutlineItem.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator } from '../core/context.js'
import { useOutline } from '../composables/useOutline.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
})

const emit = defineEmits(['select'])

const annotator = useAnnotator(props.annotator, '<PdfOutline>')
const internal = annotator[INTERNAL]
const themeAttrs = useBlockTheme(props)

const { outline, isLoading } = useOutline(internal.pdfDocument)

function select(pageNumber) {
  internal.act('user', () => annotator.goToPage(pageNumber))
  emit('select', pageNumber)
}
</script>

<template>
  <div class="pdfpv-outline-panel" v-bind="themeAttrs" role="group" aria-label="Document outline">
    <p v-if="isLoading" class="pdfpv-sidebar__note">Loading outline…</p>
    <p v-else-if="!outline.length" class="pdfpv-sidebar__note">This document has no outline.</p>
    <ul v-else class="pdfpv-outline__list pdfpv-outline__list--root">
      <PdfOutlineItem v-for="(item, index) in outline" :key="index" :item="item" @select="select" />
    </ul>
  </div>
</template>
