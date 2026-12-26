<!--
  src/components/PdfAnnotationLayer.vue
  The transparent layer that sits exactly on top of ONE page. Its jobs:

    1. SHOW    the saved annotations of this page.
    2. DRAW    new ones with the active drawing tool:
                 rectangle / ellipse                    drag a box
                 arrow                                  drag from tail to tip
                 freehand                               draw; the line is smoothed and simplified
                 text                                   click (box grows with the text) or drag (fixed width)
                 comment                                click: a pin, then <PdfPages> asks for its note
                 text-select, highlight,                nothing here: they work on the PDF's text only
                 underline, strikeout,                  (PdfTextLayer, on top of this layer)
                 replace, insert
    3. EDIT    with the Select tool: click to select, drag to move, drag a
               handle to resize, double-click a text (or a comment, a
               replacement, an insertion) to edit it.
    4. REPLAY  during a replay, a ring around the mark of the step shown
               (measured around everything the mark draws: a pin, a tag).

  It gets the shared annotation state from the viewer (provide/inject), so
  PdfPage and PdfScrollView do not have to pass it down.

  WHAT IS DRAWN WHERE:
    highlight SVG   highlights, blended with "multiply" so the text stays readable
    main SVG        rectangle, ellipse, arrow, freehand (viewBox 0 0 1 1 = the page)
    HTML            text boxes (they wrap), comment pins, the tags and carets of
                    replacements / insertions, the selection box and
                    its handles (pins and handles keep their size at every zoom)

  HOW DRAGGING WORKS (pointer events):
    pointerdown -> decide what the user is doing (draw / move / resize / deselect)
    pointermove -> update a LIVE PREVIEW only (cheap: nothing is saved yet)
    pointerup   -> commit ONCE: one change, one event
    Escape or pointercancel -> throw the preview away; nothing changes
-->
<script setup>
import { ref, computed, inject, nextTick, onBeforeUnmount, watch } from 'vue'
import PdfAnnotationShape from './PdfAnnotationShape.vue'
import PdfTextBox from './PdfTextBox.vue'
import PdfCommentPin from './PdfCommentPin.vue'
import PdfTextEditMark from './PdfTextEditMark.vue'
import PdfIcon from './PdfIcon.vue'
import { ANNOTATIONS_KEY } from '../annotations/annotationStore.js'
import { MAIN_COLOR_KEY } from '../annotations/styleControls.js'
import {
  pointerToNormalized,
  boundsFromPoints,
  isTooSmall,
  moveBounds,
  resizeBounds,
  boundsOfPoints,
  boxOf,
  fitGeometryToBounds,
  sameGeometry,
  simplifyPoints,
} from '../annotations/geometry.js'
import { defaultAppearance, isMovable, resizeMode, NOTE_TYPES, TEXT_EDIT_TYPES, TEXT_MARK_TYPES, TEXT_TOOL_TYPES } from '../annotations/annotationModel.js'

const props = defineProps({
  // Which page this layer belongs to (1-based).
  pageNumber: { type: Number, required: true },
  // The page size on screen in CSS pixels, and its zoom (from PdfPage's slot).
  width: { type: Number, default: 0 },
  height: { type: Number, default: 0 },
  scale: { type: Number, default: 1 },
})

// Shared state from PdfAnnotatorViewer. null if the layer is used on its own.
const context = inject(ANNOTATIONS_KEY, null)

/** Resize handles per resize mode (see resizeMode in annotationModel.js). */
const HANDLES = {
  box: ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'],
  sides: ['e', 'w'],
  none: [],
}

/** A box can't be resized smaller than this many screen pixels. */
const MIN_SIZE_PX = 8

const EMPTY = [] // one shared empty list, so pages without annotations allocate nothing

const rootRef = ref(null) // the layer element (needed to measure the page)

/** The page size in screen pixels (props first; measured as a fallback). */
function pagePixels() {
  if (props.width && props.height) return { width: props.width, height: props.height }
  const rect = rootRef.value?.getBoundingClientRect()
  return { width: rect?.width ?? 0, height: rect?.height ?? 0 }
}

// ---------------------------------------------------------------------------
// What to show
// ---------------------------------------------------------------------------

