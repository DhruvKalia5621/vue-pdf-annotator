// src/composables/useLayoutMode.js
// ---------------------------------------------------------------------------
// Owns the page layout state (single / continuous / facing / continuous-facing)
// and turns the chosen mode into the two numbers the rest of the app needs:
// `columns` and `isPaged` (see src/layouts.js).
// ---------------------------------------------------------------------------
import { ref, computed } from 'vue'
import { LAYOUTS, DEFAULT_LAYOUT } from '../layouts.js'

/**
 * @param {string} [initial] - Starting layout id.
 */
export function useLayoutMode(initial = DEFAULT_LAYOUT) {
  const layoutMode = ref(DEFAULT_LAYOUT)

  // The full definition of the active layout (columns, paged, ...).
  const definition = computed(() => LAYOUTS.find((layout) => layout.id === layoutMode.value))
  const columns = computed(() => definition.value.columns)
  const isPaged = computed(() => definition.value.paged)

  /**
   * Switch layout. Unknown names are ignored, so a typo can never break the viewer.
   * @param {string} mode - One of the ids in LAYOUTS.
   * @returns {boolean} true if the mode was applied.
   */
  function setLayoutMode(mode) {
    if (!LAYOUTS.some((layout) => layout.id === mode)) return false
    layoutMode.value = mode
    return true
  }

  setLayoutMode(initial)

  return { layoutMode, columns, isPaged, setLayoutMode }
}