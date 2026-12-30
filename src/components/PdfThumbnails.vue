<!--
  src/components/PdfThumbnails.vue
  BUILDING BLOCK: a scrolling column of page previews. Clicking one goes to
  that page; the page being read is highlighted and kept in view.

    <PdfThumbnails :annotator="annotator" style="width: 180px; height: 600px" />

  It scrolls by itself, so give it (or its parent) a height.
  Previews show the PDF only, never the annotations.

  Props:   annotator, theme, width (image width in px, default 132)
  Event:   select(pageNumber), after the instance went to that page
-->
<script setup>
import { nextTick, provide, ref, watch } from 'vue'
import PdfThumbnail from './PdfThumbnail.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator } from '../core/context.js'
import { SCROLL_ROOT_KEY } from '../composables/useInView.js'
import { scrollIntoContainer } from '../utils/scroll.js'
import { THUMBNAIL_WIDTH } from '../constants.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
  width: { type: Number, default: THUMBNAIL_WIDTH },
})

const emit = defineEmits(['select'])

const annotator = useAnnotator(props.annotator, '<PdfThumbnails>')
const internal = annotator[INTERNAL]
const state = annotator.state
const themeAttrs = useBlockTheme(props)
const { pdfDocument, baseSize } = internal

// This box is the scroll area the thumbnails watch to know when to render.
const rootRef = ref(null)
provide(SCROLL_ROOT_KEY, rootRef)

// A new document gets fresh thumbnails (old images were revoked with it).
const documentKey = ref(0)
watch(pdfDocument, () => documentKey.value++)

function select(pageNumber) {
  internal.act('user', () => annotator.goToPage(pageNumber))
  emit('select', pageNumber)
}

// Keep the current page's thumbnail visible while the user reads.
watch(
  () => state.currentPage,
  async (page) => {
    await nextTick()
    const thumb = rootRef.value?.querySelector(`[data-thumb="${page}"]`)
    if (thumb) scrollIntoContainer(rootRef.value, thumb)
  },
)
</script>

<template>
  <div ref="rootRef" class="pdfpv-thumbs-panel" v-bind="themeAttrs" role="group" aria-label="Page thumbnails">
    <div v-if="pdfDocument" :key="documentKey" class="pdfpv-thumbs">
      <PdfThumbnail
        v-for="n in state.totalPages"
        :key="n"
        :annotator="annotator"
        :page-number="n"
        :width="width"
        :base-size="baseSize"
        :active="n === state.currentPage"
        @select="select"
      />
    </div>
  </div>
</template>