/** Saved annotations that belong to this page. */
const pageAnnotations = computed(() => context?.annotationsByPage.value.get(props.pageNumber) ?? EMPTY)

/** The annotation type the active tool draws ('rectangle', 'text', ...), or null. */
const drawingType = computed(() => context?.drawingType.value ?? null)

/** True with the Select tool: the layer reacts to clicks and drags on annotations. */
const isSelecting = computed(() => Boolean(context) && !drawingType.value)

/** The live preview of a move/resize in progress: { id, geometry, content? } or null. */
const preview = ref(null)

/** The text being edited: { id } for a saved one, or { id: null, draft } for a new one. */
const editing = ref(null)

/**
 * The annotations to draw: like pageAnnotations, but the one being dragged
 * shows its preview, and the one being restyled (a slider in the selection
 * menu) its unsaved look.
 */
const renderedAnnotations = computed(() => {
  const look = context?.lookPreview?.value ?? null
  if (!preview.value && !look) return pageAnnotations.value
  return pageAnnotations.value.map((annotation) => {
    let shown = annotation
    if (preview.value && annotation.id === preview.value.id) {
      shown = { ...shown, geometry: preview.value.geometry, content: preview.value.content ?? annotation.content }
    }
    if (look && annotation.id === look.id) shown = { ...shown, appearance: { ...shown.appearance, ...look.appearance } }
    return shown
  })
})

const highlights = computed(() => renderedAnnotations.value.filter((a) => a.type === 'highlight'))
const shapes = computed(() => renderedAnnotations.value.filter((a) => !['highlight', 'text', 'comment', 'insert'].includes(a.type)))
const texts = computed(() => renderedAnnotations.value.filter((a) => a.type === 'text'))
/** Replacements and insertions: their tag (and caret). The line through replaced words is one of the shapes. */
const textEdits = computed(() => renderedAnnotations.value.filter((a) => TEXT_EDIT_TYPES.includes(a.type)))
const comments = computed(() => renderedAnnotations.value.filter((a) => a.type === 'comment'))

/**
 * Annotations with replies get a small badge with their number (a pin is a comment already).
 * The badges sit in the page's right margin, like notes beside a proof, so they never
 * cover the words: level with the first line of a text mark, or the top edge of a shape.
 * Badges at the same height sit side by side.
 */
const badged = computed(() =>
  context?.commentBadges?.value === false ? EMPTY : renderedAnnotations.value.filter((a) => a.type !== 'comment' && a.replies?.length),
)
const TEXT_LINE_TYPES = [...TEXT_MARK_TYPES, ...TEXT_EDIT_TYPES]
const BADGE_SLOT_PX = 34 // the room one badge takes in the margin, its gap included
const BADGE_ROOM_PX = 22 // its height and a little gap: badges nearer than this would touch, so they go side by side
const BADGE_EDGE_PX = 8 // from the page's right edge
/** The height (a share of the page) a badge is centred on. */
function badgeLevel({ type, geometry }) {
  const line = TEXT_LINE_TYPES.includes(type) ? geometry.rects?.[0] : null
  return line ? line.y + line.height / 2 : geometry.y
}
/** Each badge's place: its height, and its slot in the margin (0 = by the edge, 1 = left of it, …). */
const badgePlaces = computed(() => {
  const placed = []
  const places = new Map()
  // In pixels, so it holds at every zoom: a share of the page that is BADGE_ROOM_PX tall now.
  const sameLevel = props.height ? BADGE_ROOM_PX / props.height : 0.02
  const byLevel = badged.value.map((annotation) => ({ id: annotation.id, level: badgeLevel(annotation) })).sort((a, b) => a.level - b.level)
  for (const { id, level } of byLevel) {
    const taken = new Set(placed.filter((other) => Math.abs(other.level - level) < sameLevel).map((other) => other.slot))
    let slot = 0
    while (taken.has(slot)) slot++
    placed.push({ level, slot })
    places.set(id, { level, slot })
  }
  return places
})
// The badge wears its mark's colour (its border and icon), so it is clear which mark it counts.
function badgeStyle(annotation) {
  const { level, slot } = badgePlaces.value.get(annotation.id) ?? { level: badgeLevel(annotation), slot: 0 }
  return {
    top: `${level * 100}%`,
    right: `${BADGE_EDGE_PX + slot * BADGE_SLOT_PX}px`,
    '--pdfpv-mark': annotation.appearance[MAIN_COLOR_KEY[annotation.type]] || undefined,
  }
}
// The number is everything said: the opening comment and the answers after it.
const commentsLabel = (count) => (count === 1 ? '1 comment' : `${count} comments`)
// At most "99+" on the badge, so it stays small; the title says the real number.
const BADGE_MAX = 99
const badgeCount = (count) => (count > BADGE_MAX ? `${BADGE_MAX}+` : String(count))

