// Finding words in a page's text, and where they are on the page (src/core/findText.js).
// Plain functions: no PDF, no browser. The real pages are checked in the browser (suite find).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firstFrom, findMatches, joinPageText, makeMatcher, matchBoxes, stepIndex, wordsAround } from '../../src/core/findText.js'

/** The matched strings of `query` in `text`. */
const found = (text, query, options) => {
  const matcher = makeMatcher(query, options)
  return matcher ? findMatches(text, matcher).map(({ start, end }) => text.slice(start, end)) : null
}

/** A text piece as PDF.js gives it: font size `size` at (x, y) (PDF units, y from the bottom), `width` long. */
const item = (str, x, y, { size = 10, width = str.length * size, hasEOL = false, fontName = 'F1', transform } = {}) => ({
  str, dir: 'ltr', width, height: size, transform: transform ?? [size, 0, 0, size, x, y], fontName, hasEOL,
})

/** A 612 x 792 page (US Letter) turned by `rotation`. */
const pageOf = (rotation = 0, styles = { F1: { fontFamily: 'sans-serif', ascent: 0.8, descent: -0.2, vertical: false } }) => ({
  styles, rotation, rawDims: { pageWidth: 612, pageHeight: 792, pageX: 0, pageY: 0 },
})

const near = (actual, expected, label) => {
  for (const key of Object.keys(expected)) assert.ok(Math.abs(actual[key] - expected[key]) < 1e-6, `${label} ${key}: ${actual[key]} is not ${expected[key]}`)
}

// ----- The page as one text -----

test('the pieces of a page are joined in order; a line end becomes a new line, marked content is skipped', () => {
  const page = joinPageText([item('Hello ', 0, 0), item('world', 0, 0, { hasEOL: true }), { type: 'beginMarkedContent' }, item('', 0, 0, { hasEOL: true }), item('Next', 0, 0)])
  assert.equal(page.text, 'Hello world\n\nNext')
  assert.deepEqual(page.pieces.map(({ start, end }) => [start, end]), [[0, 6], [6, 11], [13, 17]])
})

test('joined letters (one character for "ffi") are found as the separate letters', () => {
  const page = joinPageText([item('o\uFB03ce and \uFB01le', 0, 0)])
  assert.equal(page.text, 'office and file')
  assert.deepEqual(found(page.text, 'office'), ['office'])
  assert.deepEqual(found(page.text, '\uFB01le'), ['file'], 'the query may hold them too')
})

// ----- What is found -----

test('nothing to find: an empty query, only spaces, or not a string', () => {
  for (const query of ['', '   ', '\n', null, undefined, 42, {}]) assert.equal(makeMatcher(query), null, JSON.stringify(query))
})

test('upper and lower case are the same, unless Match case', () => {
  assert.deepEqual(found('Chapter 1, chapter 2, CHAPTER 3', 'chapter'), ['Chapter', 'chapter', 'CHAPTER'])
  assert.deepEqual(found('Chapter 1, chapter 2, CHAPTER 3', 'chapter', { matchCase: true }), ['chapter'])
  assert.deepEqual(found('Été et été', 'ÉTÉ'), ['Été', 'été'], 'also outside A to Z')
})

test('characters with a meaning in patterns are plain characters', () => {
  assert.deepEqual(found('At 10:30 or 10.30, (a+b) costs $75 [sic] a*b ^c', '10:30'), ['10:30'])
  assert.deepEqual(found('At 10:30 or 10.30', '10.30'), ['10.30'], 'the dot is a dot')
  assert.deepEqual(found('x (a+b) y', '(a+b)'), ['(a+b)'])
  assert.deepEqual(found('costs $75', '$75'), ['$75'])
  assert.deepEqual(found('[sic] a*b ^c \\d', '[sic]'), ['[sic]'])
  assert.deepEqual(found('[sic] a*b ^c \\d', 'a*b'), ['a*b'])
  assert.deepEqual(found('[sic] a*b ^c \\d', '\\d'), ['\\d'])
  assert.deepEqual(found('abc', 'a.c'), [])
})

test('spaces: several spaces or a line break count as one', () => {
  assert.deepEqual(found('a table or a\nlayout', 'or a layout'), ['or a\nlayout'])
  assert.deepEqual(found('or  a   layout', 'or a layout'), ['or  a   layout'])
  assert.deepEqual(found('or a layout', 'or   a  layout'), ['or a layout'])
  assert.deepEqual(found('the end', 'the '), ['the '], 'a space typed at the end is part of the search')
})

