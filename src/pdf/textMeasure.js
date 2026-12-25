// src/pdf/textMeasure.js
// ---------------------------------------------------------------------------
// Measuring text as the PDF.js text layer draws it, for the boxes of found
// words (see matchBoxes() in src/core/findText.js):
//
//   measure(text, fontFamily)   how wide the text is in that font (any unit: only
//                               the ratios are used)
//   fontBox(fontFamily)         how far the font reaches above and below the
//                               baseline, per unit of font size: { ascent, descent }
//
// The text layer uses the browser's own fonts for the PDF's fonts ('sans-serif',
// 'serif', 'monospace'...), so the canvas measures with the same ones. Outside
// a browser (Node) there is nothing to measure with: textTools() gives null and
// the letters of a piece count as equally wide.
// ---------------------------------------------------------------------------
import { TextLayer } from 'pdfjs-dist'

/** The size measured at (any size works: the widths grow with it). */
const SIZE = 100
/** The size PDF.js measures a font's height at. */
const BOX_SIZE = 30
/** Widths kept before the cache starts again. */
const CACHE_LIMIT = 20000

let tools

/** { measure, fontBox } in a browser, else null. */
export function textTools() {
  if (tools !== undefined) return tools
  tools = null
  const canvas =
    typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : typeof document !== 'undefined' ? document.createElement('canvas') : null
  const ctx = canvas?.getContext('2d')
  if (!ctx) return tools

  let font = ''
  const useFont = (size, fontFamily) => {
    const next = `${size}px ${TextLayer.fontFamilyMap.get(fontFamily) || fontFamily}`
    if (next !== font) ctx.font = font = next
  }
  const widths = new Map()
  const boxes = new Map()

  tools = {
    measure(text, fontFamily) {
      if (!text) return 0
      const key = `${fontFamily}\u0000${text}`
      let width = widths.get(key)
      if (width === undefined) {
        if (widths.size > CACHE_LIMIT) widths.clear()
        useFont(SIZE, fontFamily)
        width = ctx.measureText(text).width
        widths.set(key, width)
      }
      return width
    },
    fontBox(fontFamily) {
      if (!boxes.has(fontFamily)) {
        useFont(BOX_SIZE, fontFamily)
        const metrics = ctx.measureText('')
        const ascent = metrics.fontBoundingBoxAscent
        boxes.set(fontFamily, ascent ? { ascent: ascent / BOX_SIZE, descent: Math.abs(metrics.fontBoundingBoxDescent) / BOX_SIZE } : null)
      }
      return boxes.get(fontFamily)
    },
  }
  return tools
}