/** Select text tool: the boxes of THIS page waiting for Highlight / Underline / Strikeout (not saved). */
const pendingText = computed(() => context?.textSelection?.value?.pages.filter((part) => part.pageNumber === props.pageNumber) ?? EMPTY)

/** Select text tool: the clicked spot of THIS page waiting for "Insert text" (a blue caret, not saved), or null. */
const pendingInsertion = computed(() => {
  const spot = context?.textSelection?.value?.insertion
  if (spot?.pageNumber !== props.pageNumber) return null
  return { type: 'insert', geometry: spot.geometry, appearance: { strokeColor: SELECTED_TEXT_LOOK.fillColor, opacity: 1 } }
})

/** What is being typed in the note box on THIS page (a new comment, replacement or insertion; not saved yet), or null. */
const noteDraft = computed(() => context?.noteDrafts?.value.find((d) => d.pageNumber === props.pageNumber) ?? null)

/** Is this annotation locked (viewer read-only, or the annotation itself)? */
const isLocked = (annotation) => context?.isLocked(annotation) ?? false

const findOnPage = (id) => pageAnnotations.value.find((item) => item.id === id) ?? null

const percent = (value) => `${value * 100}%`

/**
 * What to draw for the selected annotation of THIS page, or null:
 *   { kind: 'box', style, handles }    an outline with handles on it
 *   { kind: 'ends', handles }          arrow: one handle on each end, no outline
 */
const selection = computed(() => {
  const id = context?.selectedId.value
  if (!id || editing.value?.id === id) return null
  const annotation = renderedAnnotations.value.find((item) => item.id === id)
  if (!annotation || ['comment', 'insert'].includes(annotation.type)) return null // pins and carets show their own selected state

  const locked = isLocked(annotation)
  const mode = resizeMode(annotation)

  if (mode === 'ends') {
    return {
      kind: 'ends',
      locked,
      handles: annotation.geometry.points.map((p, i) => ({
        name: i === 0 ? 'start' : 'end',
        style: { left: percent(p.x), top: percent(p.y) },
      })),
    }
  }

  const { x, y, width, height } = annotation.geometry
  return {
    kind: 'box',
    locked,
    style: { left: percent(x), top: percent(y), width: percent(width), height: percent(height) },
    handles: locked ? [] : HANDLES[mode],
  }
})

// ---------------------------------------------------------------------------
// Replay: a ring around the mark of the step shown
// ---------------------------------------------------------------------------

/** The space between the ring and the mark, in screen pixels. */
const RING_GAP_PX = 6

/** During a replay, the id of the mark of the step shown, if it is on this page. */
const replayId = computed(() => {
  const id = context?.replayMark?.value ?? null
  return id && findOnPage(id) ? id : null
})

/** Where the ring goes ({ left, top, width, height } in CSS), or null. */
const ring = ref(null)

/**
 * A mark can draw more than its geometry (a pin has a fixed size, a
 * replacement shows a tag), so the ring is measured around the mark's own
 * elements once they are drawn. In percent of the page, plus the gap.
 */