test('Whole words: not inside a longer word; a hyphen or a sign ends a word', () => {
  assert.deepEqual(found('order, ordered, reorder, order.', 'order', { wholeWords: true }), ['order', 'order'])
  assert.deepEqual(found('vue-pdf-annotator and PDFs', 'pdf', { wholeWords: true }), ['pdf'])
  assert.deepEqual(found('Ana’s file', 'Ana', { wholeWords: true }), ['Ana'])
  assert.deepEqual(found('café and cafés', 'café', { wholeWords: true }), ['café'], 'letters outside A to Z are letters')
  assert.deepEqual(found('x(a+b) and y(a+b)z', '(a+b)', { wholeWords: true }), ['(a+b)', '(a+b)'], 'an end that is not a letter needs no word end')
  assert.deepEqual(found('Basics', 'Basic', { wholeWords: true }), [])
  assert.deepEqual(found('Basics', 'Basic'), ['Basic'])
})

test('every match is found, one after the other, without overlaps', () => {
  assert.deepEqual(found('aaaa', 'aa'), ['aa', 'aa'])
  assert.deepEqual(findMatches('one two one', makeMatcher('one')), [{ start: 0, end: 3 }, { start: 8, end: 11 }])
})

test('accents are not ignored (a known limit)', () => {
  assert.deepEqual(found('café', 'cafe'), [])
})

// ----- The words around a match -----

test('the words around a match: whole words, spaces made single, … where it was cut', () => {
  const text = 'This document is open in the real library. Draw on it, mark the words, or write a\ncomment. Nothing you do is sent anywhere, and it is gone when you reload.'
  const start = text.indexOf('comment')
  const { before, after } = wordsAround(text, start, start + 7)
  // 40 characters on each side, then the cut word is dropped.
  assert.equal(before, '…Draw on it, mark the words, or write a ')
  assert.equal(after, '. Nothing you do is sent anywhere, and…')
  assert.deepEqual(wordsAround('Draw and comment', 9, 16), { before: 'Draw and ', after: '' }, 'nothing cut at the edges of the page')
})

// ----- Where a match is on the page -----

test('a match inside one piece of text: its box, as parts of the page', () => {
  // "Hello" at x = 100, baseline 700 from the bottom, 10 units high, 50 wide: 10 per letter.
  const page = joinPageText([item('Hello', 100, 700)])
  const { rects, rotation } = matchBoxes(page, pageOf(), 1, 4) // "ell"
  assert.equal(rotation, 0)
  assert.equal(rects.length, 1)
  // The top is the baseline minus the ascent (0.8 of the size), as the PDF.js text layer places it.
  near(rects[0], { x: 110 / 612, y: (792 - 700 - 8) / 792, width: 30 / 612, height: 10 / 792 }, 'box')
})

test('the letters are measured, when a way to measure is given', () => {
  // "iWi": the W is as wide as 4 i's. The piece is 60 units wide.
  const widths = { i: 1, W: 4 }
  const measure = (text) => [...text].reduce((sum, c) => sum + (widths[c] ?? 2), 0)
  const page = joinPageText([item('iWi', 0, 700, { width: 60 })])
  const { rects } = matchBoxes(page, pageOf(), 1, 2, { measure }) // "W"
  near(rects[0], { x: 10 / 612, width: 40 / 612 }, 'W')
})

test('a piece that measures 0 wide falls back to letters of equal width (no NaN)', () => {
  const page = joinPageText([item('abcd', 0, 700, { width: 40 })])
  const { rects } = matchBoxes(page, pageOf(), 2, 4, { measure: () => 0 })
  near(rects[0], { x: 20 / 612, width: 20 / 612 }, 'box')
})

test('a match over two pieces of one line is one box; over two lines, one box per line', () => {
  const page = joinPageText([
    item('Thursday ', 100, 700, { width: 90 }), item('at 10:30', 190, 700, { width: 80, hasEOL: true }),
    item('next line', 100, 680, { width: 90 }),
  ])
  const oneLine = matchBoxes(page, pageOf(), 0, 'Thursday at 10:30'.length)
  assert.equal(oneLine.rects.length, 1)
  near(oneLine.rects[0], { x: 100 / 612, width: 170 / 612 }, 'joined')
  const start = page.text.indexOf('10:30')
  const twoLines = matchBoxes(page, pageOf(), start, page.text.indexOf('line') + 4)
  assert.equal(twoLines.rects.length, 2)
  assert.ok(twoLines.rects[1].y > twoLines.rects[0].y, 'the second line is lower')
})

