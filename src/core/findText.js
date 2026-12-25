// src/core/findText.js
// ---------------------------------------------------------------------------
// Find in the PDF: the plain parts, with no PDF and no browser.
//
//   const page = joinPageText(textContent.items)     // the page as one text
//   const matcher = makeMatcher('chapter', { wholeWords: true })
//   findMatches(page.text, matcher)                  // [{ start, end }, ...]
//   matchBoxes(page, { styles, rotation, rawDims }, start, end, tools)
//                                                    // where the words are: { rects, rotation }
//
// THE BOXES are worked out from the text content the way the PDF.js text layer
// places its words (TextLayer#appendText), so a highlight made from a found
// word is the same as one made by selecting it. With `tools` (a browser: see
// src/pdf/textMeasure.js) the letters are measured; without them (Node), the
// letters of a piece are taken as equally wide.
// ---------------------------------------------------------------------------
import { normalizeRotation, toLineBox, fromLineBox } from '../annotations/textDirection.js'

/** Characters made of joined letters ("ffi" as one character) and the letters they stand for. */
const JOINED_LETTERS = { '\uFB00': 'ff', '\uFB01': 'fi', '\uFB02': 'fl', '\uFB03': 'ffi', '\uFB04': 'ffl', '\uFB05': 'st', '\uFB06': 'st' }
const JOINED = /[\uFB00-\uFB06]/u
const JOINED_ALL = /[\uFB00-\uFB06]/gu

/** How much text is shown on each side of a match (before the cut word is dropped). */
const AROUND = 40
/** What the PDF.js text layer uses when it cannot measure a font. */
const DEFAULT_ASCENT = 0.8
const WORD = '[\\p{L}\\p{M}\\p{N}_]'
const isWordCharacter = (character) => new RegExp(WORD, 'u').test(character)

// ----- The page as one text -----

/**
 * The text pieces of a page (PDF.js textContent.items) joined in order. A line end
 * becomes a new line; marked-content items are skipped; joined letters become
 * the separate letters.
 * @returns {{ text: string, pieces: { start: number, end: number, item: object, offsets: number[]|null }[] }}
 *   `offsets` (only when the piece had joined letters): for each character of the
 *   text, its position in `item.str`.
 */
export function joinPageText(items) {
  let text = ''
  const pieces = []
  for (const item of items ?? []) {
    if (typeof item?.str !== 'string') continue
    if (item.str) {
      const start = text.length
      let offsets = null
      let str = item.str
      if (JOINED.test(str)) {
        offsets = []
        str = ''
        let at = 0
        for (const character of item.str) {
          const letters = JOINED_LETTERS[character] ?? character
          for (let i = 0; i < letters.length; i++) offsets.push(at)
          str += letters
          at += character.length
        }
      }
      text += str
      pieces.push({ start, end: text.length, item, offsets })
    }
    if (item.hasEOL) text += '\n'
  }
  return { text, pieces }
}

// ----- What is found -----

/**
 * A pattern that finds `query`, or null when there is nothing to find (not a
 * string, empty or only spaces). The query's characters are plain characters;
 * a run of spaces (or a line break) matches any run of spaces or line breaks.
 * @param {string} query
 * @param {{ matchCase?: boolean, wholeWords?: boolean }} [options]
 * @returns {RegExp|null}
 */
export function makeMatcher(query, { matchCase = false, wholeWords = false } = {}) {
  if (typeof query !== 'string' || !query.trim()) return null
  const plain = query.replace(JOINED_ALL, (character) => JOINED_LETTERS[character])
  let source = plain
    .split(/(\s+)/u)
    .filter(Boolean)
    .map((part) => (/^\s+$/u.test(part) ? '\\s+' : part.replace(/[.*+?^${}()|[\]\\/]/gu, '\\$&')))
    .join('')
  if (wholeWords) {
    // Only where the query begins or ends with a letter: "(a+b)" needs no word end.
    const characters = [...plain.trim()]
    if (isWordCharacter(characters[0])) source = `(?<!${WORD})${source}`
    if (isWordCharacter(characters.at(-1))) source = `${source}(?!${WORD})`
  }
  return new RegExp(source, matchCase ? 'gu' : 'giu')
}

