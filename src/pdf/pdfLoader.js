// src/pdf/pdfLoader.js
// ---------------------------------------------------------------------------
// Everything about OPENING a PDF lives here: start the download/parse, and
// translate PDF.js's technical errors into messages a human can read.
// This file knows NOTHING about Vue; it is plain JavaScript (easy to test).
// ---------------------------------------------------------------------------
import * as pdfjsLib from 'pdfjs-dist'
import { configurePdfWorker } from './pdfWorker.js'

/**
 * Start loading a PDF.
 *
 * Returns BOTH the promise and a `destroy` function, so the caller can cancel
 * a load that is no longer needed (for example the user changed `src` quickly,
 * or the component was removed).
 *
 * @param {object} params - What to open, already prepared by pdfSource.js:
 *   { url, httpHeaders?, withCredentials? } or { data: Uint8Array }.
 * @param {object} [options]
 * @param {string} [options.workerSrc] - Custom URL of the PDF.js worker file (optional).
 * @param {string} [options.password] - Tried first when the PDF is password protected.
 * @param {boolean} [options.loadOnDemand] - For a URL: download only the parts of the file that
 *        are needed (the pages being viewed), with HTTP range requests (206). Without it,
 *        PDF.js also downloads the whole file in the background.
 *        No effect on bytes / files (already in memory), or when the server has no range support.
 * @param {(update: (password: string) => void, reason: 'required' | 'incorrect') => void} [options.onPassword]
 *        Called when the PDF needs a password (or the one tried was wrong). The load
 *        WAITS until update(password) is called (or the load is destroyed).
 *        Without it, a protected PDF fails with a PasswordException.
 * @returns {{ promise: Promise<import('pdfjs-dist').PDFDocumentProxy>, destroy: () => Promise<void> }}
 */
export function loadPdf(params, { workerSrc, password, onPassword, loadOnDemand } = {}) {
  // Make sure the worker location is set before PDF.js starts.
  configurePdfWorker({ workerSrc })

  const options = { ...params }
  if (password) options.password = password
  if (loadOnDemand && options.url) {
    // disableStream: no full download running alongside the range requests.
    // disableAutoFetch: no fetching of the rest once the needed parts are in.
    options.disableStream = true
    options.disableAutoFetch = true
  }

  // getDocument() starts the work and returns a "loading task".
  const loadingTask = pdfjsLib.getDocument(options)
  if (onPassword) {
    loadingTask.onPassword = (update, reason) =>
      onPassword(update, reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD ? 'incorrect' : 'required')
  }

  return {
    // Resolves with the PDF document object when loading finishes.
    promise: loadingTask.promise,
    // Cancels the request and frees the worker/memory used by this task.
    destroy: () => loadingTask.destroy(),
  }
}

// The worker throws this when its version differs from the API version:
//   The API version "6.4.299" does not match the Worker version "5.4.1".
const VERSION_MISMATCH = /API version "([^"]+)" does not match\s+the Worker version "([^"]+)"/

/** What a password-protected PDF says, by reason ('required' | 'incorrect'). */
export const PASSWORD_MESSAGES = Object.freeze({
  required: 'This PDF is password protected. Enter the password to open it.',
  incorrect: 'The password is incorrect. Try again.',
})

// The browser's own words for "the request got no answer".
const NETWORK_FAILURE = /failed to fetch|networkerror|load failed|network request failed/i

/**
 * Describe a failed load: a STABLE `code` for code to branch on, a friendly
 * `message` for people, and the HTTP `status` when the server answered.
 * PDF.js gives each error a `name` (and `status` for HTTP errors); we branch on them.
 *
 *   code               when
 *   -----------------  ------------------------------------------------------
 *   not-found          the server answered 404 (or 410)
 *   access-denied      the server answered 401 or 403
 *   network-error      no answer: offline, server down, or blocked by CORS
 *   invalid-pdf        the data is not a PDF, or it is damaged
 *   password-required  the PDF is password protected (a password is needed)
 *   password-incorrect the password given was wrong
 *   worker-mismatch    the PDF.js worker file has another version
 *   file-unreadable    a picked File could not be read by the browser
 *   load-failed        anything else (another HTTP status, an unknown error)
 *
 * Codes never change between releases; messages may be reworded.
 *
 * @param {unknown} error - The error caught while loading.
 * @returns {{ code: string, message: string, status?: number }}
 */
export function describeLoadError(error) {
  // The "TV and remote" problem: API and worker file are different versions.
  const mismatch = VERSION_MISMATCH.exec(error?.message ?? '')
  if (mismatch) {
    const [, apiVersion, workerVersion] = mismatch
    return {
      code: 'worker-mismatch',
      message:
        `PDF.js version mismatch: the viewer uses version ${apiVersion} but the worker file is ` +
        `version ${workerVersion}. Set the "worker-src" prop to the pdf.worker file from pdfjs-dist ${apiVersion}.`,
    }
  }

  // A File / Blob the browser could not read (deleted, permissions changed...).
  if (error?.name === 'NotReadableError' || error?.name === 'NotFoundError') {
    return { code: 'file-unreadable', message: 'The file could not be read. Try choosing it again.' }
  }

  // HTTP answers. PDF.js 5+ reports them as a ResponseException with `status`
  // (older versions threw MissingPDFException / UnexpectedResponseException).
  const status = typeof error?.status === 'number' && error.status > 0 ? error.status : undefined
  if (status === 404 || status === 410 || error?.name === 'MissingPDFException') {
    return { code: 'not-found', message: 'The PDF could not be found at the given address.', ...(status ? { status } : {}) }
  }
  if (status === 401 || status === 403) {
    return { code: 'access-denied', message: 'You do not have permission to open this PDF.', status }
  }
  if (status) {
    return { code: 'load-failed', message: `The server could not send the PDF (HTTP ${status}).`, status }
  }

  // No answer at all (offline, server down, unknown host, blocked by CORS).
  // PDF.js passes on the browser's fetch error, often wrapped in an
  // UnknownErrorException. Each browser words it differently:
  //   Chrome "Failed to fetch", Firefox "NetworkError when attempting to fetch resource.", Safari "Load failed"
  if (NETWORK_FAILURE.test(error?.message ?? '') && ['UnknownErrorException', 'TypeError'].includes(error?.name)) {
    return {
      code: 'network-error',
      message: 'The PDF could not be downloaded. Check the connection, or whether the server allows this site to load it (CORS).',
    }
  }

  switch (error?.name) {
    case 'InvalidPDFException':
      return { code: 'invalid-pdf', message: 'This file is not a valid PDF, or it is corrupted.' }
    case 'PasswordException':
      return error.code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD
        ? { code: 'password-incorrect', message: PASSWORD_MESSAGES.incorrect }
        : { code: 'password-required', message: PASSWORD_MESSAGES.required }
    case 'ResponseException':
    case 'UnexpectedResponseException':
    case 'TypeError': // fetch() itself failed
      // No status: the request never got an answer (offline, server down, CORS).
      return {
        code: 'network-error',
        message: 'The PDF could not be downloaded. Check the connection, or whether the server allows this site to load it (CORS).',
      }
    default:
      return { code: 'load-failed', message: 'Something went wrong while loading the PDF.' }
  }
}
