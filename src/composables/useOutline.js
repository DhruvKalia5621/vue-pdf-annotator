// src/composables/useOutline.js
// ---------------------------------------------------------------------------
// Loads the outline (table of contents) whenever the document changes.
// ---------------------------------------------------------------------------
import { ref, watch } from 'vue'
import { loadOutline } from '../pdf/pdfOutline.js'

/**
 * @param {import('vue').Ref<import('pdfjs-dist').PDFDocumentProxy|null>} pdfDocument
 */
export function useOutline(pdfDocument) {
  const outline = ref([])
  const isLoading = ref(false)

  watch(
    pdfDocument,
    async (doc) => {
      outline.value = []
      if (!doc) return
      isLoading.value = true
      try {
        const items = await loadOutline(doc)
        if (pdfDocument.value === doc) outline.value = items // ignore outdated results
      } catch {
        outline.value = [] // an unreadable outline just shows the "empty" message
      } finally {
        isLoading.value = false
      }
    },
    { immediate: true },
  )

  return { outline, isLoading }
}
