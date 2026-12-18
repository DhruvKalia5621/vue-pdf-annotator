// src/core/errors.js
// ---------------------------------------------------------------------------
// Every error has a stable `code`, so developers can branch on it instead of
// parsing a message. Codes appear in two places:
//   - on errors the API THROWS or REJECTS with (PdfAnnotatorError.code)
//   - on the payload of the `error` EVENT: { code, message, error, status?, pageNumber?, hook? }
//
// For example:
//
//   try { await annotator.renderThumbnail({ pageNumber: 9 }) }
//   catch (error) { if (error.code === 'invalid-page') ... }
//
// Messages may be reworded in any release; codes will not change.
// (Cancelling with your own AbortSignal rejects with the signal's reason, as
// fetch() does: usually a DOMException named 'AbortError'.)
// ---------------------------------------------------------------------------

/** Every code, with what it means. */
export const ERROR_CODES = Object.freeze({
  // Opening a document (the `error` event; load() resolves false)
  'not-found': 'The server answered 404: there is no PDF at that address. (`status` is set.)',
  'access-denied': 'The server answered 401 or 403: not allowed to read the PDF. (`status` is set.)',
  'network-error': 'No answer from the server: offline, server down, or blocked by CORS.',
  'invalid-pdf': 'The data is not a PDF, or it is damaged.',
  'password-required': 'The PDF is password protected: the load waits for submitPassword() (or cancelPassword()).',
  'password-incorrect': 'The password given was wrong: the load waits for another submitPassword() (or cancelPassword()).',
  'worker-mismatch': 'The PDF.js worker file has another version than the library.',
  'file-unreadable': 'The browser could not read the chosen File (moved, deleted, no permission).',
  'load-failed': 'Opening failed for another reason (another HTTP status: see `status`).',
  // Anywhere
  'no-document': 'No PDF is open (still loading, failed, or none was given).',
  'invalid-page': 'The page number is not an integer between 1 and the page count.',
  'invalid-options': 'An option has a wrong type or value.',
  'document-changed': 'The document was replaced or closed while the work was running.',
  destroyed: 'The instance was destroyed.',
  'render-failed': 'PDF.js could not draw a page (event: see `pageNumber` and `error`; thrown: see `cause`).',
  'hook-failed': 'A before-hook threw or rejected, so the change was cancelled (sent with the `error` event).',
})

export class PdfAnnotatorError extends Error {
  /**
   * @param {keyof ERROR_CODES} code
   * @param {string} [message] - Defaults to the description in ERROR_CODES.
   * @param {{ cause?: unknown }} [options]
   */
  constructor(code, message = ERROR_CODES[code] ?? code, options) {
    super(message, options)
    this.name = 'PdfAnnotatorError'
    this.code = code
  }
}
