// src/pdf/pdfOutline.js
// ---------------------------------------------------------------------------
// Reads the PDF's "outline" (also called bookmarks / table of contents) and
// turns it into a simple tree we can show in the sidebar:
//
//   [{ title: 'Chapter 1', pageNumber: 2, items: [ ...children ] }, ...]
//
// PDF.js gives each entry a "destination" that points to a page in an
// indirect way. We resolve it to a plain page number here, so the UI never
// has to know how PDF destinations work. Plain JavaScript, no Vue.
// ---------------------------------------------------------------------------

/**
 * Work out which page (1-based) a destination points to.
 * Returns null when it cannot be resolved (e.g. it links to a website).
 *
 * @param {import('pdfjs-dist').PDFDocumentProxy} pdfDocument
 * @param {string|Array|null} dest - Destination from the outline entry.
 * @returns {Promise<number|null>}
 */
async function resolvePageNumber(pdfDocument, dest) {
  try {
    // A destination can be a NAME that must be looked up first.
    const explicitDest = typeof dest === 'string' ? await pdfDocument.getDestination(dest) : dest
    if (!Array.isArray(explicitDest)) return null

    const target = explicitDest[0]
    if (Number.isInteger(target)) return target + 1 // already a 0-based page index
    if (target && typeof target === 'object') {
      return (await pdfDocument.getPageIndex(target)) + 1 // a reference object
    }
    return null
  } catch {
    return null // a broken entry must never break the whole outline
  }
}

/** Convert one raw outline entry (and its children) into our simple shape. */
async function toOutlineItem(pdfDocument, rawItem) {
  const [pageNumber, items] = await Promise.all([
    resolvePageNumber(pdfDocument, rawItem.dest),
    Promise.all((rawItem.items ?? []).map((child) => toOutlineItem(pdfDocument, child))),
  ])
  return { title: rawItem.title || 'Untitled', pageNumber, items }
}

/**
 * Load the document outline as a tree. Returns [] when there is none.
 *
 * @param {import('pdfjs-dist').PDFDocumentProxy} pdfDocument
 * @returns {Promise<Array<{ title: string, pageNumber: number|null, items: Array }>>}
 */
export async function loadOutline(pdfDocument) {
  const rawOutline = await pdfDocument.getOutline()
  if (!rawOutline) return []
  return Promise.all(rawOutline.map((item) => toOutlineItem(pdfDocument, item)))
}