/** Every match of `matcher` in `text`, one after the other: [{ start, end }]. */
export function findMatches(text, matcher) {
  if (!matcher || typeof text !== 'string') return []
  const pattern = new RegExp(matcher.source, matcher.flags)
  const matches = []
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (!match[0].length) {
      pattern.lastIndex++ // cannot happen with a real query; never loop forever
      continue
    }
    matches.push({ start: match.index, end: match.index + match[0].length })
  }
  return matches
}

/**
 * The words just before and after a match, for a list or a tooltip: about 40
 * characters on each side, without the word that was cut, spaces made single,
 * and "…" where the text goes on.
 */
export function wordsAround(text, start, end) {
  const from = Math.max(0, start - AROUND)
  const to = Math.min(text.length, end + AROUND)
  let before = text.slice(from, start)
  let after = text.slice(end, to)
  if (from > 0 && /\S/u.test(text[from - 1])) before = before.replace(/^\S+/u, '')
  if (to < text.length && /\S/u.test(text[to])) after = after.replace(/\S+$/u, '')
  before = before.replace(/\s+/gu, ' ').trimStart()
  after = after.replace(/\s+/gu, ' ').trimEnd()
  return { before: from > 0 ? `…${before}` : before, after: to < text.length ? `${after}…` : after }
}

// ----- Where a match is on the page -----

/** a x b, as PDF.js Util.transform: both [a, b, c, d, e, f]. */
const multiply = (a, b) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
]

/** A box in the unturned page's units as fractions of the page as shown (turned by `pageRotation`). */
function toShownPage({ left, top, right, bottom }, rawDims, pageRotation) {
  const x = left / rawDims.pageWidth
  const y = top / rawDims.pageHeight
  const width = (right - left) / rawDims.pageWidth
  const height = (bottom - top) / rawDims.pageHeight
  switch (pageRotation) {
    case 90:
      return { x: 1 - y - height, y: x, width: height, height: width }
    case 180:
      return { x: 1 - x - width, y: 1 - y - height, width, height }
    case 270:
      return { x: y, y: 1 - x - width, width: height, height: width }
    default:
      return { x, y, width, height }
  }
}

/**
 * The box of the characters [from, to) of one piece, in the unturned page's
 * units (top-left origin): where the text layer draws them.
 * @returns {{ box: {left,top,right,bottom}, rotation: number }|null}
 */
function pieceBox(piece, from, to, page, tools) {
  const { item } = piece
  const style = page.styles?.[item.fontName] ?? {}
  const { pageWidth, pageHeight, pageX = 0, pageY = 0 } = page.rawDims
  const tx = multiply([1, 0, 0, -1, -pageX, pageY + pageHeight], item.transform)
  let angle = Math.atan2(tx[1], tx[0])
  if (style.vertical) angle += Math.PI / 2
  const fontFamily = style.fontFamily ?? 'sans-serif'
  const size = Math.hypot(tx[2], tx[3])
  if (!(size > 0) || !(pageWidth > 0) || !(pageHeight > 0)) return null

  // Across the text: where PDF.js puts the top, and the box the browser draws there.
  const font = tools.fontBox?.(fontFamily, style)
  const measured = font && font.ascent > 0 && font.ascent + font.descent > 0
  const extent = measured ? font.ascent + Math.max(0, font.descent) : 1
  const ascent = measured ? font.ascent / extent : style.ascent || (style.descent ? 1 + style.descent : DEFAULT_ASCENT)
  const across0 = measured ? (size * (1 - extent)) / 2 : 0
  const across1 = across0 + size * extent

  // Along the text: the piece is stretched to its width in the PDF, so the
  // letters before `from` take their share of it.
  const str = item.str
  const start = piece.offsets ? piece.offsets[from] : from
  const end = piece.offsets ? (to >= piece.offsets.length ? str.length : piece.offsets[to]) : to
  const length = (style.vertical ? item.height : item.width) || 0
  const whole = tools.measure?.(str, fontFamily) || 0
  let along0 = whole > 0 ? (tools.measure(str.slice(0, start), fontFamily) / whole) * length : (start / str.length) * length
  let along1 = whole > 0 ? (tools.measure(str.slice(0, end), fontFamily) / whole) * length : (end / str.length) * length
  if (item.dir === 'rtl') [along0, along1] = [length - along1, length - along0]
  if (!(along1 > along0)) return null

  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  const left = tx[4] + ascent * size * sin
  const top = tx[5] - ascent * size * cos
  const corners = [
    [along0, across0],
    [along1, across0],
    [along0, across1],
    [along1, across1],
  ].map(([a, b]) => [left + a * cos - b * sin, top + a * sin + b * cos])
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  return {
    box: { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) },
    rotation: normalizeRotation((angle * 180) / Math.PI),
  }
}

