// src/composables/useZoom.js
// ---------------------------------------------------------------------------
// Owns the zoom state. Two kinds of zoom exist:
//
//   custom    -> a fixed number, e.g. 1.25 (= 125%)
//   fit-*     -> computed from the viewer size ("fit width", "fit page")
//
// Whatever the mode, the rest of the app only reads `scale`: the final number
// that PDF.js should render with.
// ---------------------------------------------------------------------------
import { ref, computed } from 'vue'
import { clamp } from '../utils/clamp.js'
import {
  ZOOM_MIN,
  ZOOM_MAX,
  ZOOM_STEP,
  ZOOM_PRESETS,
  ZOOM_FIT_WIDTH,
  ZOOM_FIT_PAGE,
  ZOOM_DEFAULT,
  PAGE_GAP,
} from '../constants.js'

/** Round to 2 decimals so 1.2500000001 never shows up in the UI. */
const round2 = (n) => Math.round(n * 100) / 100

/**
 * @param {object} options
 * @param {number|string} [options.initial] - A number (1 = 100%) or 'fit-width' / 'fit-page'.
 * @param {import('vue').Ref<{width:number,height:number}>} options.viewportSize - Visible area of the scroll view.
 * @param {import('vue').Ref<{width:number,height:number}>} options.baseSize - Size of page 1 at 100% zoom.
 * @param {import('vue').Ref<number>} [options.columns] - Pages per row (1 or 2); "fit" zoom needs it.
 */
export function useZoom({ initial = ZOOM_DEFAULT, viewportSize, baseSize, columns = ref(1) }) {
  const mode = ref('custom') // 'custom' | 'fit-width' | 'fit-page'
  const customZoom = ref(1) // only used when mode === 'custom'

  /**
   * Set the zoom. Accepts a number, a numeric string ('1.5') or a fit mode.
   * Invalid input is ignored, so bad props can never break the viewer.
   */
  function setZoom(value) {
    if (value === ZOOM_FIT_WIDTH || value === ZOOM_FIT_PAGE) {
      mode.value = value
      return
    }
    const number = Number(value)
    if (!Number.isFinite(number)) return
    mode.value = 'custom'
    customZoom.value = clamp(round2(number), ZOOM_MIN, ZOOM_MAX)
  }
  setZoom(initial)

  /** The real zoom factor used for rendering. */
  const scale = computed(() => {
    if (mode.value === 'custom') return customZoom.value

    const { width, height } = viewportSize.value
    if (!width || !height) return 1 // viewer not measured yet

    // Width available for ONE page: split the width between the columns, minus the gaps.
    const widthPerPage = (width - (columns.value - 1) * PAGE_GAP) / columns.value
    const fitWidth = widthPerPage / baseSize.value.width
    const fitPage = Math.min(fitWidth, height / baseSize.value.height)
    const fitted = mode.value === ZOOM_FIT_WIDTH ? fitWidth : fitPage

    // floor() so the page is never 1px wider than the viewer (no sideways scrollbar).
    return clamp(Math.floor(fitted * 100) / 100, ZOOM_MIN, ZOOM_MAX)
  })

  const canZoomIn = computed(() => scale.value < ZOOM_MAX - 0.001)
  const canZoomOut = computed(() => scale.value > ZOOM_MIN + 0.001)

  // "+" / "-" jump to the next multiple of ZOOM_STEP (so 1.37 -> 1.5, not 1.62).
  const zoomIn = () => setZoom(Math.floor(round2(scale.value) / ZOOM_STEP + 1e-6) * ZOOM_STEP + ZOOM_STEP)
  const zoomOut = () => setZoom(Math.ceil(round2(scale.value) / ZOOM_STEP - 1e-6) * ZOOM_STEP - ZOOM_STEP)

  // ----- Data for the toolbar dropdown -----
  const selectValue = computed(() => (mode.value === 'custom' ? String(round2(customZoom.value)) : mode.value))

  const zoomOptions = computed(() => {
    const options = [
      { value: ZOOM_FIT_WIDTH, label: 'Fit width' },
      { value: ZOOM_FIT_PAGE, label: 'Fit page' },
      ...ZOOM_PRESETS.map((z) => ({ value: String(z), label: `${Math.round(z * 100)}%` })),
    ]
    // After "+" / "-" the zoom may not be a preset: add it so the dropdown can show it.
    if (!options.some((o) => o.value === selectValue.value)) {
      options.push({ value: selectValue.value, label: `${Math.round(customZoom.value * 100)}%` })
    }
    return options
  })

  return { mode, scale, selectValue, zoomOptions, canZoomIn, canZoomOut, setZoom, zoomIn, zoomOut }
}