async function placeRing() {
  const id = replayId.value
  if (!id) {
    ring.value = null
    return
  }
  await nextTick()
  const root = rootRef.value
  if (!root || replayId.value !== id) return
  const page = root.getBoundingClientRect()
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const element of root.querySelectorAll('[data-annotation-id]')) {
    if (element.getAttribute('data-annotation-id') !== id || element.classList.contains('pdfpv-replay-ring')) continue
    const box = element.getBoundingClientRect()
    if (!box.width && !box.height) continue
    left = Math.min(left, box.left)
    top = Math.min(top, box.top)
    right = Math.max(right, box.right)
    bottom = Math.max(bottom, box.bottom)
  }
  if (left === Infinity || !page.width || !page.height) {
    ring.value = null
    return
  }
  const across = (value) => ((value - page.left) / page.width) * 100
  const down = (value) => ((value - page.top) / page.height) * 100
  ring.value = {
    left: `calc(${across(left)}% - ${RING_GAP_PX}px)`,
    top: `calc(${down(top)}% - ${RING_GAP_PX}px)`,
    width: `calc(${across(right) - across(left)}% + ${RING_GAP_PX * 2}px)`,
    height: `calc(${down(bottom) - down(top)}% + ${RING_GAP_PX * 2}px)`,
  }
}
// Again when the step, the zoom or the page's marks change.
watch(() => [replayId.value, props.width, props.height, pageAnnotations.value], placeRing, { immediate: true })

// ---------------------------------------------------------------------------
// Drawing a NEW annotation
// ---------------------------------------------------------------------------

/**
 * The annotation being drawn right now, or null:
 *   { type, start, current }   box-like types and arrow
 *   { type, points }           freehand
 */
const draft = ref(null)

// While the user drags, resizes, draws or types on this page, floating menus
// (the selection menu of <PdfPages>) step aside.
const busy = computed(() => Boolean(preview.value || editing.value || draft.value))
watch(busy, (value) => context?.setBusy?.(props.pageNumber, value))
onBeforeUnmount(() => context?.setBusy?.(props.pageNumber, false))

/** The light blue of selected text (Select text tool), before a mark is chosen. */
const SELECTED_TEXT_LOOK = { fillColor: '#2563eb', fillOpacity: 0.22, opacity: 1 }

/** Light dashed box shown while dragging out a text box. */
const TEXT_DRAFT_LOOK = { strokeColor: '#64748b', strokeWidth: 1, fillColor: null, fillOpacity: 0, opacity: 1 }

/** The look of a NEW annotation of this type: the tool style (falls back to the defaults). */
const lookFor = (type) => context?.toolStyles?.value[type] ?? defaultAppearance(type)

/** The draft as something <PdfAnnotationShape> can draw. */
const draftShape = computed(() => {
  const d = draft.value
  if (!d) return null
  switch (d.type) {
    case 'freehand':
      return d.points.length > 1
        ? { type: 'freehand', geometry: { ...boundsOfPoints(d.points), points: d.points }, appearance: lookFor('freehand') }
        : null
    case 'arrow':
      return d.start.x === d.current.x && d.start.y === d.current.y
        ? null
        : { type: 'arrow', geometry: { ...boundsOfPoints([d.start, d.current]), points: [d.start, d.current] }, appearance: lookFor('arrow') }
    case 'text':
      return { type: 'rectangle', geometry: boundsFromPoints(d.start, d.current), appearance: TEXT_DRAFT_LOOK }
    default:
      return { type: d.type, geometry: boundsFromPoints(d.start, d.current), appearance: lookFor(d.type) }
  }
})

function startDrawing(event, type) {
  event.preventDefault() // no text selection / image dragging while drawing
  capturePointer(event)
  const start = pointerToNormalized(event, rootRef.value)
  draft.value = type === 'freehand' ? { type, points: [start] } : { type, start, current: start }
  listenForEscape()
}

function updateDrawing(event) {
  const d = draft.value
  if (d.type === 'freehand') {
    // Coalesced events: all the positions the pointer passed through since the
    // last frame, so fast strokes stay smooth instead of becoming straight segments.
    const events = event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event]
    for (const e of events) d.points.push(pointerToNormalized(e, rootRef.value))
  } else {
    d.current = pointerToNormalized(event, rootRef.value)
  }
}