/**
 * Where the characters [start, end) of a page's text are: one box per line, as
 * fractions of the page as shown, and which way the text runs (as a text
 * selection gives them: see PdfTextLayer.vue).
 * @param {{ text: string, pieces: object[] }} pageText - From joinPageText().
 * @param {{ styles: object, rotation: number, rawDims: { pageWidth: number, pageHeight: number, pageX?: number, pageY?: number } }} page
 *   textContent.styles, the page's own rotation, and the viewport's rawDims.
 * @param {number} start
 * @param {number} end
 * @param {{ measure?: (text: string, fontFamily: string) => number, fontBox?: (fontFamily: string, style: object) => { ascent: number, descent: number }|null }} [tools]
 * @returns {{ rects: { x: number, y: number, width: number, height: number }[], rotation: number }}
 */
export function matchBoxes(pageText, page, start, end, tools = {}) {
  const pageRotation = normalizeRotation(page.rotation)
  const { pieces } = pageText
  // The first piece that ends after `start` (the pieces are in order).
  let low = 0
  let high = pieces.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (pieces[middle].end <= start) low = middle + 1
    else high = middle
  }
  const lines = []
  let textRotation = null
  for (let i = low; i < pieces.length && pieces[i].start < end; i++) {
    const piece = pieces[i]
    const from = Math.max(start, piece.start) - piece.start
    const to = Math.min(end, piece.end) - piece.start
    if (!pageText.text.slice(piece.start + from, piece.start + to).trim()) continue // only spaces here
    const found = pieceBox(piece, from, to, page, tools)
    if (!found) continue
    textRotation ??= found.rotation
    // Pieces of one line become one box (as linesFromParts does for a selection).
    const box = toLineBox(found.box, found.rotation)
    const height = box.bottom - box.top
    const center = (box.top + box.bottom) / 2
    const line = lines.find(
      (l) =>
        l.rotation === found.rotation &&
        Math.abs((l.box.top + l.box.bottom) / 2 - center) < Math.min(height, l.box.bottom - l.box.top) * 0.5 &&
        box.left <= l.box.right + height * 0.8 &&
        box.right >= l.box.left - height * 0.8,
    )
    if (line) {
      line.box.left = Math.min(line.box.left, box.left)
      line.box.right = Math.max(line.box.right, box.right)
      line.box.top = Math.min(line.box.top, box.top)
      line.box.bottom = Math.max(line.box.bottom, box.bottom)
    } else {
      lines.push({ box, rotation: found.rotation })
    }
  }
  return {
    rects: lines.map(({ box, rotation }) => toShownPage(fromLineBox(box, rotation), page.rawDims, pageRotation)),
    rotation: normalizeRotation(pageRotation + (textRotation ?? 0)),
  }
}

// ----- Going through the matches -----

/** The match to show first: the first on or after page `pageNumber`, else the first of all; -1 if none. */
export function firstFrom(results, pageNumber) {
  if (!results.length) return -1
  const index = results.findIndex((result) => result.pageNumber >= pageNumber)
  return index < 0 ? 0 : index
}

/**
 * The match after (direction 1) or before (-1) `current`, of `total`. Round
 * again from the end to the start only once the whole PDF has been read
 * (`done`): until then, more may come after the last one.
 */
export function stepIndex(current, total, direction, done) {
  if (!(total > 0)) return -1
  if (current < 0 || current >= total) return direction < 0 ? total - 1 : 0
  const next = current + (direction < 0 ? -1 : 1)
  if (next >= total) return done ? 0 : current
  if (next < 0) return done ? total - 1 : current
  return next
}
