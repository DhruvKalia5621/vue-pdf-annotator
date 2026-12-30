<!--
  src/components/PdfScrollView.vue
  The scrolling area that shows the pages according to the LAYOUT MODE.

  Pages are grouped into ROWS:
    columns = 1  ->  [1] [2] [3] [4] [5]
    columns = 2  ->  [1 2] [3 4] [5]

  paged = false -> every row is shown, stacked, and the user scrolls.
  paged = true  -> only the row that contains `currentPage` is shown.

  Responsibilities:
   1. Show the rows, each with one <PdfPage> per page.
   2. Tell the parent how big the visible area is (needed for "fit width").
   3. Tell the parent which page is being read (continuous layouts only).
   4. Offer scrollToPage(n), and where pages are on screen, to the parent (defineExpose).
   5. Keep the reader's position steady when zoom or layout changes.
   6. With wheelZoom: Ctrl + wheel and a touchpad pinch zoom the pages (not the website),
      around the spot under the pointer. The parent applies the zoom ('zoom' event).
-->
<script setup>
import { ref, computed, provide, inject, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import PdfPage from './PdfPage.vue'
import PdfAnnotationLayer from './PdfAnnotationLayer.vue'
import PdfTextLayer from './PdfTextLayer.vue'
import PdfFindLayer from './PdfFindLayer.vue'
import { SCROLL_ROOT_KEY } from '../composables/useInView.js'
import { WHEEL_ZOOMING_KEY } from '../composables/usePageCanvas.js'
import { ANNOTATIONS_KEY } from '../annotations/annotationStore.js'
import { PAGE_GAP, WHEEL_NOTCH_MIN, WHEEL_ZOOM_SETTLE, WHEEL_ZOOM_STEP, ZOOM_MAX, ZOOM_MIN } from '../constants.js'
import { TEXT_TOOL_TYPES } from '../annotations/annotationModel.js'
import { clamp } from '../utils/clamp.js'

const props = defineProps({
  pdfDocument: { type: Object, required: true },
  totalPages: { type: Number, required: true },
  scale: { type: Number, required: true },
  baseSize: { type: Object, required: true },
  // The page being read. Used for the first scroll and, in paged layouts,
  // to decide which row is shown.
  currentPage: { type: Number, default: 1 },
  // Pages per row (1 or 2) and whether only one row is shown at a time.
  columns: { type: Number, default: 1 },
  paged: { type: Boolean, default: false },
  // Ctrl + wheel and a touchpad pinch zoom the pages ('zoom' event). false: left to the browser.
  wheelZoom: { type: Boolean, default: false },
})

const emit = defineEmits([
  'page-visible', // the user scrolled: payload = page number now being read
  'resize', //       the visible area changed: payload = { width, height }
  'render-error',
  'page-rendered',
  'zoom', //         Ctrl + wheel or a pinch: payload = the new zoom (1 = 100%)
])

const scroller = ref(null) // the scrollable <div>

// The text layers exist only while the Select text / Highlight tool is active: building
// them costs time and memory, and otherwise they would catch clicks meant
// for annotations.
const annotationContext = inject(ANNOTATIONS_KEY, null)
// The text tools work on the PDF's words: show its selectable text layer.
const isHighlighting = computed(() => TEXT_TOOL_TYPES.includes(annotationContext?.drawingType.value))

// Share the scroller with every PdfPage so they know what "visible" means.
provide(SCROLL_ROOT_KEY, scroller)
// true while the wheel zooms: the pages stretch, and are drawn sharp when it stops (usePageCanvas).
const wheelZooming = ref(false)
provide(WHEEL_ZOOMING_KEY, wheelZooming)

// Pages are created only after we know the visible size, so the first render
// already uses the right zoom (no wasted draw at the wrong zoom level).
const isMeasured = ref(false)

let resizeObserver = null
let frameId = 0 // pending animation frame of the scroll handler
let ignoreScrollUntil = 0 // time until which scroll events are our OWN jumps

// ---------------------------------------------------------------------------
// 1) Group the pages into rows
// ---------------------------------------------------------------------------

/** All rows, e.g. columns = 2, 5 pages -> [{index:0,pages:[1,2]}, {index:1,pages:[3,4]}, {index:2,pages:[5]}] */
const rows = computed(() => {
  const list = []
  for (let first = 1; first <= props.totalPages; first += props.columns) {
    const pages = []
    for (let n = first; n < first + props.columns && n <= props.totalPages; n++) pages.push(n)
    list.push({ index: list.length, pages })
  }
  return list
})

/** Index of the row that contains the current page. */
const currentRowIndex = computed(() =>
  Math.floor((clamp(props.currentPage, 1, props.totalPages) - 1) / props.columns),
)

/** Rows that are actually in the DOM: all of them, or just the current one. */
const visibleRows = computed(() =>
  props.paged ? rows.value.slice(currentRowIndex.value, currentRowIndex.value + 1) : rows.value,
)

// ---------------------------------------------------------------------------
// 2) Measure the visible area
// ---------------------------------------------------------------------------
onMounted(() => {
  resizeObserver = new ResizeObserver(([entry]) => {
    // contentRect = inner size without padding and without the scrollbar.
    const { width, height } = entry.contentRect
    emit('resize', { width, height })
    isMeasured.value = true
  })
  resizeObserver.observe(scroller.value)
  // Not passive: Ctrl + wheel must be stopped, or the browser zooms the whole website
  scroller.value.addEventListener('wheel', onWheel, { passive: false })
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  cancelAnimationFrame(frameId)
  scroller.value?.removeEventListener('wheel', onWheel)
  cancelAnimationFrame(wheelFrame)
  clearTimeout(wheelSettle)
})

// Once measured, jump to the starting page (after pages exist at the right zoom).
watch(isMeasured, async (measured) => {
  if (!measured) return
  await nextTick()
  scrollToPage(props.currentPage)
})

// ---------------------------------------------------------------------------
// 3) Helpers to find rows in the DOM
// ---------------------------------------------------------------------------

/** The row element at the "reading line" (30% down from the top of the view). */
function findRowAtReadingLine() {
  const el = scroller.value
  const rowElements = el.children // rows are direct children, in order
  if (!rowElements.length) return null

  const readingLine = el.scrollTop + el.clientHeight * 0.3
  let found = rowElements[0]
  for (let i = 0; i < rowElements.length; i++) {
    if (rowElements[i].offsetTop <= readingLine) found = rowElements[i]
    else break // rows are ordered, so we can stop early
  }

  // At the very end of a long document, the last row counts as current.
  const canScroll = el.scrollHeight > el.clientHeight + 2
  const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2
  if (canScroll && el.scrollTop > 0 && atBottom) found = rowElements[rowElements.length - 1]

  return found
}

/** The row element that contains page `pageNumber` (null if it is not rendered). */
function findRowForPage(pageNumber) {
  const rowIndex = Math.floor((pageNumber - 1) / props.columns)
  return scroller.value?.querySelector(`[data-row="${rowIndex}"]`) ?? null
}

// ---------------------------------------------------------------------------
// 4) Which page is the user reading? (continuous layouts only)
// ---------------------------------------------------------------------------

/** Scroll handler. Throttled to once per animation frame for performance. */
function onScroll() {
  if (props.paged) return // paged layouts change page with buttons, not by scrolling
  if (frameId) return
  frameId = requestAnimationFrame(() => {
    frameId = 0
    // Ignore scroll events caused by our own scrollToPage() / position restore.
    if (performance.now() < ignoreScrollUntil) return
    const row = findRowAtReadingLine()
    // The row remembers its first page in data-first-page.
    if (row) emit('page-visible', Number(row.dataset.firstPage))
  })
}

// ---------------------------------------------------------------------------
// 5) Jump to a page (called by the parent)
// ---------------------------------------------------------------------------

/** Scroll so that the row holding `pageNumber` is at the top of the view. */
function scrollToPage(pageNumber) {
  const el = scroller.value
  const row = el && findRowForPage(pageNumber)
  if (!row) return
  ignoreScrollUntil = performance.now() + 150
  const topPadding = parseFloat(getComputedStyle(el).paddingTop) || 0
  el.scrollTop = row.offsetTop - topPadding

  // Scrolled sideways on a wider page before: show this row completely, if it fits.
  const pages = [...row.querySelectorAll('.pdfpv-page')].map((page) => page.getBoundingClientRect())
  if (!pages.length) return
  const left = Math.min(...pages.map((page) => page.left))
  const right = Math.max(...pages.map((page) => page.right))
  const view = el.getBoundingClientRect()
  if (right - left <= el.clientWidth && (left < view.left || right > view.left + el.clientWidth)) {
    el.scrollLeft += (left + right) / 2 - (view.left + el.clientWidth / 2)
  }
}

// ---------------------------------------------------------------------------
// 6) Ctrl + wheel and a touchpad pinch: zoom around the pointer
// ---------------------------------------------------------------------------
// The steps are added up here, unrounded (the zoom itself is rounded to 1%, and a slow pinch
// sends steps smaller than that), and applied once per frame. Before each zoom, we note which
// spot of which page is under the pointer; after it, we scroll that spot back under it.
let wheelTarget = null // the zoom the steps add up to, while the wheel zooms
let wheelPointer = null // { x, y } of the last step
let wheelFrame = 0
let wheelSettle = 0
let pointerAnchor = null // { page, fx, fy, x, y }: for the scale watcher below

function onWheel(event) {
  if (!props.wheelZoom || !event.ctrlKey) return // a plain wheel scrolls, as always
  event.preventDefault()
  const lines = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.value.clientHeight : 1
  const pixels = event.deltaY * lines
  const factor = Math.abs(pixels) >= WHEEL_NOTCH_MIN ? WHEEL_ZOOM_STEP ** (-pixels / 100) : Math.exp(-pixels / 100)
  wheelTarget = clamp((wheelTarget ?? props.scale) * factor, ZOOM_MIN, ZOOM_MAX)
  wheelPointer = { x: event.clientX, y: event.clientY }
  wheelZooming.value = true
  clearTimeout(wheelSettle)
  wheelSettle = setTimeout(() => {
    wheelTarget = null
    wheelZooming.value = false // the pages are drawn sharp at the new zoom
  }, WHEEL_ZOOM_SETTLE)
  if (!wheelFrame) wheelFrame = requestAnimationFrame(applyWheelZoom)
}

function applyWheelZoom() {
  wheelFrame = 0
  if (wheelTarget === null || Math.round(wheelTarget * 100) / 100 === props.scale) return
  pointerAnchor = anchorAt(wheelPointer.x, wheelPointer.y)
  emit('zoom', wheelTarget)
  // Not applied after all (another zoom came first): the anchor must not move a later one
  nextTick(() => (pointerAnchor = null))
}

/** The page under (x, y), or the nearest one, and where on it (0 to 1, may be outside in a gap). */
function anchorAt(x, y) {
  const el = scroller.value
  let pageEl = el.ownerDocument.elementFromPoint(x, y)?.closest('.pdfpv-page')
  if (!pageEl || !el.contains(pageEl)) {
    // In a gap, or under a menu over the pages: the row at that height, its nearest page
    const line = el.scrollTop + (y - el.getBoundingClientRect().top)
    let row = el.children[0]
    for (const each of el.children) {
      if (each.offsetTop <= line) row = each
      else break
    }
    const pages = row ? [...row.querySelectorAll('.pdfpv-page')] : []
    const off = (page) => { const r = page.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - x) }
    pageEl = pages.sort((a, b) => off(a) - off(b))[0]
  }
  if (!pageEl) return null
  const r = pageEl.getBoundingClientRect()
  return { page: pageEl.dataset.pageNumber, fx: (x - r.left) / r.width, fy: (y - r.top) / r.height, x, y }
}

