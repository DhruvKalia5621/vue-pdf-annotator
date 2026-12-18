// src/pdf/pdfRenderer.js
// ---------------------------------------------------------------------------
// Everything about DRAWING one PDF page onto a <canvas> lives here.
// Plain JavaScript, no Vue. Components never call PDF.js drawing directly.
// ---------------------------------------------------------------------------

/**
 * Draw a page onto a canvas. Sharp on high-density (Retina) screens.
 *
 * HOW the sharpness works: a Retina screen packs e.g. 2x2 real pixels into
 * one CSS pixel. So we make the canvas BITMAP bigger (width * ratio) but show
 * it at the normal CSS size (style.width). Then we tell PDF.js to scale its
 * drawing by the same ratio using `transform`.
 *
 * @param {import('pdfjs-dist').PDFPageProxy} page - Page to draw.
 * @param {HTMLCanvasElement} canvas - Canvas to draw on.
 * @param {number} scale - Zoom factor (1 = 100%).
 * @returns {{ promise: Promise<void>, cancel: () => void }}
 *          `cancel` stops a render that is still running.
 */
export function renderPageToCanvas(page, canvas, scale) {
  const viewport = page.getViewport({ scale })
  const ratio = window.devicePixelRatio || 1

  // Real bitmap size (in device pixels).
  canvas.width = Math.floor(viewport.width * ratio)
  canvas.height = Math.floor(viewport.height * ratio)

  // Visible size (in CSS pixels).
  canvas.style.width = `${Math.floor(viewport.width)}px`
  canvas.style.height = `${Math.floor(viewport.height)}px`

  // Start the render. PDF.js returns a "render task" we can cancel.
  const renderTask = page.render({
    canvas,
    viewport,
    // Scale the drawing up to match the larger bitmap (see HOW above).
    transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
  })

  return {
    promise: renderTask.promise,
    cancel: () => renderTask.cancel(),
  }
}
