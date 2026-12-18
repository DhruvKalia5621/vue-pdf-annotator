// src/pdf/pdfWorker.js
// ---------------------------------------------------------------------------
// PDF.js does the heavy PDF parsing inside a "Web Worker" (a background
// thread) so the page never freezes. We must tell PDF.js WHERE that worker
// file lives.
//
// GOLDEN RULE: the worker file and the PDF.js API must be the SAME VERSION.
// (Think of a TV and its remote: a different model won't work.)
//   - By default we use the worker that comes with OUR copy of pdfjs-dist,
//     so the pair always matches.
//   - Developers with special setups (CDN, strict CSP rules, own asset folder)
//     can choose the worker file themselves with `workerSrc`.
//
// If the worker strategy changes, this is the ONLY file to edit.
// ---------------------------------------------------------------------------
import * as pdfjsLib from 'pdfjs-dist'

// WHERE THE DEFAULT WORKER FILE IS
// `new URL('<file>', import.meta.url)` is the standard way to point at a file
// that the APP's bundler must copy and serve: Vite (dev and build) and
// webpack 5 understand it, find the file in the installed pdfjs-dist (the same
// copy as the API, so the versions match) and give back its final URL.
// (Do NOT use Vite's `?url` import here: inside an installed library, Vite's
// dependency pre-bundling cannot read it, and the app would not start.)
// Computed lazily, on first use, so merely importing the library never fails.
const defaultWorkerUrl = () => new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href

/**
 * The PDF.js version this library uses. Developers can print it to check that
 * their own worker file has the same version.
 */
export const pdfjsVersion = pdfjsLib.version

/** True once a worker location has been set (by us or by the developer). */
let isConfigured = false

/**
 * Tell PDF.js where its worker file is. Safe to call many times.
 *
 *  - With `workerSrc`: that file is used. A developer's choice always wins.
 *  - Without it: our bundled default is used, but only if nothing was set
 *    before (so an earlier custom choice is never overwritten).
 *
 * NOTE: PDF.js keeps this setting in ONE global place, so every viewer on the
 * same page shares it. If two viewers ask for different files, the last wins.
 *
 * @param {object} [options]
 * @param {string} [options.workerSrc] - URL of pdf.worker.min.mjs (must match `pdfjsVersion`).
 */
export function configurePdfWorker({ workerSrc } = {}) {
  if (workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc
    isConfigured = true
    return
  }
  if (isConfigured) return
  pdfjsLib.GlobalWorkerOptions.workerSrc = defaultWorkerUrl()
  isConfigured = true
}