/** After a zoom: scroll so that the same spot of the page is under the pointer again. */
function keepUnderPointer({ page, fx, fy, x, y }) {
  const el = scroller.value
  const pageEl = el?.querySelector(`.pdfpv-page[data-page-number="${page}"]`)
  if (!pageEl) return
  const r = pageEl.getBoundingClientRect()
  el.scrollLeft += r.left + fx * r.width - x
  el.scrollTop += r.top + fy * r.height - y
}

// ---------------------------------------------------------------------------
// 7) Keep the reading position when zoom OR layout changes
// ---------------------------------------------------------------------------
// Rows get taller/shorter (zoom) or are regrouped (layout). Without a fix, the
// reader would suddenly be looking at a different part of the document. So:
// remember "page N, X% down", let the DOM change, then scroll back to the row
// that now contains page N.
watch(
  () => [props.scale, props.columns, props.paged],
  async () => {
    // A zoom with the wheel: the spot under the pointer stays (section 6)
    const pointer = pointerAnchor
    pointerAnchor = null
    if (pointer) {
      await nextTick()
      keepUnderPointer(pointer)
      return
    }

    const el = scroller.value
    const row = el && findRowAtReadingLine()
    if (!row) return // nothing rendered yet (first measure): nothing to keep

    // Read from the OLD DOM (this watcher runs before Vue updates it).
    const anchor = {
      page: Number(row.dataset.firstPage),
      fraction: (el.scrollTop - row.offsetTop) / (row.offsetHeight || 1),
    }

    await nextTick() // wait until the DOM has the new size / grouping

    ignoreScrollUntil = performance.now() + 150
    const newRow = findRowForPage(anchor.page)
    if (!newRow) {
      scrollToPage(props.currentPage) // that row is not shown any more
      return
    }
    el.scrollTop = newRow.offsetTop + anchor.fraction * newRow.offsetHeight
  },
  { flush: 'pre' }, // run BEFORE the DOM updates, so we measure the old layout
)

