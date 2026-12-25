// src/utils/reviewExport.js
// ---------------------------------------------------------------------------
// Copy, Print and Save for the review summary (<PdfReviewSummary>). In the
// browser only: the text itself is made by src/core/review.js.
// ---------------------------------------------------------------------------

/**
 * Put the summary on the clipboard: a table (HTML) for an email, Word or Google Docs, and plain
 * lines for everything else. Falls back to the plain text, then to the old copy command (pages
 * without https). The old command works on a field in `inside` (a modal window makes the rest
 * of the page inert).
 * @returns {Promise<boolean>} false when the browser did not allow it.
 */
export async function copyRich(html, text, inside = document.body) {
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) }),
      ])
      return true
    }
  } catch {
    // (not allowed, or no rich copying: try the plain text)
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // (try the old way)
  }
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.style.cssText = 'position: fixed; top: 0; left: 0; width: 1px; height: 1px; opacity: 0'
  inside.append(field)
  try {
    field.select()
    return document.execCommand('copy') === true
  } catch {
    return false
  } finally {
    field.remove()
  }
}

/**
 * Print a whole HTML page (and nothing of the page around it), through a hidden frame: a new
 * window could be stopped by a popup blocker.
 */
export function printHtml(html) {
  const frame = document.createElement('iframe')
  frame.className = 'pdfpv-print-frame'
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0; visibility: hidden'
  document.body.append(frame)
  const page = frame.contentDocument
  page.open()
  page.write(html)
  page.close()
  try {
    frame.contentWindow.focus()
    frame.contentWindow.print() // waits for the print window in most browsers
  } finally {
    setTimeout(() => frame.remove(), 1000)
  }
}

/** Save `text` as a file called `name`. */
export function downloadText(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
