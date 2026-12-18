// src/utils/color.js
// ---------------------------------------------------------------------------
// Is this text a color? Annotations may come from other people (saved JSON),
// and their colors end up in CSS and SVG. There, a "color" such as
// url(https://...) would make every reader's browser contact that address. So
// only real colors get in.
// ---------------------------------------------------------------------------

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
/** Names: red, transparent, currentColor. */
const NAME = /^[a-z]+$/i
/** rgb(), hsl(), oklch()...: numbers, units and separators only, nothing nested. */
const FUNCTION = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([\w\s.,%/+-]+\)$/i
/** Your own CSS variable: var(--brand). (No fallback value.) */
const VARIABLE = /^var\(--[\w-]+\)$/

/** @param {unknown} value */
export function isColor(value) {
  if (typeof value !== 'string' || value.length > 100) return false
  if (HEX.test(value) || VARIABLE.test(value)) return true
  if (!NAME.test(value) && !FUNCTION.test(value)) return false
  // The browser knows every name and notation. (Without one, e.g. on a server: the shape is enough.)
  return typeof CSS === 'undefined' || typeof CSS.supports !== 'function' || CSS.supports('color', value)
}
