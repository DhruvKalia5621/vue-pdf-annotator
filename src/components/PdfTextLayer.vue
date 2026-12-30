<!--
  src/components/PdfTextLayer.vue
  The PDF's real text, as invisible but SELECTABLE HTML exactly on top of the
  page drawing (PDF.js TextLayer). The viewer shows it while a text tool is
  active (Select text, or from code Highlight / Underline / Strikeout /
  Replace / Insert):

    drag across words  ->  the browser selects them  ->  on release, for every
    page the selection touches: { pageNumber, rects: one box per line, quote, rotation }
      Select text tool:  <PdfPages> offers Highlight / Underline / Strikeout / Replace
      Replace tool:      <PdfPages> asks for the new words at once
      Highlight / Underline / Strikeout tools:
                         one annotation of that type per page, at once

    click between words ->  a spot on that line: { pageNumber, geometry, before, after }
      Select text tool:  <PdfPages> offers Insert text
      Insert tool:       <PdfPages> asks for the new words at once
    (A click inside a word means its nearest end.)

  Only the words themselves catch the pointer. A drag that starts on an empty
  part of the page (or on a scanned page without text) does nothing: the
  text tools work on text only.

  Like canvases, the text layer is built only while the page is near the
  visible area, and thrown away when it scrolls far off.
-->
<script setup>
import { ref, computed, watch, inject, onBeforeUnmount } from 'vue'
import { TextLayer } from 'pdfjs-dist'
import { useInView } from '../composables/useInView.js'
import { ANNOTATIONS_KEY } from '../annotations/annotationStore.js'
import { TEXT_MARK_TYPES } from '../annotations/annotationModel.js'
import { fromLineBox, normalizeRotation, toLineBox } from '../annotations/textDirection.js'

const props = defineProps({
  pdfDocument: { type: Object, required: true },
  pageNumber: { type: Number, required: true },
  // Page zoom (1 = 100%). The text layer must match the canvas exactly.
  scale: { type: Number, required: true },
})

const context = inject(ANNOTATIONS_KEY, null)

const rootRef = ref(null)
const isNear = useInView(rootRef)
const tool = computed(() => context?.drawingType.value)
const isTextSelect = computed(() => tool.value === 'text-select')
// The selection previews the mark in yellow only for Highlight; the others show a plain blue selection.
const isPlainSelection = computed(() => tool.value !== 'highlight')

let textLayer = null
let renderId = 0 // newer renders make older, still-running ones stop

function clear() {
  renderId++
  textLayer?.cancel()
  textLayer = null
  rootRef.value?.replaceChildren()
}

async function render() {
  const myId = ++renderId
  textLayer?.cancel()
  const page = await props.pdfDocument.getPage(props.pageNumber)
  if (myId !== renderId || !rootRef.value) return

  const container = rootRef.value
  container.replaceChildren()
  textLayer = new TextLayer({
    textContentSource: page.streamTextContent({ includeMarkedContent: true, disableNormalization: true }),
    container,
    viewport: page.getViewport({ scale: props.scale }),
  })
  try {
    await textLayer.render()
  } catch {
    return // cancelled (zoom changed) or unreadable text: the page simply has no selectable text
  }
  if (myId !== renderId) return
  // PDF.js trick: while selecting, this element covers the gaps between words,
  // so the selection does not jump around when the pointer crosses empty space.
  const endOfContent = document.createElement('div')
  endOfContent.className = 'endOfContent'
  container.append(endOfContent)
}

watch(
  () => [props.pdfDocument, props.pageNumber, props.scale, isNear.value],
  ([, , , near]) => (near ? render() : clear()),
  { flush: 'post' },
)

onBeforeUnmount(() => {
  clear()
  document.removeEventListener('pointerup', onPointerUp)
})

// ---------------------------------------------------------------------------
// Turning the browser selection into marks (or an offer of them)
// ---------------------------------------------------------------------------

/** Where the press started: { x, y, spot } (spot: the text position under it, for Insert text), or null. */
let press = null
let finishFrame = 0

function onPointerDown(event) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  // The last click is not decided yet (the second press of a fast double click): decide once, at the end.
  // Deciding now would take the word this press selects, and its release would look like a single click.
  cancelAnimationFrame(finishFrame)
  // Read the spot now: while selecting, endOfContent covers the gaps between words.
  press = { x: event.clientX, y: event.clientY, spot: textSpotAt(event.clientX, event.clientY) }
  rootRef.value.classList.add('selecting')
  document.addEventListener('pointerup', onPointerUp, { once: true })
}

function onPointerUp(event) {
  rootRef.value?.classList.remove('selecting')
  const isClick = press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 4
  const spot = isClick ? press.spot : null
  press = null
  // Let the browser finish updating the selection first. (Only once for a fast double click.)
  cancelAnimationFrame(finishFrame)
  finishFrame = requestAnimationFrame(() => finishSelection(spot))
}

