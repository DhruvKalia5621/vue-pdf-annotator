// src/core/find.js
// ---------------------------------------------------------------------------
// The FIND SERVICE behind annotator.find() and friends: it reads the text of
// the pages, keeps the matches and which one is current, and tells about it
// (`find-change`). The matching and the boxes are in findText.js; scrolling
// to a match and the strip positions are the core's (it knows the views).
//
//   reading     Page by page from the first, a few pages at a time, so a long
//               PDF counts up while it reads and the page stays responsive.
//               The text of a page is read once per document (kept for the
//               next search).
//   one search  A new search (other words, other options, another PDF) stops
//               the one still running: its results never show up later.
//   the current The first match on or after the page being read; then
//               next / previous (round again once the whole PDF is read).
// ---------------------------------------------------------------------------
import { computed, onScopeDispose, reactive, shallowRef, watch } from 'vue'
import { findMatches, firstFrom, joinPageText, makeMatcher, matchBoxes, stepIndex, wordsAround } from './findText.js'
import { textTools } from '../pdf/textMeasure.js'

/** Pages read at the same time; after each group the page gets a moment to breathe. */
const PAGES_AT_ONCE = 20

/** The page text of a page that cannot be read (or has none). */
const NO_TEXT = { text: '', pieces: [], page: null }

const pause = () => new Promise((resolve) => setTimeout(resolve, 0))

/**
 * @param {object} deps
 * @param {import('vue').Ref} deps.pdfDocument - The open PDF.js document, or null.
 * @param {() => boolean} deps.isWaiting - true while a document is loading or waits for its password.
 * @param {() => number} deps.currentPage - The page being read.
 * @param {(name: string, payload: object) => void} deps.emit - Emit with the current source.
 * @param {(source: string, fn: Function) => any} deps.act
 * @param {() => string} deps.source - The source of the change being made now.
 * @param {(result: object) => object} deps.copy - A result for the outside world (adds `position`).
 * @param {(result: object) => Promise<any>} deps.reveal - Bring a match into view in the attached view (if hidden).
 */
