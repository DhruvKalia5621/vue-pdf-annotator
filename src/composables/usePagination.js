// src/composables/usePagination.js
// ---------------------------------------------------------------------------
// Tracks "which page am I on?" and offers safe ways to change it.
// Safe = the page number can never go below 1 or above the last page.
//
// Layout aware: with two pages per row, pages are grouped (1,2) (3,4) (5,6)...
// "Next" then moves a whole row, not a single page.
// ---------------------------------------------------------------------------
import { ref, computed, watch } from 'vue'
import { clamp } from '../utils/clamp.js'

/**
 * @param {import('vue').Ref<number>} totalPages - Reactive page count of the document.
 * @param {number} [initialPage=1] - Page to show when a document finishes loading.
 * @param {import('vue').Ref<number>} [columns] - Pages per row (1 or 2). Defaults to 1.
 */
export function usePagination(totalPages, initialPage = 1, columns = ref(1)) {
  const currentPage = ref(1)

  // When a new document arrives (totalPages changes), jump to the starting
  // page, kept inside the valid range.
  watch(totalPages, (total) => {
    currentPage.value = clamp(initialPage, 1, Math.max(total, 1))
  })

  /** First page of the row that contains the current page (3 -> 3, 4 -> 3 when columns = 2). */
  const rowStart = computed(() => Math.floor((currentPage.value - 1) / columns.value) * columns.value + 1)

  // Computed values re-calculate automatically; the toolbar uses them to
  // enable/disable the arrow buttons.
  const canGoPrev = computed(() => rowStart.value > 1)
  const canGoNext = computed(() => rowStart.value + columns.value <= totalPages.value)

  /** Jump to any page number (out-of-range values are corrected). */
  function goToPage(page) {
    currentPage.value = clamp(Math.round(page), 1, Math.max(totalPages.value, 1))
  }

  const nextPage = () => goToPage(rowStart.value + columns.value)
  const prevPage = () => goToPage(rowStart.value - columns.value)

  return { currentPage, rowStart, canGoPrev, canGoNext, goToPage, nextPage, prevPage }
}