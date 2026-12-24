// src/annotations/styleControls.js
// ---------------------------------------------------------------------------
// The style controls, in ONE place, shared by the style bar and the
// selection menu, so both offer the same values and never disagree.
// ---------------------------------------------------------------------------

/** Everything the style bar shows for each type, in this order. */
export const STYLE_CONTROLS = {
  rectangle: ['strokeColor', 'strokeWidth', 'fillColor', 'fillOpacity', 'opacity'],
  ellipse: ['strokeColor', 'strokeWidth', 'fillColor', 'fillOpacity', 'opacity'],
  arrow: ['strokeColor', 'strokeWidth', 'lineEnds', 'opacity'],
  freehand: ['strokeColor', 'strokeWidth', 'opacity'],
  highlight: ['fillColor', 'fillOpacity'],
  underline: ['strokeColor', 'opacity'],
  strikeout: ['strokeColor', 'opacity'],
  replace: ['strokeColor', 'opacity'],
  insert: ['strokeColor', 'opacity'],
  text: ['textColor', 'fontFamily', 'fontSize', 'fontStyle', 'textAlign', 'fillColor', 'strokeColor', 'strokeWidth', 'opacity'],
  comment: ['fillColor'],
}

/**
 * What the selection menu's panel shows for each type, besides the colors.
 * With the built-in menu the bar over the pages styles only what is drawn
 * next, so this panel has everything the bar has for a selected annotation.
 */
export const QUICK_CONTROLS = {
  rectangle: ['strokeWidth', 'fillOpacity', 'opacity'], // fillOpacity: only while there is a fill
  ellipse: ['strokeWidth', 'fillOpacity', 'opacity'],
  arrow: ['strokeWidth', 'lineEnds', 'opacity'],
  freehand: ['strokeWidth', 'opacity'],
  highlight: ['strength'],
  underline: ['opacity'],
  strikeout: ['opacity'],
  replace: ['opacity'],
  insert: ['opacity'],
  text: ['fontFamily', 'fontSize', 'fontStyle', 'textAlign', 'borderWidth', 'opacity'], // borderWidth: only with a border
  comment: [], // just the color
}

/**
 * Types with more than one color: the panel's tabs, in this order (the first
 * one is the main color). `none`: "None" is one of its colors.
 */
export const COLOR_PARTS = {
  rectangle: [
    { key: 'strokeColor', label: 'Line' },
    { key: 'fillColor', label: 'Fill', none: true },
  ],
  ellipse: [
    { key: 'strokeColor', label: 'Line' },
    { key: 'fillColor', label: 'Fill', none: true },
  ],
  text: [
    { key: 'textColor', label: 'Text' },
    { key: 'fillColor', label: 'Background', none: true },
    { key: 'strokeColor', label: 'Border', none: true },
  ],
}

/** The ONE color a quick "Color" changes, per type. */
export const MAIN_COLOR_KEY = {
  rectangle: 'strokeColor',
  ellipse: 'strokeColor',
  arrow: 'strokeColor',
  freehand: 'strokeColor',
  highlight: 'fillColor',
  underline: 'strokeColor',
  strikeout: 'strokeColor',
  replace: 'strokeColor',
  insert: 'strokeColor',
  text: 'textColor',
  comment: 'fillColor',
}

/** The same color, written in any case ('#E11D48' and '#e11d48'). */
export const sameColor = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase()

/**
 * The patch for a new main color. A rectangle or ellipse whose fill has the
 * line's color (a tint of it) keeps it that way; a fill of its own stays.
 */
export function mainColorPatch(annotation, value) {
  const { type, appearance } = annotation
  const patch = { [MAIN_COLOR_KEY[type]]: value }
  if ((type === 'rectangle' || type === 'ellipse') && sameColor(appearance.fillColor, appearance.strokeColor)) patch.fillColor = value
  return patch
}

export const LINE_WIDTHS = [1, 2, 4, 6]
export const BORDER_WIDTHS = [1, 2, 3]
export const FONT_SIZES = [8, 10, 12, 14, 18, 24, 32, 48]
export const FONTS = [
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'mono', label: 'Mono' },
]
export const OPACITIES = [1, 0.75, 0.5, 0.25]
export const FILL_OPACITIES = [0.08, 0.25, 0.45, 0.75, 1]
export const ALIGNS = ['left', 'center', 'right']

/** Sliders. Opacity stops at 10%: an invisible annotation is hard to find again. */
export const STROKE_RANGE = { min: 1, max: 12, step: 1 }
export const OPACITY_RANGE = { min: 0.1, max: 1, step: 0.05 }
export const FILL_OPACITY_RANGE = { min: 0.05, max: 1, step: 0.01 } // the default tint is 8%

/** Highlights are see-through already: three clear choices instead of a slider (values from FILL_OPACITIES). */
export const HIGHLIGHT_STRENGTHS = [
  { label: 'Light', value: 0.25 },
  { label: 'Medium', value: 0.45 },
  { label: 'Strong', value: 0.75 },
]

/** The next font size up (+1) or down (-1) from FONT_SIZES; sizes set by code in between step to the nearest. */
export function stepFontSize(current, direction) {
  if (direction > 0) return FONT_SIZES.find((size) => size > current) ?? current
  return [...FONT_SIZES].reverse().find((size) => size < current) ?? current
}

export const percent = (value) => `${Math.round(value * 100)}%`
