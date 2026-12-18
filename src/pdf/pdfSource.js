// src/pdf/pdfSource.js
// ---------------------------------------------------------------------------
// WHAT can be opened. `src` (and load()) accept any of these:
//
//   '/file.pdf', 'https://...', new URL(...)        a URL
//   file  (from <input type="file"> or a drop)      a File / Blob
//   new Uint8Array(...), arrayBuffer, any typed array   the bytes of a PDF
//   { url, httpHeaders?, withCredentials? }         a URL that needs headers/cookies
//   { data }                                        bytes, PDF.js style
//   '' / null / undefined                           nothing (close the document)
//
// normalizeSource() turns any of them into ONE shape the loader understands:
//   { kind, label, getParams() }
//     kind        'none' | 'url' | 'file' | 'data'
//     label       what to SHOW for it (state.src, the document-loading event):
//                 the URL, the file name, or '(data, 245 KB)'. Never headers or bytes.
//     getParams() -> Promise<params for pdfjs getDocument()>
//
// BYTES ARE COPIED. PDF.js moves ("transfers") the bytes it receives to its
// worker, which leaves the sender's array EMPTY. So we copy once when the
// source is given (later changes to the caller's array do not matter), and
// hand PDF.js a fresh copy for every load (so a reload, e.g. after a worker
// change, still has the data). The caller's array is never emptied.
//
// This file knows nothing about Vue.
// ---------------------------------------------------------------------------
import { PdfAnnotatorError } from '../core/errors.js'

const NONE = Object.freeze({ kind: 'none', label: '', getParams: async () => null })

const isPlainObject = (value) => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
const isBlob = (value) => typeof Blob !== 'undefined' && value instanceof Blob
const isUrlObject = (value) => typeof URL !== 'undefined' && value instanceof URL

/** '245 KB', '1.4 MB' */
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const invalid = (message) => new PdfAnnotatorError('invalid-options', message)

/** A private copy of any byte container, or throws when it is empty / not bytes. */
function copyBytes(value) {
  let view
  if (value instanceof ArrayBuffer) view = new Uint8Array(value)
  else if (ArrayBuffer.isView(value)) view = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
  else throw invalid('`data` must be a Uint8Array, an ArrayBuffer or another typed array.')
  // An array that PDF.js (or anything else) already transferred has length 0 too.
  if (view.byteLength === 0) throw invalid('The PDF data is empty.')
  return view.slice() // .slice() = a real copy, not a second view on the same memory
}

function dataSource(value) {
  const bytes = copyBytes(value)
  return {
    kind: 'data',
    label: `(data, ${formatSize(bytes.byteLength)})`,
    // A fresh copy each time: PDF.js empties what it receives.
    getParams: async () => ({ data: bytes.slice() }),
  }
}

function urlSource(value, { httpHeaders, withCredentials } = {}) {
  const url = isUrlObject(value) ? value.href : typeof value === 'string' ? value.trim() : null
  if (url === null) throw invalid('`url` must be a string or a URL object.')
  if (!url) return NONE

  const params = { url }
  if (httpHeaders !== undefined) {
    if (!isPlainObject(httpHeaders) || Object.values(httpHeaders).some((header) => typeof header !== 'string')) {
      throw invalid('`httpHeaders` must be an object of strings, e.g. { Authorization: "Bearer ..." }.')
    }
    params.httpHeaders = { ...httpHeaders }
  }
  if (withCredentials !== undefined) {
    if (typeof withCredentials !== 'boolean') throw invalid('`withCredentials` must be true or false.')
    params.withCredentials = withCredentials
  }
  return { kind: 'url', label: url, getParams: async () => ({ ...params }) }
}

function fileSource(blob) {
  if (blob.size === 0) throw invalid('The PDF file is empty.')
  return {
    kind: 'file',
    label: typeof blob.name === 'string' && blob.name ? blob.name : `(file, ${formatSize(blob.size)})`,
    // Read when loading (not before), so picking a big file stays instant.
    getParams: async () => ({ data: new Uint8Array(await blob.arrayBuffer()) }),
  }
}

/**
 * Turn any accepted `src` into { kind, label, getParams }.
 * @param {unknown} input
 * @throws {PdfAnnotatorError} code 'invalid-options' for anything else.
 */
export function normalizeSource(input) {
  if (input === undefined || input === null || input === '') return NONE
  if (typeof input === 'string' || isUrlObject(input)) return urlSource(input)
  if (isBlob(input)) return fileSource(input)
  if (input instanceof ArrayBuffer || ArrayBuffer.isView(input)) return dataSource(input)

  if (isPlainObject(input)) {
    const hasUrl = input.url !== undefined && input.url !== null
    const hasData = input.data !== undefined && input.data !== null
    if (hasUrl === hasData) throw invalid('Give either `url` or `data` (exactly one) in the source object.')
    const unknown = Object.keys(input).filter((key) => !['url', 'data', 'httpHeaders', 'withCredentials'].includes(key))
    if (unknown.length) {
      console.warn(`[vue-pdf-annotator] Unknown source option(s) ignored: ${unknown.join(', ')}.`)
    }
    if (hasData) {
      if (isBlob(input.data)) return fileSource(input.data)
      return dataSource(input.data)
    }
    return urlSource(input.url, input)
  }

  throw invalid(
    'Unsupported PDF source. Use a URL, a File/Blob, a Uint8Array/ArrayBuffer, or { url, httpHeaders, withCredentials }.',
  )
}

/**
 * Do two `src` values mean the SAME document? Used by <PdfAnnotatorViewer> so a
 * template like :src="{ url, httpHeaders }" (a new object on every render)
 * does not reload the PDF each time. Bytes and files compare by identity.
 */
export function isSameSource(a, b) {
  if (a === b) return true
  const key = (value) => {
    if (value === undefined || value === null || value === '') return ''
    if (typeof value === 'string') return `url:${value.trim()}`
    if (isUrlObject(value)) return `url:${value.href}`
    if (isPlainObject(value) && value.url != null && value.data == null) {
      const url = isUrlObject(value.url) ? value.url.href : String(value.url).trim()
      return `url:${url}|${JSON.stringify(value.httpHeaders ?? null)}|${value.withCredentials ?? ''}`
    }
    if (isPlainObject(value) && value.data != null) return value.data // identity of the bytes / file
    return value // File, Blob, typed array: identity
  }
  return key(a) === key(b)
}
