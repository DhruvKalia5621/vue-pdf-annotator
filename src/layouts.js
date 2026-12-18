// src/layouts.js
// ---------------------------------------------------------------------------
// The page layout modes the viewer supports. Like tools.js, this is DATA:
// the toolbar loops over it, and the scroll view reads `columns` and `paged`.
//
// Every mode is just a combination of two simple settings:
//
//   columns  how many pages sit next to each other in one row (1 or 2)
//   paged    true  = show ONE row at a time (previous/next changes the row)
//            false = show ALL rows stacked, the user scrolls through them
//
//                      paged: true        paged: false
//   columns: 1         single             continuous
//   columns: 2         facing             continuous-facing
// ---------------------------------------------------------------------------

/**
 * @typedef {object} LayoutDefinition
 * @property {string}  id      - Name used by the `layoutMode` prop and `setLayoutMode()`.
 * @property {string}  label   - Text for tooltips and screen readers.
 * @property {string}  icon    - Icon name (see PdfIcon.vue).
 * @property {1|2}     columns - Pages per row.
 * @property {boolean} paged   - One row at a time (true) or all rows scrolling (false).
 */

/** @type {LayoutDefinition[]} */
export const LAYOUTS = [
  { id: 'single', label: 'Single page', icon: 'layout-single', columns: 1, paged: true },
  { id: 'continuous', label: 'Continuous scroll', icon: 'layout-continuous', columns: 1, paged: false },
  { id: 'facing', label: 'Two pages', icon: 'layout-facing', columns: 2, paged: true },
  {
    id: 'continuous-facing',
    label: 'Two pages, continuous',
    icon: 'layout-facing-continuous',
    columns: 2,
    paged: false,
  },
]

/** The layout used when the developer does not choose one. */
export const DEFAULT_LAYOUT = 'continuous'