function finishDrawing(event) {
  const d = draft.value
  const pixels = pagePixels()
  if (d.type !== 'freehand') d.current = pointerToNormalized(event, rootRef.value)
  cancelInteraction()

  const pageNumber = props.pageNumber
  switch (d.type) {
    case 'freehand': {
      const points = simplifyPoints(d.points, pixels)
      if (isTooSmall(boundsOfPoints(points), pixels, 3) && points.length < 3) return // a tap, not a stroke
      context.onDrawEnd({ type: 'freehand', pageNumber, geometry: { points } })
      return
    }
    case 'arrow': {
      const length = Math.hypot((d.current.x - d.start.x) * pixels.width, (d.current.y - d.start.y) * pixels.height)
      if (length < 6) return
      context.onDrawEnd({ type: 'arrow', pageNumber, geometry: { points: [d.start, d.current] } })
      return
    }
    case 'text': {
      // A click places a box that grows with the text; a drag fixes the width.
      const bounds = boundsFromPoints(d.start, d.current)
      const isClick = bounds.width * pixels.width < 8
      editing.value = {
        id: null,
        draft: {
          geometry: isClick ? { x: d.start.x, y: d.start.y, width: 0, height: 0 } : { ...bounds, height: 0 },
          appearance: lookFor('text'),
          content: { text: '', autoSize: isClick },
        },
      }
      return
    }
    default: {
      // rectangle, ellipse. Ignore accidental clicks (< 4px).
      const bounds = boundsFromPoints(d.start, d.current)
      if (!isTooSmall(bounds, pixels)) context.onDrawEnd({ type: d.type, pageNumber, geometry: bounds })
    }
  }
}

// ---------------------------------------------------------------------------
// Text editing
// ---------------------------------------------------------------------------

function startTextEditing(annotation) {
  if (isLocked(annotation)) return
  context.onSelect(annotation.id)
  editing.value = { id: annotation.id }
}

/** The text box finished editing: create, update or (when emptied) delete. */
function onTextCommit({ text, size }) {
  const current = editing.value
  editing.value = null
  if (!current) return

  if (current.id === null) {
    if (!text.trim()) return // nothing typed: nothing created
    const { x, y } = current.draft.geometry
    context.onDrawEnd({
      type: 'text',
      pageNumber: props.pageNumber,
      geometry: { x, y, width: size.width, height: size.height },
      content: { text, autoSize: current.draft.content.autoSize },
    })
    return
  }

  const annotation = findOnPage(current.id)
  if (!annotation) return
  if (!text.trim()) {
    context.onDelete(current.id) // emptied: an empty text annotation is useless
    return
  }
  const sizeChanged = Math.abs(size.width - annotation.geometry.width) > 1e-6 || Math.abs(size.height - annotation.geometry.height) > 1e-6
  if (text !== annotation.content.text || sizeChanged) {
    context.onUpdate(current.id, { content: { text }, geometry: { width: size.width, height: size.height } })
  }
}

// ---------------------------------------------------------------------------
// Selecting, moving and resizing an EXISTING annotation (Select tool)
// ---------------------------------------------------------------------------

/**
 * The move/resize in progress, or null:
 * { mode: 'move'|'resize', id, type, handle, startPointer, startGeometry, geometry, content? }
 */
let interaction = null

/** Start moving the annotation, or resizing it by `handle`. */
function startEditing(mode, annotation, handle, event) {
  event.preventDefault() // no text selection while dragging
  capturePointer(event)
  const startGeometry = JSON.parse(JSON.stringify(annotation.geometry)) // plain deep copy (points / rects included)
  interaction = {
    mode,
    id: annotation.id,
    type: annotation.type,
    handle,
    startPointer: pointerToNormalized(event, rootRef.value),
    startGeometry,
    geometry: startGeometry,
  }
  preview.value = { id: annotation.id, geometry: startGeometry }
  listenForEscape()
}

/** Update the live preview while the pointer moves. Nothing is saved yet. */
function updateEditing(event) {
  const pointer = pointerToNormalized(event, rootRef.value)
  const start = interaction.startGeometry
  let geometry
  let content

  if (interaction.mode === 'move') {
    // Move by how far the pointer travelled since the drag began.
    const bounds = moveBounds(boxOf(start), pointer.x - interaction.startPointer.x, pointer.y - interaction.startPointer.y)
    geometry = fitGeometryToBounds(start, bounds)
  } else if (interaction.handle === 'start' || interaction.handle === 'end') {
    // Arrow: the dragged end follows the pointer.
    const points = start.points.map((p) => ({ ...p }))
    points[interaction.handle === 'start' ? 0 : 1] = pointer
    geometry = { ...boundsOfPoints(points), points }
  } else {
    // Resize: the smallest allowed size, converted from pixels to page fractions.
    const pixels = pagePixels()
    const min = { width: MIN_SIZE_PX / (pixels.width || 1), height: MIN_SIZE_PX / (pixels.height || 1) }
    geometry = fitGeometryToBounds(start, resizeBounds(boxOf(start), interaction.handle, pointer, min))
    if (interaction.type === 'text') content = { ...findOnPage(interaction.id)?.content, autoSize: false } // the width is now fixed
  }

  interaction.geometry = geometry
  interaction.content = content
  preview.value = { id: interaction.id, geometry, content }
}