export function createFindService({ pdfDocument, isWaiting, currentPage, emit, act, source, copy, reveal }) {
  const open = shallowRef(false)
  const query = shallowRef('')
  const matchCase = shallowRef(false)
  const wholeWords = shallowRef(false)
  const searching = shallowRef(false)
  const hasText = shallowRef(true)
  /** Every match: { index, pageNumber, start, end, text, before, after, rects, rotation }. */
  const results = shallowRef([])
  const current = shallowRef(-1)
  const total = computed(() => results.value.length)

  /** The words of the last search, for the bar when it opens again (closing clears the search). */
  let lastWords = ''

  /** Page number -> Promise of its text ({ text, pieces, page }), for the open document. */
  let pageTexts = new Map()
  /** Counts the searches: an older one stops when it sees a newer number. */
  let searchNumber = 0
  /** The promise of the search being made (find() returns it): { resolve } until it ends. */
  let waiting = null

  const state = reactive({ open, query, matchCase, wholeWords, total, current, searching, hasText })

  // ----- Telling about it -----
  let toldKey = ''
  function tell() {
    const result = results.value[current.value] ?? null
    const payload = { open: open.value, query: query.value, total: total.value, current: current.value, searching: searching.value, result: result && copy(result) }
    const key = JSON.stringify([payload.open, payload.query, payload.total, payload.current, payload.searching, matchCase.value, wholeWords.value])
    if (key === toldKey) return
    toldKey = key
    emit('find-change', payload)
  }

  /** End the search being waited for with these results (copies). */
  function settle(list) {
    const pending = waiting
    waiting = null
    pending?.resolve(list.map(copy))
  }

  // ----- Reading the pages -----
  function readPage(pdf, pageNumber) {
    if (!pageTexts.has(pageNumber)) {
      const promise = pdf
        .getPage(pageNumber)
        .then(async (page) => {
          const content = await page.getTextContent({ disableNormalization: true })
          const { rawDims } = page.getViewport({ scale: 1 })
          return { ...joinPageText(content.items), page: { styles: content.styles, rotation: page.rotate, rawDims } }
        })
        .catch(() => NO_TEXT) // a page that cannot be read has nothing to find; its own error shows when it is drawn
      pageTexts.set(pageNumber, promise)
    }
    return pageTexts.get(pageNumber)
  }

  /** The matches of one page (its text from readPage()). */
  function matchesOf(pageText, pageNumber, matcher, from) {
    if (!pageText.page) return []
    const tools = textTools() ?? {}
    return findMatches(pageText.text, matcher).map(({ start, end }, i) => ({
      index: from + i,
      pageNumber,
      start,
      end,
      text: pageText.text.slice(start, end).replace(/\s+/gu, ' '),
      ...wordsAround(pageText.text, start, end),
      ...matchBoxes(pageText, pageText.page, start, end, tools),
    }))
  }

  /**
   * Search the open document with the current words and options. Any search
   * still running stops. Resolves the waiting find() when done.
   */
  async function run(searchSource) {
    const number = ++searchNumber
    const matcher = makeMatcher(query.value, { matchCase: matchCase.value, wholeWords: wholeWords.value })
    const pdf = pdfDocument.value
    results.value = []
    current.value = -1
    if (!matcher || (!pdf && !isWaiting())) {
      searching.value = false
      tell()
      settle([])
      return
    }
    searching.value = true
    tell()
    if (!pdf) return // a document is on its way: the search runs when it opens (see the watcher below)

    const startPage = currentPage()
    const found = []
    let anyText = false
    const pageCount = pdf.numPages
    for (let first = 1; first <= pageCount; first += PAGES_AT_ONCE) {
      const numbers = Array.from({ length: Math.min(PAGES_AT_ONCE, pageCount - first + 1) }, (_, i) => first + i)
      const texts = await Promise.all(numbers.map((n) => readPage(pdf, n)))
      if (number !== searchNumber) return // a newer search took over
      texts.forEach((pageText, i) => {
        if (pageText.text.trim()) anyText = true
        found.push(...matchesOf(pageText, numbers[i], matcher, found.length))
      })
      const isLast = first + PAGES_AT_ONCE > pageCount
      act(searchSource, () => {
        results.value = found.slice()
        if (current.value < 0) {
          // The first on or after the page being read; once all is read, else the first of all.
          const index = found.findIndex((result) => result.pageNumber >= startPage)
          const pick = index >= 0 ? index : isLast ? firstFrom(found, startPage) : -1
          if (pick >= 0) {
            current.value = pick
            reveal(found[pick])
          }
        }
        if (isLast) {
          searching.value = false
          hasText.value = anyText
        }
        tell()
      })
      if (!isLast) await pause()
      if (number !== searchNumber) return
    }
    settle(found)
  }

  /** Start a search; the promise resolves with its results (copies), or [] when another search takes over. */
  function search(searchSource) {
    const previous = waiting
    const promise = new Promise((resolve) => (waiting = { resolve }))
    previous?.resolve([])
    run(searchSource)
    return promise
  }

  // ----- Another document: read it, and search it with the same words -----
  watch(
    pdfDocument,
    () => {
      pageTexts = new Map()
      hasText.value = true
      if (query.value) act('system', () => run('system'))
      else if (results.value.length) {
        results.value = []
        current.value = -1
        act('system', tell)
      }
    },
    { flush: 'sync' },
  )
  // A document that was on its way did not open (failed, or its password was not given).
  watch(isWaiting, (now) => {
    if (now || pdfDocument.value || !searching.value) return
    act('system', () => {
      searching.value = false
      tell()
    })
    settle([])
  })

  onScopeDispose(() => {
    searchNumber++
    settle([])
  })

  // ----- What the methods do -----

  /** find(words, options): a new search. @returns {Promise<object[]>} */
  function find(words, options) {
    if (typeof words !== 'string') {
      console.warn(`[vue-pdf-annotator] find(): the words to find must be a string, but got ${JSON.stringify(words) ?? String(words)}. Nothing is found.`)
      words = ''
    }
    if (typeof options?.matchCase === 'boolean') matchCase.value = options.matchCase
    if (typeof options?.wholeWords === 'boolean') wholeWords.value = options.wholeWords
    query.value = words
    if (words.trim()) lastWords = words
    return search(source())
  }

  /** Make match `index` the current one, and bring it into view (`show(result)`). @returns {Promise<object|null>} */
  async function goTo(index, show = reveal) {
    const result = results.value[index]
    if (!result) return null
    current.value = index
    tell()
    await show(result)
    return copy(result)
  }

  function step(direction, show) {
    const index = stepIndex(current.value, total.value, direction, !searching.value)
    return index < 0 ? Promise.resolve(null) : goTo(index, show)
  }

  function goToResult(index) {
    if (!Number.isInteger(index) || index < 0) {
      console.warn(`[vue-pdf-annotator] goToFindResult(): the match number must be a whole number from 0 (the first match), but got ${JSON.stringify(index) ?? String(index)}. Nothing changes.`)
      return Promise.resolve(null)
    }
    if (index >= total.value) {
      if (total.value) console.warn(`[vue-pdf-annotator] goToFindResult(): the match number must be a whole number from 0 to ${total.value - 1}, but got ${index}. Nothing changes.`)
      return Promise.resolve(null)
    }
    return goTo(index)
  }

  /** No search: the words, the matches and the marks go (the bar stays open or closed). */
  function clear() {
    searchNumber++
    query.value = ''
    results.value = []
    current.value = -1
    searching.value = false
    tell()
    settle([])
  }

  /** Open the find bar; with no search yet, search the last words again. */
  function openBar() {
    if (open.value) return
    open.value = true
    if (!query.value && lastWords) {
      query.value = lastWords
      search(source())
    } else tell()
  }

  /** Close the find bar: the search is cleared (its words are kept for the next opening). */
  function closeBar() {
    if (!open.value && !query.value) return
    open.value = false
    clear()
  }

  /** A match the user clicked on the page becomes the current one (no scrolling: it is under the pointer). */
  function pick(index) {
    if (!results.value[index] || current.value === index) return
    current.value = index
    tell()
  }

  return {
    state,
    results,
    current,
    find,
    next: (show) => step(1, show),
    previous: (show) => step(-1, show),
    goToResult,
    goTo,
    pick,
    clear,
    openBar,
    closeBar,
    /** The words to show in the bar when it opens. */
    lastWords: () => lastWords,
    snapshot: () => ({ ...state }),
  }
}