defineExpose({
  scrollToPage,
  /** The scrollable element (its box is the visible area). */
  getScrollElement: () => scroller.value,
  /** The annotation layer of a page (exactly one page in size), or null when that page is not shown. */
  getPageLayer: (pageNumber) =>
    scroller.value?.querySelector(`.pdfpv-page[data-page-number="${pageNumber}"] .pdfpv-annot-layer`) ?? null,
})
</script>

<template>
  <div ref="scroller" class="pdfpv-scroll" :class="{ 'is-paged': paged }"
    :style="{ '--pdfpv-page-gap': PAGE_GAP + 'px' }" tabindex="0" role="region" aria-label="Document pages"
    @scroll.passive="onScroll">
    <template v-if="isMeasured">
      <!-- One row element per row; each holds 1 or 2 pages -->
      <div v-for="row in visibleRows" :key="row.index" class="pdfpv-row" :data-row="row.index"
        :data-first-page="row.pages[0]">
        <PdfPage v-for="n in row.pages" :key="n" v-slot="page" :pdf-document="pdfDocument" :page-number="n"
          :scale="scale" :base-size="baseSize" @render-error="emit('render-error', $event)" @rendered="emit('page-rendered', $event)">
          <!-- The transparent layer on top of this page (shows + draws annotations) -->
          <PdfAnnotationLayer :page-number="n" :width="page.width" :height="page.height" :scale="page.scale" />
          <!-- The words found with Find in the PDF (clicks pass through) -->
          <PdfFindLayer :page-number="n" />
          <!-- The PDF's selectable text, only while highlighting text (above, so words catch the pointer) -->
          <PdfTextLayer v-if="isHighlighting" :pdf-document="pdfDocument" :page-number="n" :scale="page.scale" />
        </PdfPage>
      </div>
    </template>
  </div>
</template>