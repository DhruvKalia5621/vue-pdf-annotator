<!--
  src/components/PdfSinglePageView.vue
  ONE page, fitted to its box: what renderPage() shows. <PdfPages> uses it
  instead of the scrolling PdfScrollView when renderPage() mounted it.

    fit 'page'    the whole page inside the box (the default)
    fit 'width'   as wide as the box; a taller page scrolls inside it
    fit 1.5       a size of its own (1 = 100%)
    autoHeight    the box has no height of its own: the page at the box's
                  width, and the box grows to the page's height

  It has its own page and size: it never tells the annotator which page is
  read, nor how big the visible area is (that drives the zoom of the scrolling
  pages), and goToPage() does not reach it. It offers the same methods as
  PdfScrollView (getScrollElement, getPageLayer), so the menus can sit next
  to what is on it.
-->
<script setup>
import { computed, inject, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import PdfPage from './PdfPage.vue'
import PdfAnnotationLayer from './PdfAnnotationLayer.vue'
import PdfTextLayer from './PdfTextLayer.vue'
import PdfFindLayer from './PdfFindLayer.vue'
import { SCROLL_ROOT_KEY } from '../composables/useInView.js'
import { ANNOTATIONS_KEY } from '../annotations/annotationStore.js'
import { TEXT_TOOL_TYPES } from '../annotations/annotationModel.js'

const props = defineProps({
  pdfDocument: { type: Object, required: true },
  pageNumber: { type: Number, required: true },
  // 'page' | 'width' | a number (1 = 100%)
  fit: { type: [String, Number], default: 'page' },
  autoHeight: { type: Boolean, default: false },
  // Page 1's size at 100%: until this page's own size is known.
  baseSize: { type: Object, required: true },
})

const emit = defineEmits(['render-error', 'page-rendered'])

const MIN_SCALE = 0.05 // a page in a very small box is still drawn

const scroller = ref(null)
provide(SCROLL_ROOT_KEY, scroller)

// The text tools work on the PDF's words: show its selectable text layer (as PdfScrollView does).
const annotationContext = inject(ANNOTATIONS_KEY, null)
const isHighlighting = computed(() => TEXT_TOOL_TYPES.includes(annotationContext?.drawingType.value))

// ----- The room in the box (without its padding and scrollbar) -----
const room = shallowRef(null)
let observer = null
onMounted(() => {
  if (typeof ResizeObserver !== 'function') {
    room.value = { width: scroller.value.clientWidth, height: scroller.value.clientHeight } // very old browsers: measured once
    return
  }
  observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect
    if (room.value?.width !== width || room.value?.height !== height) room.value = { width, height }
  })
  observer.observe(scroller.value)
})
onBeforeUnmount(() => observer?.disconnect())

// ----- This page's own size at 100% (pages of one PDF may differ, and some are turned) -----
const pageSize = shallowRef(null)
let sizeRequest = 0
watch(
  () => [props.pdfDocument, props.pageNumber],
  async ([pdfDocument, pageNumber]) => {
    const request = ++sizeRequest
    try {
      const page = await pdfDocument.getPage(pageNumber)
      if (request !== sizeRequest) return // another page was asked for meanwhile
      const { width, height } = page.getViewport({ scale: 1 })
      pageSize.value = { width, height }
    } catch (error) {
      if (request !== sizeRequest) return
      pageSize.value = { ...props.baseSize } // PdfPage reports the error when it tries to draw
    }
  },
  { immediate: true },
)

const mode = computed(() => (typeof props.fit === 'number' ? 'number' : props.autoHeight ? 'width' : props.fit))

/** The zoom that fits the page to the box, or null while a size is not known yet. */
const scale = computed(() => {
  if (typeof props.fit === 'number') return props.fit
  const size = pageSize.value
  const box = room.value
  if (!size || !box || !box.width) return null
  const byWidth = box.width / size.width
  const value = mode.value === 'width' ? byWidth : Math.min(byWidth, box.height / size.height)
  return Math.max(MIN_SCALE, value)
})

defineExpose({
  /** The box the page is in (its edges are the visible area). */
  getScrollElement: () => scroller.value,
  /** The annotation layer of the page, or null for any other page. */
  getPageLayer: (pageNumber) =>
    pageNumber === props.pageNumber ? (scroller.value?.querySelector('.pdfpv-page .pdfpv-annot-layer') ?? null) : null,
  /** The scrolling pages' way to show a page: here there is only one, so back to its top. */
  scrollToPage: () => scroller.value?.scrollTo?.({ top: 0 }),
})
</script>

<template>
  <div
    ref="scroller"
    class="pdfpv-scroll pdfpv-scroll--single"
    :class="{ 'is-auto-height': autoHeight }"
    :data-fit="mode"
    tabindex="0"
    role="region"
    aria-label="Document page"
  >
    <div v-if="scale && pageSize" class="pdfpv-row" data-row="0" :data-first-page="pageNumber">
      <PdfPage
        :key="pageNumber"
        v-slot="page"
        :pdf-document="pdfDocument"
        :page-number="pageNumber"
        :scale="scale"
        :base-size="pageSize"
        @render-error="emit('render-error', $event)"
        @rendered="emit('page-rendered', $event)"
      >
        <PdfAnnotationLayer :page-number="pageNumber" :width="page.width" :height="page.height" :scale="page.scale" />
        <PdfFindLayer :page-number="pageNumber" />
        <PdfTextLayer v-if="isHighlighting" :pdf-document="pdfDocument" :page-number="pageNumber" :scale="page.scale" />
      </PdfPage>
    </div>
  </div>
</template>
