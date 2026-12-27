// src/composables/usePageCanvas.js
// ---------------------------------------------------------------------------
// The shared "draw a PDF page on a canvas" behaviour, used by BOTH the big
// pages (PdfPage) and the sidebar thumbnails (PdfThumbnail). Writing it once
// means no duplicated render/cancel/cleanup code.
//
// What it does:
//   - waits until the page is near the screen (`isActive`)
//   - gets the page from PDF.js and renders it
//   - cancels outdated renders (user zoomed / scrolled away)
//   - releases the memory again when the page goes far off-screen
// ---------------------------------------------------------------------------
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { renderPageToCanvas } from '../pdf/pdfRenderer.js'

/**
 * All inputs are getter FUNCTIONS (not values) so they stay reactive.
 *
 * @param {object} options
 * @param {import('vue').Ref<HTMLCanvasElement|null>} options.canvasRef
 * @param {() => import('pdfjs-dist').PDFDocumentProxy} options.getDocument
 * @param {() => number} options.getPageNumber - 1-based.
 * @param {() => {width:number,height:number}} options.getBaseSize - Estimated page size at 100%.
 * @param {(sizeAt100: {width:number,height:number}) => number} options.getScale
 *        Decides the zoom. Receives the page's real size at 100%, so a
 *        thumbnail can say "make this exactly 132px wide".
 * @param {import('vue').Ref<boolean>} options.isActive - Render only while true.
 * @param {(error: unknown) => void} [options.onError]
 * @returns {{ cssSize: import('vue').ComputedRef<{width:number,height:number}> }}
 */
export function usePageCanvas({
  canvasRef,
  getDocument,
  getPageNumber,
  getBaseSize,
  getScale,
  isActive,
  onError,
  onRendered,
}) {
  // Real page size at 100% zoom. Null until the page has been loaded once.
  const sizeAt100 = ref(null)

  const scale = computed(() => getScale(sizeAt100.value ?? getBaseSize()))

  // Size of the box on screen (CSS pixels). Available BEFORE the page is
  // drawn, so unrendered pages already take the right amount of space.
  const cssSize = computed(() => {
    const size = sizeAt100.value ?? getBaseSize()
    return {
      width: Math.floor(size.width * scale.value),
      height: Math.floor(size.height * scale.value),
    }
  })

  // ----- Bookkeeping so old work can never overwrite newer work -----
  let renderCounter = 0 // grows with every request; old requests notice they are outdated
  let activeRender = null // the render running right now ({ promise, cancel })
  let heldPage = null // PDF.js page object we currently hold
  let rendered = null // what is drawn on the canvas right now
  let lastDocument = null

  function cancelActiveRender() {
    activeRender?.cancel()
    activeRender = null
  }

  /** Stop everything and free the memory this page uses. */
  function release() {
    renderCounter++
    cancelActiveRender()
    rendered = null
    if (heldPage) {
      heldPage.cleanup()
      heldPage = null
    }
    const canvas = canvasRef.value
    if (canvas) {
      canvas.width = 0 // shrinking the bitmap frees its memory
      canvas.height = 0
      // ...and its size on the screen goes too. Kept, it would stay the size of an older zoom:
      // after zooming out, wider than its page, and the pages would scroll sideways.
      canvas.style.width = ''
      canvas.style.height = ''
    }
  }

  /** Draw the page (the heavy part). */
  async function render() {
    const pdfDocument = getDocument()
    const pageNumber = getPageNumber()
    const myRenderId = ++renderCounter
    cancelActiveRender()

    try {
      const page = await pdfDocument.getPage(pageNumber)
      if (myRenderId !== renderCounter || !canvasRef.value) return // outdated

      if (heldPage && heldPage !== page) heldPage.cleanup()
      heldPage = page

      // Learn the REAL page size (pages in one PDF may differ in size).
      const viewport = page.getViewport({ scale: 1 })
      sizeAt100.value = { width: viewport.width, height: viewport.height }

      const finalScale = getScale(sizeAt100.value)
      activeRender = renderPageToCanvas(page, canvasRef.value, finalScale)
      rendered = { pdfDocument, pageNumber, scale: finalScale }
      await activeRender.promise
      if (myRenderId === renderCounter) onRendered?.(pageNumber)
    } catch (error) {
      // Cancelling on purpose is NORMAL (user zoomed fast): not an error.
      if (error?.name === 'RenderingCancelledException') return
      rendered = null
      onError?.(error)
    }
  }

  // Decide what to do whenever something relevant changes.
  watch(
    () => [getDocument(), getPageNumber(), scale.value, isActive.value],
    ([pdfDocument, pageNumber, currentScale, active]) => {
      if (!pdfDocument || !active) {
        release() // far away or no document: free memory
        return
      }
      if (pdfDocument !== lastDocument) {
        lastDocument = pdfDocument
        sizeAt100.value = null // a new document: forget the old page size
      }
      const alreadyDrawn =
        rendered &&
        rendered.pdfDocument === pdfDocument &&
        rendered.pageNumber === pageNumber &&
        rendered.scale === currentScale
      if (!alreadyDrawn) render()
    },
    { flush: 'post' }, // run after the DOM updated, so the canvas exists
  )

  onBeforeUnmount(release)

  return { cssSize }
}
