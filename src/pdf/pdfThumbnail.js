// src/pdf/pdfThumbnail.js
// ---------------------------------------------------------------------------
// Draw one page as a small IMAGE (a Blob), for thumbnails. Plain JavaScript,
// no Vue. The canvas is temporary: it is emptied as soon as the image exists,
// so a thumbnail costs only its compressed bytes afterwards.
// ---------------------------------------------------------------------------

/**
 * Longest side of the bitmap, in real pixels. A thumbnail asked for at a
 * huge size or ratio is scaled down to this, so it can never exhaust memory.
 */
export const MAX_THUMBNAIL_PIXELS = 2048

/**
 * Work out the thumbnail size for a page.
 * The page is scaled to fit INSIDE maxWidth x maxHeight (either may be
 * omitted) without changing its proportions.
 *
 * @param {{width:number,height:number}} pageSize - Page size at 100% (PDF points).
 * @param {{maxWidth?:number, maxHeight?:number, pixelRatio:number}} options
 * @returns {{ width:number, height:number, pixelWidth:number, pixelHeight:number, renderScale:number }}
 *          width/height: display size in CSS pixels. pixelWidth/pixelHeight: real bitmap size.
 */
export function computeThumbnailSize(pageSize, { maxWidth, maxHeight, pixelRatio }) {
  const fits = []
  if (maxWidth) fits.push(maxWidth / pageSize.width)
  if (maxHeight) fits.push(maxHeight / pageSize.height)
  const cssScale = Math.min(...fits)

  // Never more real pixels than MAX_THUMBNAIL_PIXELS on the longest side.
  const longestCss = Math.max(pageSize.width, pageSize.height) * cssScale
  const ratio = Math.min(pixelRatio, MAX_THUMBNAIL_PIXELS / longestCss)
  const renderScale = cssScale * ratio

  return {
    width: Math.max(1, Math.round(pageSize.width * cssScale)),
    height: Math.max(1, Math.round(pageSize.height * cssScale)),
    pixelWidth: Math.max(1, Math.round(pageSize.width * renderScale)),
    pixelHeight: Math.max(1, Math.round(pageSize.height * renderScale)),
    renderScale,
  }
}

/** canvas.toBlob() as a promise. */
function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The canvas could not be encoded.'))), type, quality)
  })
}

/**
 * Render a page into an image Blob.
 *
 * @param {import('pdfjs-dist').PDFPageProxy} page
 * @param {object} options
 * @param {number} [options.maxWidth]
 * @param {number} [options.maxHeight]
 * @param {number} options.pixelRatio
 * @param {string} options.type - 'image/png' | 'image/jpeg' | 'image/webp'
 * @param {number} [options.quality] - 0 to 1, for jpeg / webp.
 * @param {AbortSignal} [options.signal] - Aborting cancels the PDF.js render.
 * @returns {Promise<{ blob: Blob, type: string, width: number, height: number, pixelWidth: number, pixelHeight: number }>}
 *          Rejects with `signal.reason` when aborted.
 */
export async function renderPageToBlob(page, { maxWidth, maxHeight, pixelRatio, type, quality, signal }) {
  const size = computeThumbnailSize(page.getViewport({ scale: 1 }), { maxWidth, maxHeight, pixelRatio })
  const viewport = page.getViewport({ scale: size.renderScale })

  const canvas = document.createElement('canvas')
  canvas.width = size.pixelWidth
  canvas.height = size.pixelHeight

  const renderTask = page.render({ canvas, viewport })
  const cancel = () => renderTask.cancel()
  signal?.addEventListener('abort', cancel, { once: true })

  try {
    await renderTask.promise
    if (signal?.aborted) throw signal.reason
    const blob = await canvasToBlob(canvas, type, quality)
    // blob.type is what the browser REALLY produced (e.g. a browser without
    // WebP encoding falls back to PNG).
    return { blob, type: blob.type, width: size.width, height: size.height, pixelWidth: size.pixelWidth, pixelHeight: size.pixelHeight }
  } catch (error) {
    if (signal?.aborted) throw signal.reason // a cancelled render is the caller's abort, not a failure
    throw error
  } finally {
    signal?.removeEventListener('abort', cancel)
    canvas.width = 0 // free the bitmap now; only the Blob is kept
    canvas.height = 0
  }
}
