// src/composables/usePageBaseSize.js
// ---------------------------------------------------------------------------
// Finds out how big page 1 is at 100% zoom (in PDF points).
//
// Why? (1) "Fit width / Fit page" zoom needs a page size to calculate with.
//      (2) Pages that are not rendered yet still need a placeholder box of
//          roughly the right size, so the scrollbar is correct immediately.
// ---------------------------------------------------------------------------
import { ref, watch } from 'vue'
import { DEFAULT_PAGE_SIZE } from '../constants.js'

/**
 * @param {import('vue').Ref<import('pdfjs-dist').PDFDocumentProxy|null>} pdfDocument
 * @returns {{ baseSize: import('vue').Ref<{width:number,height:number}>, isReady: import('vue').Ref<boolean> }}
 */
export function usePageBaseSize(pdfDocument) {
  const baseSize = ref({ ...DEFAULT_PAGE_SIZE })
  const isReady = ref(false) // true once the REAL size of page 1 is known

  watch(
    pdfDocument,
    async (doc) => {
      isReady.value = false
      if (!doc) return
      try {
        const page = await doc.getPage(1)
        if (pdfDocument.value !== doc) return // a newer document replaced this one
        const { width, height } = page.getViewport({ scale: 1 })
        baseSize.value = { width, height }
      } catch {
        // Keep the default size: the viewer still works, just with a rougher estimate.
      }
      if (pdfDocument.value === doc) isReady.value = true
    },
    { immediate: true },
  )

  return { baseSize, isReady }
}
