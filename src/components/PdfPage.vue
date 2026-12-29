<!--
  src/components/PdfPage.vue
  ONE page of the document on a <canvas>.

  - It takes up its final size immediately (even before it is drawn), so the
    scrollbar is right from the start.
  - It only draws itself while it is near the visible area, and frees its
    memory when scrolled far away (see usePageCanvas / useInView).
  - While Ctrl + wheel or a pinch zooms, its picture stretches; it is drawn
    sharp again a moment after (the scroll view provides WHEEL_ZOOMING_KEY).
  - It has a <slot> on top of the canvas with exactly the same size. The SVG
    annotation layer (PdfAnnotationLayer) is placed there by PdfScrollView.
-->
<script setup>
import { inject, ref } from 'vue'
import { useInView } from '../composables/useInView.js'
import { usePageCanvas, WHEEL_ZOOMING_KEY } from '../composables/usePageCanvas.js'

const props = defineProps({
  // The PDF.js document object (comes from usePdfDocument).
  pdfDocument: { type: Object, required: true },
  // 1-based page number to show.
  pageNumber: { type: Number, required: true },
  // Zoom factor (1 = 100%).
  scale: { type: Number, required: true },
  // Estimated page size at 100%, used until the real size is known.
  baseSize: { type: Object, required: true },
})

// Tell the parent if drawing this page fails: payload { error, pageNumber };
// and when it has been drawn: payload pageNumber.
const emit = defineEmits(['render-error', 'rendered'])

const rootRef = ref(null) // outer box (observed for visibility)
const canvasRef = ref(null) // the <canvas> we draw on

// true while this page is near the visible area.
const isNear = useInView(rootRef)

// Handles drawing, cancelling and memory cleanup.
const { cssSize } = usePageCanvas({
  canvasRef,
  getDocument: () => props.pdfDocument,
  getPageNumber: () => props.pageNumber,
  getBaseSize: () => props.baseSize,
  getScale: () => props.scale,
  isActive: isNear,
  isDeferred: inject(WHEEL_ZOOMING_KEY, ref(false)),
  onError: (error) => emit('render-error', { error, pageNumber: props.pageNumber }),
  onRendered: (pageNumber) => emit('rendered', pageNumber),
})
</script>

<template>
  <div
    ref="rootRef"
    class="pdfpv-page"
    :data-page-number="pageNumber"
    :style="{ width: cssSize.width + 'px', height: cssSize.height + 'px' }"
  >
    <canvas ref="canvasRef" class="pdfpv-page__canvas" />

    <!-- Overlay area, same size as the canvas. Holds the annotation and text layers. -->
    <div class="pdfpv-page__overlay">
      <slot :width="cssSize.width" :height="cssSize.height" :scale="scale" :page-number="pageNumber" />
    </div>
  </div>
</template>