test('a page stored turned (Rotate 90, 180, 270): the box is turned with it', () => {
  const page = joinPageText([item('Hello', 100, 700)])
  const flat = matchBoxes(page, pageOf(0), 1, 4).rects[0]
  const turned = Object.fromEntries([90, 180, 270].map((r) => [r, matchBoxes(page, pageOf(r), 1, 4)]))
  assert.deepEqual([turned[90].rotation, turned[180].rotation, turned[270].rotation], [90, 180, 270])
  near(turned[90].rects[0], { x: 1 - flat.y - flat.height, y: flat.x, width: flat.height, height: flat.width }, '90')
  near(turned[180].rects[0], { x: 1 - flat.x - flat.width, y: 1 - flat.y - flat.height, width: flat.width, height: flat.height }, '180')
  near(turned[270].rects[0], { x: flat.y, y: 1 - flat.x - flat.width, width: flat.height, height: flat.width }, '270')
})

test('text written sideways on a normal page: running up, a tall box', () => {
  // As in the rotation test PDF: "0 1 -1 0 300 200 Tm" with a 14 point font.
  const page = joinPageText([item('Placeholder', 0, 0, { size: 14, width: 77, transform: [0, 14, -14, 0, 300, 200] })])
  const { rects, rotation } = matchBoxes(page, pageOf(), 0, 11)
  assert.equal(rotation, 270)
  assert.ok(rects[0].height * 792 > rects[0].width * 612 * 3, 'taller than wide')
  near(rects[0], { width: 14 / 612, height: 77 / 792 }, 'size')
})

test('a vertical font (style.vertical) turns the text a quarter more', () => {
  const styles = { F1: { fontFamily: 'serif', ascent: 0.8, vertical: true } }
  const page = joinPageText([item('縦書き', 300, 700, { width: 30 })])
  assert.equal(matchBoxes(page, pageOf(0, styles), 0, 3).rotation, 90)
})

test('without a measured font or an ascent in the PDF, the text layer default (0.8) is used', () => {
  const page = joinPageText([item('Hello', 100, 700)])
  const plain = matchBoxes(page, pageOf(0, { F1: { fontFamily: 'sans-serif' } }), 0, 5).rects[0]
  near(plain, { y: (792 - 700 - 8) / 792, height: 10 / 792 }, 'top')
  const fromPdf = matchBoxes(page, pageOf(0, { F1: { fontFamily: 'sans-serif', descent: -0.25 } }), 0, 5).rects[0]
  near(fromPdf, { y: (792 - 700 - 7.5) / 792 }, 'only a descent in the PDF: 1 + descent')
})

test('a measured font: placed and sized as the browser draws the text layer', () => {
  // Like Arial: 0.905 above the baseline and 0.212 below, per size. PDF.js puts the top of the
  // piece at the baseline minus 0.81 of the size; the browser's text box is 1.117 of the size,
  // centred on that line (the text layer has line-height 1).
  const page = joinPageText([item('Hello', 100, 700)])
  const fontBox = () => ({ ascent: 0.905, descent: 0.212 })
  const { rects } = matchBoxes(page, pageOf(), 0, 5, { fontBox })
  const top = 792 - 700 - 10 * (0.905 / 1.117)
  near(rects[0], { y: (top + (10 * (1 - 1.117)) / 2) / 792, height: 11.17 / 792, x: 100 / 612, width: 50 / 612 }, 'box')
  const ninety = matchBoxes(page, pageOf(0), 0, 5, { fontBox: () => ({ ascent: 0.9, descent: 0.1 }) }).rects[0]
  near(ninety, { y: (792 - 700 - 9) / 792, height: 10 / 792 }, 'a measured font wins over the PDF')
})

// ----- Going through the matches -----

test('the first match shown: the first on or after the page being read, else the first of all', () => {
  const results = [{ pageNumber: 1 }, { pageNumber: 3 }, { pageNumber: 3 }, { pageNumber: 6 }]
  assert.equal(firstFrom(results, 1), 0)
  assert.equal(firstFrom(results, 3), 1)
  assert.equal(firstFrom(results, 4), 3)
  assert.equal(firstFrom(results, 7), 0)
  assert.equal(firstFrom([], 2), -1)
})

test('next and previous: round again only once the whole PDF has been read', () => {
  assert.equal(stepIndex(2, 5, 1, true), 3)
  assert.equal(stepIndex(4, 5, 1, true), 0)
  assert.equal(stepIndex(4, 5, 1, false), 4, 'still reading: more may come after the last one')
  assert.equal(stepIndex(0, 5, -1, true), 4)
  assert.equal(stepIndex(0, 5, -1, false), 0)
  assert.equal(stepIndex(-1, 5, 1, true), 0)
  assert.equal(stepIndex(-1, 5, -1, true), 4)
  assert.equal(stepIndex(-1, 0, 1, true), -1)
  assert.equal(stepIndex(3, 0, 1, true), -1)
})