/** The gesture is over: words were selected, or (no selection) a spot was clicked. */
function finishSelection(spot) {
  if (!context) return
  const selection = document.getSelection()
  const isEmpty = !selection || selection.isCollapsed || !selection.rangeCount
  if (tool.value === 'insert') {
    // One spot is enough: after a small drag, where the drag ended.
    const end = isEmpty ? spot : { node: selection.focusNode, offset: selection.focusOffset }
    selection?.removeAllRanges()
    const insertion = insertionAt(end)
    if (insertion) context.startInsert?.(insertion)
  } else if (isTextSelect.value && isEmpty) {
    const insertion = insertionAt(spot)
    if (insertion) context.offerInsertion?.(insertion)
  } else {
    createHighlightsFromSelection()
  }
}

// ---------------------------------------------------------------------------
// Insert text: from a clicked point to a spot between two words
// ---------------------------------------------------------------------------

/** The text position under a point: { node, offset } or null. */
function textSpotAt(x, y) {
  // The standard function, or the older one of Safari.
  const position = document.caretPositionFromPoint?.(x, y)
  if (position) return { node: position.offsetNode, offset: position.offset }
  const range = document.caretRangeFromPoint?.(x, y)
  return range ? { node: range.startContainer, offset: range.startOffset } : null
}

/** How far the text of a node is turned on the screen: the page's own rotation plus the text's. */
function rotationOfText(node, layer) {
  const own = parseFloat(node.parentElement.style.getPropertyValue('--rotate')) || 0
  return normalizeRotation(Number(layer.dataset.mainRotation ?? 0) + own)
}

/** A line box (see textDirection.js) as fractions of the page: { x, y, width, height }. */
function toPageBox(box, rotation, pageRect) {
  const { left, top, right, bottom } = fromLineBox(box, rotation)
  return {
    x: (left - pageRect.left) / pageRect.width,
    y: (top - pageRect.top) / pageRect.height,
    width: (right - left) / pageRect.width,
    height: (bottom - top) / pageRect.height,
  }
}

/** How many text pieces on each side of the spot are read (to find its word and the words around it). */
const NEARBY_PIECES = 20
const isWordCharacter = (character) => /[\p{L}\p{M}\p{N}'’]/u.test(character ?? '')
const wordsOf = (text) => text.split(/\s+/).filter(Boolean)

/**
 * The insertion for a text position: a vertical line between two characters,
 * as tall as the text, plus up to three words on each side.
 * A position inside a word moves to the nearest end of that word. (A word may
 * be split over several elements, so the pieces are joined first.)
 */
function insertionAt(spot) {
  if (spot?.node?.nodeType !== Node.TEXT_NODE) return null
  const layer = spot.node.parentElement?.closest('.pdfpv-text-layer')
  if (!layer || layer.closest('.pdfpv-scroll') !== rootRef.value?.closest('.pdfpv-scroll')) return null

  const nodes = []
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.length) nodes.push(node)
  const index = nodes.indexOf(spot.node)
  if (index < 0) return null

  const rotation = rotationOfText(spot.node, layer)

  // Join the pieces around it; a new line counts as a space.
  let text = ''
  let previous = null
  const pieces = []
  for (const node of nodes.slice(Math.max(0, index - NEARBY_PIECES), index + NEARBY_PIECES + 1)) {
    const box = toLineBox(node.parentElement.getBoundingClientRect(), rotation)
    if (previous && Math.abs(box.top - previous.top) > Math.min(box.bottom - box.top, previous.bottom - previous.top) * 0.5) text += ' '
    pieces.push({ node, start: text.length })
    text += node.data
    previous = box
  }

  let at = pieces.find((piece) => piece.node === spot.node).start + spot.offset
  if (isWordCharacter(text[at - 1]) && isWordCharacter(text[at])) {
    let start = at
    let end = at
    while (isWordCharacter(text[start - 1])) start--
    while (isWordCharacter(text[end])) end++
    at = at - start < end - at ? start : end
  }

  /** The line box of one character of the joined text, or null. */
  const characterBox = (i) => {
    const piece = pieces.find(({ node, start }) => i >= start && i < start + node.length)
    if (!piece) return null
    const range = document.createRange()
    range.setStart(piece.node, i - piece.start)
    range.setEnd(piece.node, i - piece.start + 1)
    const rect = range.getClientRects()[0]
    return rect ? toLineBox(rect, rotation) : null
  }
  // Right after the letter before the spot; else right before the one after it; else next to a space.
  const isInk = (i) => Boolean(text[i]?.trim())
  const sides = [...(isInk(at - 1) ? ['before'] : []), ...(isInk(at) ? ['after'] : []), 'before', 'after']
  for (const side of sides) {
    const box = characterBox(side === 'before' ? at - 1 : at)
    if (!box || box.bottom <= box.top) continue
    const x = side === 'before' ? box.right : box.left
    return {
      pageNumber: Number(layer.dataset.pageNumber),
      geometry: { ...toPageBox({ ...box, left: x, right: x }, rotation, layer.getBoundingClientRect()), rotation },
      before: wordsOf(text.slice(0, at)).slice(-3).join(' '),
      after: wordsOf(text.slice(at)).slice(0, 3).join(' '),
    }
  }
  return null
}