/** The drag ended: save the result ONCE (if anything actually changed). */
function finishEditing() {
  const { id, type, mode, handle, startGeometry, geometry } = interaction

  // A resized text wraps differently: read its new height from the screen before the preview goes away.
  let textHeight = null
  if (type === 'text' && mode === 'resize') {
    const element = rootRef.value?.querySelector(`[data-annotation-id="${CSS.escape(id)}"]`)
    if (element) textHeight = element.offsetHeight / (rootRef.value.clientHeight || 1)
  }

  cancelInteraction()
  if (sameGeometry(startGeometry, geometry)) return

  if (handle === 'start' || handle === 'end') {
    context.onUpdate(id, { geometry: { points: geometry.points } })
  } else if (type === 'text' && mode === 'resize') {
    context.onUpdate(id, {
      geometry: { x: geometry.x, width: geometry.width, height: textHeight ?? geometry.height },
      content: { autoSize: false },
    })
  } else {
    // Only the box: arrow / freehand points follow automatically (see patchAnnotation).
    context.onUpdate(id, { geometry: boxOf(geometry) })
  }
}

// ---------------------------------------------------------------------------
// Pointer events (one set of handlers for every job)
// ---------------------------------------------------------------------------

function onPointerDown(event) {
  if (!context || draft.value || interaction) return
  // For a mouse, only the left button works. Touch and pen have no buttons.
  if (event.pointerType === 'mouse' && event.button !== 0) return
  // Clicks inside the text being typed belong to the text field.
  if (event.target.closest?.('.pdfpv-text.is-editing')) return
  // Typing somewhere: this click only ends the typing (the field's blur saves it).
  if (editing.value) return

  const type = drawingType.value
  const shapeElement = event.target.closest?.('[data-annotation-id]')

  // Comment tool: a click on a pin edits its note; anywhere else places a new pin.
  if (type === 'comment') {
    event.preventDefault()
    const existing = shapeElement && findOnPage(shapeElement.getAttribute('data-annotation-id'))
    if (existing?.type === 'comment') {
      context.onSelect(existing.id)
      context.editNote?.(existing.id)
    } else {
      context.startComment?.(props.pageNumber, pointerToNormalized(event, rootRef.value))
    }
    return
  }

  // Text tool on an existing text: edit it instead of creating a new one.
  if (type === 'text' && shapeElement) {
    const annotation = findOnPage(shapeElement.getAttribute('data-annotation-id'))
    if (annotation?.type === 'text') {
      event.preventDefault()
      startTextEditing(annotation)
      return
    }
  }

  // The text tools work on the PDF's words only (the text layer above): empty space does nothing.
  if (TEXT_TOOL_TYPES.includes(type)) return

  if (type) {
    startDrawing(event, type)
    return
  }

  // Select tool: what did the pointer land on? (shapes and handles carry data attributes)
  const handleElement = event.target.closest?.('[data-handle]')

  if (handleElement) {
    // A resize handle (only the selected, unlocked annotation has them).
    const annotation = renderedAnnotations.value.find((item) => item.id === context.selectedId.value)
    if (annotation && !isLocked(annotation)) startEditing('resize', annotation, handleElement.getAttribute('data-handle'), event)
  } else if (shapeElement) {
    const annotation = findOnPage(shapeElement.getAttribute('data-annotation-id'))
    if (!annotation) return
    context.onSelect(annotation.id)
    focusViewer()
    // Locked annotations can be selected (to read them) but not moved; highlights never move.
    if (!isLocked(annotation) && isMovable(annotation)) startEditing('move', annotation, null, event)
    else event.preventDefault()
  } else if (!context.pickFoundWord?.(props.pageNumber, pointerToNormalized(event, rootRef.value))) {
    context.onSelect(null) // clicked empty page: deselect
  }
}

