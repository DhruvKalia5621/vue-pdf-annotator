// src/core/thumbnails.js
// ---------------------------------------------------------------------------
// The THUMBNAIL SERVICE behind annotator.renderThumbnail() and
// annotator.createThumbnailUrl(). Plain JavaScript, no Vue.
//
// What it adds around src/pdf/pdfThumbnail.js:
//
//   cache        Asking twice for the same page + size returns the stored
//                result (same Blob) instead of drawing again. Limited size;
//                the least recently used entries are dropped first.
//   queue        At most CONCURRENCY pages render at the same time, so asking
//                for 300 thumbnails at once never floods the PDF.js worker.
//                A request aborted while still waiting never renders at all.
//   cancelling   Your AbortSignal cancels one request. Replacing the document
//                or destroying the instance cancels ALL of them
//                ('document-changed' / 'destroyed').
//   managed URLs createThumbnailUrl() returns an object URL that is revoked
//                automatically when the document is replaced or the instance
//                is destroyed (or earlier, by calling its revoke()).
// ---------------------------------------------------------------------------
import { renderPageToBlob } from '../pdf/pdfThumbnail.js'
import { THUMBNAIL_WIDTH } from '../constants.js'
import { PdfAnnotatorError } from './errors.js'

/** Pages rendered at the same time. */
const CONCURRENCY = 2

/** Finished thumbnails kept in memory (per document). */
const CACHE_SIZE = 100

const TYPES = ['image/png', 'image/jpeg', 'image/webp']

/** One signal that aborts when ANY of the given signals aborts. */
function anySignal(signals) {
  const list = signals.filter(Boolean)
  if (typeof AbortSignal.any === 'function') return AbortSignal.any(list)
  // Fallback for older browsers.
  const controller = new AbortController()
  for (const signal of list) {
    if (signal.aborted) {
      controller.abort(signal.reason)
      break
    }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true })
  }
  return controller.signal
}

const isPositive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0

/**
 * Check and complete the options. Throws PdfAnnotatorError('invalid-options').
 * @returns {{ pageNumber:number, maxWidth?:number, maxHeight?:number, pixelRatio:number, type:string, quality?:number, signal?:AbortSignal }}
 */
function normalizeOptions(options) {
  if (options === null || typeof options !== 'object') {
    throw new PdfAnnotatorError('invalid-options', 'renderThumbnail() expects an options object: { pageNumber, maxWidth }.')
  }
  const { pageNumber, maxWidth, maxHeight, pixelRatio, type = 'image/png', quality, signal } = options
  const invalid = (message) => new PdfAnnotatorError('invalid-options', message)

  if (maxWidth !== undefined && !isPositive(maxWidth)) throw invalid('maxWidth must be a positive number.')
  if (maxHeight !== undefined && !isPositive(maxHeight)) throw invalid('maxHeight must be a positive number.')
  if (pixelRatio !== undefined && !isPositive(pixelRatio)) throw invalid('pixelRatio must be a positive number.')
  if (!TYPES.includes(type)) throw invalid(`type must be one of: ${TYPES.join(', ')}.`)
  if (quality !== undefined && !(typeof quality === 'number' && quality >= 0 && quality <= 1)) {
    throw invalid('quality must be a number from 0 to 1.')
  }
  if (signal !== undefined && !(signal instanceof AbortSignal)) throw invalid('signal must be an AbortSignal.')

  const screenRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return {
    pageNumber,
    // No size given at all: the same width as the built-in sidebar thumbnails.
    maxWidth: maxWidth ?? (maxHeight === undefined ? THUMBNAIL_WIDTH : undefined),
    maxHeight,
    // Default: sharp on Retina screens, but never above 2x (thumbnails are small).
    pixelRatio: pixelRatio ?? Math.min(screenRatio, 2),
    type,
    quality: type === 'image/png' ? undefined : (quality ?? 0.85),
    signal,
  }
}

/**
 * @param {object} deps
 * @param {() => import('pdfjs-dist').PDFDocumentProxy|null} deps.getDocument - The open document, or null.
 */