/** Text nodes of `layer` that the range touches, each with the part of it that is selected. */
function selectedTextParts(range, layer) {
  const parts = []
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!range.intersectsNode(node)) continue
    const start = node === range.startContainer ? range.startOffset : 0
    const end = node === range.endContainer ? range.endOffset : node.length
    if (end <= start) continue
    const part = document.createRange()
    part.setStart(node, start)
    part.setEnd(node, end)
    parts.push({ text: node.data.slice(start, end), rects: [...part.getClientRects()], rotation: rotationOfText(node, layer) })
  }
  return parts
}

/**
 * Turn the selected text's screen boxes into one box per line, in page fractions.
 * PDF.js makes one element per text run, so a line usually arrives in pieces.
 * `rotation`: which way the text runs (the lines are put together in that direction).
 */
function linesFromParts(parts, layerRect, rotation) {
  const boxes = parts
    .flatMap((part) => part.rects)
    .filter((r) => r.width > 0.5 && r.height > 0.5)
    .map((r) => toLineBox(r, rotation))
    .sort((a, b) => a.top + a.bottom - (b.top + b.bottom) || a.left - b.left)

  const lines = []
  for (const box of boxes) {
    const height = box.bottom - box.top
    const center = (box.top + box.bottom) / 2
    // Same line = vertical centers close together, and horizontally touching (small gaps allowed).
    const line = lines.find((l) => Math.abs((l.top + l.bottom) / 2 - center) < Math.min(height, l.bottom - l.top) * 0.5 && box.left <= l.right + height * 0.8 && box.right >= l.left - height * 0.8)
    if (line) {
      line.left = Math.min(line.left, box.left)
      line.right = Math.max(line.right, box.right)
      line.top = Math.min(line.top, box.top)
      line.bottom = Math.max(line.bottom, box.bottom)
    } else {
      lines.push({ ...box })
    }
  }
  return lines.map((line) => toPageBox(line, rotation, layerRect))
}

/** The selected text as one readable string (pieces on different lines are joined by a space). */
function quoteFromParts(parts, rotation) {
  let quote = ''
  let previousTop = null
  for (const part of parts) {
    const top = part.rects[0] && toLineBox(part.rects[0], rotation).top
    if (quote && previousTop !== null && top !== undefined && Math.abs(top - previousTop) > 2) quote += ' '
    quote += part.text
    if (top !== undefined) previousTop = top
  }
  return quote.replace(/\s+/g, ' ').trim()
}

function createHighlightsFromSelection() {
  const selection = document.getSelection()
  if (!context || !selection || selection.isCollapsed || !selection.rangeCount) return
  const range = selection.getRangeAt(0)

  // The selection may run over several pages: every text layer of this viewer gets its share.
  const scroller = rootRef.value?.closest('.pdfpv-scroll')
  const layers = scroller ? [...scroller.querySelectorAll('.pdfpv-text-layer')] : [rootRef.value]

  const pages = []
  for (const layer of layers) {
    if (!layer || !range.intersectsNode(layer)) continue
    const parts = selectedTextParts(range, layer)
    const rotation = parts[0]?.rotation ?? 0
    const quote = quoteFromParts(parts, rotation)
    const rects = linesFromParts(parts, layer.getBoundingClientRect(), rotation)
    if (quote && rects.length) pages.push({ pageNumber: Number(layer.dataset.pageNumber), rects, quote, rotation })
  }
  selection.removeAllRanges() // the annotation layer shows the selection from now on (or the new marks)
  if (!pages.length) return

  if (isTextSelect.value) {
    context.offerTextSelection?.(pages)
    return
  }
  if (tool.value === 'replace') {
    context.startReplace?.(pages)
    return
  }
  const type = tool.value // highlight, underline or strikeout
  if (!TEXT_MARK_TYPES.includes(type)) return
  for (const { pageNumber, rects, quote, rotation } of pages) {
    context.onDrawEnd({ type, pageNumber, geometry: { rects, rotation }, content: { quote } })
  }
}
</script>

<template>
  <div
    ref="rootRef"
    class="pdfpv-text-layer"
    :class="{ 'is-text-select': isPlainSelection }"
    :data-page-number="pageNumber"
    :style="{ '--total-scale-factor': scale, '--scale-round-x': '1px', '--scale-round-y': '1px' }"
    @pointerdown="onPointerDown"
  />
</template>