function onPointerMove(event) {
  if (draft.value) updateDrawing(event)
  else if (interaction) updateEditing(event)
}

function onPointerUp(event) {
  if (draft.value) finishDrawing(event)
  else if (interaction) finishEditing()
}

/** Select tool: double-click a text to edit it. */
function onDoubleClick(event) {
  if (!isSelecting.value || editing.value) return
  // The first click captured the pointer (to drag), so the browser reports this
  // double-click on the LAYER. Ask what is really under the pointer instead.
  const under = document.elementFromPoint(event.clientX, event.clientY)
  const element = under?.closest?.('[data-annotation-id]')
  const annotation = element && findOnPage(element.getAttribute('data-annotation-id'))
  if (annotation?.type === 'text') startTextEditing(annotation)
  else if (NOTE_TYPES.includes(annotation?.type)) context.editNote?.(annotation.id)
}

/** Keep receiving move/up events even if the pointer leaves the page while dragging. */
function capturePointer(event) {
  try {
    rootRef.value.setPointerCapture(event.pointerId)
  } catch {
    /* some browsers refuse capture for synthetic events: dragging still works */
  }
}

/**
 * The viewer listens for keys (Delete, Esc). Keys only reach it when focus is
 * inside it, so after selecting we move focus to the viewer's outer element.
 */
function focusViewer() {
  rootRef.value?.closest('.pdfpv')?.focus({ preventScroll: true })
}

// ---------------------------------------------------------------------------
// Cancelling
// ---------------------------------------------------------------------------

/** Escape cancels the drag in progress. (Capture phase + stopPropagation: the viewer's own Esc, "deselect", then does not also fire.) */
function onKeyDown(event) {
  if (event.key === 'Escape' && (draft.value || interaction)) {
    event.stopPropagation()
    cancelInteraction()
  }
}

function listenForEscape() {
  window.addEventListener('keydown', onKeyDown, true)
}

/** Throw away whatever is being dragged: new shape, move or resize. */
function cancelInteraction() {
  draft.value = null
  interaction = null
  preview.value = null
  window.removeEventListener('keydown', onKeyDown, true)
}

onBeforeUnmount(cancelInteraction)
</script>

