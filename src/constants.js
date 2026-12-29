// src/constants.js
// ---------------------------------------------------------------------------
// Shared, never-changing values. ONE file = no "magic numbers" scattered
// around, and changing one is a one-line edit.
// ---------------------------------------------------------------------------

/** Smallest / largest zoom allowed (0.25 = 25%, 4 = 400%). */
export const ZOOM_MIN = 0.25
export const ZOOM_MAX = 4

/** How much one click on "+" or "-" changes the zoom (0.25 = 25%). */
export const ZOOM_STEP = 0.25

/**
 * Ctrl + wheel and a touchpad pinch (the browser sends it as Ctrl + wheel). A mouse wheel moves in
 * notches of about 100 px: each one zooms by WHEEL_ZOOM_STEP (10%). A touchpad sends many small
 * steps, below WHEEL_NOTCH_MIN px: e^(-px / 100) each, which follows the fingers.
 */
export const WHEEL_ZOOM_STEP = 1.1
export const WHEEL_NOTCH_MIN = 50
/** A wheel zoom is over this long (ms) after its last step: then the pages are drawn sharp again. */
export const WHEEL_ZOOM_SETTLE = 200

/** Fixed zoom levels offered in the toolbar dropdown. */
export const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

/** "Smart" zoom modes: the zoom follows the size of the viewer. */
export const ZOOM_FIT_WIDTH = 'fit-width'
export const ZOOM_FIT_PAGE = 'fit-page'

/** Zoom used when the developer does not provide one. */
export const ZOOM_DEFAULT = ZOOM_FIT_WIDTH

/** Assumed page size (US Letter, in PDF points) until the real one is known. */
export const DEFAULT_PAGE_SIZE = { width: 612, height: 792 }

/**
 * Space between pages, in CSS pixels. Used by the CSS (as a variable) AND by
 * "fit width" zoom, so both always agree.
 */
export const PAGE_GAP = 12

/** Width of a sidebar thumbnail in CSS pixels. */
export const THUMBNAIL_WIDTH = 132

/**
 * How far OUTSIDE the visible area a page may be and still get rendered.
 * Pages farther away than this stay blank to save memory and CPU.
 */
export const RENDER_MARGIN = '800px 0px'

/** Color themes the viewer ships with. */
export const THEMES = ['light', 'dark', 'amber']

/** The tabs the full viewer's right panel can have (its `panelTabs` prop). */
export const PANEL_TABS = ['annotations', 'comments', 'activity']

/** The comment pin's size on screen, in CSS pixels (the same at every zoom). */
export const PIN_SIZE = 28

/** The colors the style bar offers when none are given (see PdfStyleBar.vue). */
export const DEFAULT_COLORS = ['#e11d48', '#f97316', '#facc15', '#16a34a', '#0ea5e9', '#2563eb', '#9333ea', '#000000', '#6b7280', '#ffffff']