export function createThumbnailService({ getDocument }) {
  let generation = 0 // grows each time the document changes; old work notices it
  let documentController = new AbortController() // aborts everything for the current document
  let disposed = false

  const cache = new Map() // key -> thumbnail (Map keeps insertion order = LRU order)
  const managedUrls = new Set() // handles from createThumbnailUrl()
  const queue = [] // waiting jobs: { task, signal, resolve, reject, onAbort }
  let running = 0

  // ----- Queue -----

  /** Run `task` when a slot is free. Rejects early if `signal` aborts while waiting. */
  function schedule(task, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(signal.reason)
        return
      }
      const job = { task, signal, resolve, reject }
      job.onAbort = () => {
        const index = queue.indexOf(job)
        if (index >= 0) {
          queue.splice(index, 1)
          reject(signal.reason)
        }
      }
      signal.addEventListener('abort', job.onAbort, { once: true })
      queue.push(job)
      pump()
    })
  }

  function pump() {
    while (running < CONCURRENCY && queue.length) {
      const job = queue.shift()
      job.signal.removeEventListener('abort', job.onAbort)
      running++
      Promise.resolve()
        .then(job.task)
        .then(job.resolve, job.reject)
        .finally(() => {
          running--
          pump()
        })
    }
  }

  // ----- Cache -----

  const cacheKey = (o) => [o.pageNumber, o.maxWidth ?? '', o.maxHeight ?? '', o.pixelRatio, o.type, o.quality ?? ''].join('|')

  function remember(key, thumbnail) {
    cache.set(key, thumbnail)
    while (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value) // drop the oldest
  }

  // ----- Public operations -----

  /**
   * Render a page as an image.
   * @returns {Promise<{ pageNumber, blob, type, width, height, pixelWidth, pixelHeight }>}
   */
  async function renderThumbnail(options) {
    if (disposed) throw new PdfAnnotatorError('destroyed')
    const opts = normalizeOptions(options)

    const pdfDocument = getDocument()
    if (!pdfDocument) throw new PdfAnnotatorError('no-document')
    if (!Number.isInteger(opts.pageNumber) || opts.pageNumber < 1 || opts.pageNumber > pdfDocument.numPages) {
      throw new PdfAnnotatorError(
        'invalid-page',
        `pageNumber must be an integer from 1 to ${pdfDocument.numPages} (got ${String(opts.pageNumber)}).`,
      )
    }
    if (opts.signal?.aborted) throw opts.signal.reason

    const key = cacheKey(opts)
    const cached = cache.get(key)
    if (cached) {
      cache.delete(key) // move to the "recently used" end
      cache.set(key, cached)
      return { ...cached }
    }

    const myGeneration = generation
    const signal = anySignal([opts.signal, documentController.signal])

    let result
    try {
      result = await schedule(async () => {
        const page = await pdfDocument.getPage(opts.pageNumber)
        if (signal.aborted) throw signal.reason
        return renderPageToBlob(page, { ...opts, signal })
      }, signal)
    } catch (error) {
      if (signal.aborted) throw signal.reason
      throw new PdfAnnotatorError('render-failed', `Page ${opts.pageNumber} could not be drawn.`, { cause: error })
    }

    // The document changed after the render finished: do not cache or return a stale image.
    if (myGeneration !== generation) throw new PdfAnnotatorError(disposed ? 'destroyed' : 'document-changed')

    const thumbnail = Object.freeze({ pageNumber: opts.pageNumber, ...result })
    remember(key, thumbnail)
    return { ...thumbnail }
  }

  /**
   * Like renderThumbnail(), plus a ready-to-use object URL that is revoked
   * automatically when the document is replaced or the instance is destroyed.
   * Call `revoke()` yourself when the image leaves your UI earlier than that.
   */
  async function createThumbnailUrl(options) {
    const myGeneration = generation
    const thumbnail = await renderThumbnail(options)
    if (myGeneration !== generation) throw new PdfAnnotatorError(disposed ? 'destroyed' : 'document-changed')

    const url = URL.createObjectURL(thumbnail.blob)
    let revoked = false
    const handle = {
      ...thumbnail,
      url,
      /** Free the URL now. Safe to call more than once. */
      revoke() {
        if (revoked) return
        revoked = true
        URL.revokeObjectURL(url)
        managedUrls.delete(handle)
      },
    }
    managedUrls.add(handle)
    return handle
  }

  /** Forget everything that belongs to the current document. */
  function invalidate(code) {
    generation++
    documentController.abort(new PdfAnnotatorError(code))
    documentController = new AbortController()
    cache.clear()
    for (const handle of [...managedUrls]) handle.revoke()
  }

  return {
    renderThumbnail,
    createThumbnailUrl,
    /** The document was replaced or closed. */
    onDocumentChange: () => invalidate('document-changed'),
    /** The instance is being destroyed. */
    dispose() {
      if (disposed) return
      disposed = true
      invalidate('destroyed')
    },
  }
}