<template>
  <div
    ref="rootRef"
    class="pdfpv-annot-layer"
    :class="{
      'is-drawing': Boolean(drawingType),
      'is-selecting': isSelecting,
      'is-text-tool': drawingType === 'text',
      [`is-tool-${drawingType}`]: Boolean(drawingType),
    }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="cancelInteraction"
    @dblclick="onDoubleClick"
  >
    <!--
      viewBox="0 0 1 1" + preserveAspectRatio="none": the whole page is a 1x1 box
      that is stretched to the page size. So NORMALIZED coordinates (0 to 1) can be
      used directly as SVG coordinates, at any zoom.
    -->
    <svg class="pdfpv-annot-svg pdfpv-annot-svg--highlights" viewBox="0 0 1 1" preserveAspectRatio="none">
      <PdfAnnotationShape
        v-for="annotation in highlights"
        :key="annotation.id"
        :annotation="annotation"
        :data-annotation-id="annotation.id"
        :class="{ 'is-locked': isLocked(annotation) }"
      />
      <!-- Selected text waiting for a choice (Select text tool) -->
      <g v-for="(part, i) in pendingText" :key="`pending-${i}`" class="pdfpv-text-pending">
        <rect
          v-for="(rect, j) in part.rects"
          :key="j"
          :x="rect.x"
          :y="rect.y"
          :width="rect.width"
          :height="rect.height"
          :fill="SELECTED_TEXT_LOOK.fillColor"
          :fill-opacity="SELECTED_TEXT_LOOK.fillOpacity"
        />
      </g>
    </svg>

    <svg class="pdfpv-annot-svg" viewBox="0 0 1 1" preserveAspectRatio="none">
      <PdfAnnotationShape
        v-for="annotation in shapes"
        :key="annotation.id"
        :annotation="annotation"
        :page-size="{ width, height }"
        :data-annotation-id="annotation.id"
        :class="{ 'is-locked': isLocked(annotation) }"
      />
      <PdfAnnotationShape v-if="draftShape" :annotation="draftShape" :page-size="{ width, height }" draft />
      <PdfAnnotationShape v-if="noteDraft?.type === 'replace'" :annotation="noteDraft" draft />
    </svg>

    <!-- Text annotations (HTML, so they can wrap) and the text being typed -->
    <PdfTextBox
      v-for="annotation in texts"
      :key="annotation.id"
      :annotation="annotation"
      :scale="scale"
      :editing="editing?.id === annotation.id"
      :data-annotation-id="annotation.id"
      :class="{ 'is-locked': isLocked(annotation) }"
      @commit="onTextCommit"
      @fit="(size) => context?.onFitText(annotation.id, size)"
    />
    <PdfTextBox v-if="editing && editing.id === null" :annotation="editing.draft" :scale="scale" editing @commit="onTextCommit" />

    <!-- Replacements and insertions: the new words in a tag, and the caret -->
    <PdfTextEditMark
      v-for="annotation in textEdits"
      :key="annotation.id"
      :annotation="annotation"
      :page-width="width" :page-height="height"
      :selected="context?.selectedId.value === annotation.id"
      :data-annotation-id="annotation.id"
      :class="{ 'is-locked': isLocked(annotation) }"
    />
    <PdfTextEditMark v-if="pendingInsertion" :annotation="pendingInsertion" :page-width="width" :page-height="height" draft />
    <PdfTextEditMark v-if="noteDraft?.type === 'insert'" :annotation="noteDraft" :page-width="width" :page-height="height" draft />

    <!-- Comment pins (above everything else), and the one whose note is being typed -->
    <PdfCommentPin
      v-for="annotation in comments"
      :key="annotation.id"
      :annotation="annotation"
      :selected="context?.selectedId.value === annotation.id"
      :data-annotation-id="annotation.id"
      :class="{ 'is-locked': isLocked(annotation) }"
    />
    <PdfCommentPin v-if="noteDraft?.type === 'comment'" :annotation="noteDraft" draft />

    <!-- Annotations with a conversation: how many comments it has; a click shows them -->
    <button
      v-for="annotation in badged"
      :key="`badge-${annotation.id}`"
      type="button"
      class="pdfpv-comment-badge"
      :class="{ 'is-resolved': Boolean(annotation.resolved), 'is-selected': context?.selectedId.value === annotation.id }"
      :style="badgeStyle(annotation)"
      :title="commentsLabel(annotation.replies.length) + (annotation.resolved ? ', resolved' : '')"
      :aria-label="`${commentsLabel(annotation.replies.length)}: show them`"
      :data-comment-badge="annotation.id"
      @pointerdown.stop
      @click.stop="context?.openComments(annotation.id)"
    >
      <PdfIcon :name="annotation.resolved ? 'check' : 'message'" :size="11" />
      <span>{{ badgeCount(annotation.replies.length) }}</span>
    </button>

    <!-- Replay: the ring around the mark of the step shown (it is last, so the mark itself comes first) -->
    <div v-if="ring" class="pdfpv-replay-ring" :data-annotation-id="replayId" :style="ring" aria-hidden="true" />

    <!-- Selection: an outline with handles, or (arrow) a handle on each end -->
    <div
      v-if="selection?.kind === 'box'"
      class="pdfpv-selection"
      :class="{ 'is-locked': selection.locked }"
      :style="selection.style"
    >
      <span
        v-for="handle in selection.handles"
        :key="handle"
        class="pdfpv-handle"
        :class="`pdfpv-handle--${handle}`"
        :data-handle="handle"
      />
    </div>
    <template v-else-if="selection?.kind === 'ends'">
      <span
        v-for="handle in selection.handles"
        :key="handle.name"
        class="pdfpv-handle pdfpv-handle--end"
        :class="{ 'is-locked': selection.locked }"
        :style="handle.style"
        :data-handle="selection.locked ? undefined : handle.name"
      />
    </template>
  </div>
</template>
