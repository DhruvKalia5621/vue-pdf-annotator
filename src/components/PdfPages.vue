<!--
  src/components/PdfPages.vue
  BUILDING BLOCK: the pages of an annotator instance, with everything that
  happens on them: rendering, drawing, selecting, moving, text editing,
  highlighting, the Delete / Esc keys, and the loading / error / empty states.

    const annotator = createPdfAnnotator({ src: '/file.pdf' })
    <PdfPages :annotator="annotator" style="height: 600px" />

  It fills its parent's height: give the parent (or the block) a height.
  Layout, zoom, page and tool all come from the instance, so change them with
  its methods (annotator.setZoom(1.5), annotator.setTool('arrow'), ...).

  Slots (all optional):
    #loading                  while the PDF opens
    #password-prompt="{ incorrect, submit, cancel }"
                              a protected PDF waits for its password: your own
                              box instead of ours (submit(password), cancel())
    #error="{ message, passwordCancelled, retryPassword }"
                              when it failed (passwordCancelled: the password
                              question was cancelled; retryPassword() asks again)
    #empty                    when no PDF is given
    #selection-menu="{ annotation, locked, readOnly, placement, update, preview, remove, close, editNote, canReply, reply, comment }"
                              the buttons of the floating menu next to the
                              selected annotation (our box stays around them)
    #selection-popover="{ ...same }"
                              your own component instead of the whole menu:
                              we only place it (below, or above when there is no room)

    #text-selection-menu="{ text, pages, highlight, underline, strikeout, replace, close }"
                              the buttons of the menu over text picked with
                              the Select text tool (our box stays around them)
    #text-insert-menu="{ pageNumber, before, after, insert, close }"
                              the same, after a click BETWEEN words (ours has one
                              button: Insert text). With your own
                              #text-selection-menu and without this slot, a click
                              between words offers nothing.
    #scroll-mark="{ marks, color, resolved, selected }"
                              your own look for one line of the strip next to the
                              scrollbar (scroll-marks); a click on it still goes there

  Replace / Insert text: the new words are typed in the same small box as a
  comment's note; nothing is created until it is saved.

  Comments: with the Comment tool a click places a pin, and a small box asks
  for its note (it is created only when saved). Double-click a pin, or click
  it with the Comment tool, to edit the note. The box sits where the menu does.

  Comments on any annotation: the menu's Comment button (or, with
  comment-after-draw, a new shape at once) opens the same box next to it; what
  is typed becomes the first reply of its conversation. A shape with replies
  shows a small badge with their number (comment-badges).
  comment-after-draw="required": closing that box without a comment takes the
  new drawing back.

  After a drawing: with keep-tool (the default) the tool stays. Without it, the
  tool goes back to Select and the new annotation is selected, except for the
  freehand pen, Select text, and a tool kept with setTool(id, { keep: true })
  (the toolbar: a double-click). Esc with nothing selected also goes back to Select.

  scroll-marks: a thin strip next to the scrollbar with one line per mark, at
  its place in the whole PDF (PdfScrollMarks). true, or 'comments' for only the
  marks with a comment. Off by default; the full viewer turns it on.

  Find in the PDF: the words found (annotator.find(), or a find bar) are marked
  on the pages, the current one with a ring, and on the strip (scroll-marks).
  With the Select tool, a click on a found word offers the text menu, as if it
  was selected. Ctrl+F opens the find bar, where there is one (<PdfFindBar>, or
  the full viewer's); otherwise the browser's own Find stays.

  Several <PdfPages> may show the same instance; goToPage() scrolls the one
  created last. The selection menu shows in one of them: the one pressed in
  last, if it shows the annotation.

  renderPage() mounts it with SINGLE_PAGE_KEY: then it shows ONE page fitted to
  its box (PdfSinglePageView), with a page and size of its own: goToPage()
  and the zoom do not reach it, and it does not change the current page.
-->
<script setup>
import { computed, inject, onBeforeUnmount, provide, reactive, readonly, ref, shallowRef, useSlots, watch } from 'vue'
import PdfScrollView from './PdfScrollView.vue'
import PdfSinglePageView from './PdfSinglePageView.vue'
import PdfScrollMarks from './PdfScrollMarks.vue'
import PdfSelectionMenu from './PdfSelectionMenu.vue'
import PdfCommentEditor from './PdfCommentEditor.vue'
import PdfTextSelectionMenu from './PdfTextSelectionMenu.vue'
import PdfPasswordPrompt from './PdfPasswordPrompt.vue'
import PdfIcon from './PdfIcon.vue'
import { unionBounds } from '../annotations/geometry.js'
import { NOTE_TYPES } from '../annotations/annotationModel.js'
import { DEFAULT_COLORS } from '../constants.js'
import { MAIN_COLOR_KEY } from '../annotations/styleControls.js'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator, TOP_INSET_KEY, SINGLE_PAGE_KEY } from '../core/context.js'
import { clamp } from '../utils/clamp.js'
import { ANNOTATIONS_KEY } from '../annotations/annotationStore.js'
import { handleAnnotationKey } from '../utils/annotationKeys.js'
import { slotShows } from '../utils/slots.js'

const props = defineProps({
  // The instance to show. Optional when a parent called provideAnnotator().
  annotator: { type: Object, default: null },
  // 'light' | 'dark' | 'amber'. Ignored inside <PdfAnnotatorViewer> (it has its own).
  theme: { type: String, default: 'light' },
  // Show the floating menu next to the selected annotation.
  selectionMenu: { type: Boolean, default: true },
  // The colors its Color button offers (any CSS colors).
  colors: { type: Array, default: () => DEFAULT_COLORS },
  // Right after the user draws a shape or marks words, open the box for a comment on it.
  //   true        Esc or a click elsewhere skips it
  //   'required'  Esc or a click elsewhere takes the drawing back
  commentAfterDraw: { type: [Boolean, String], default: false, validator: (value) => typeof value === 'boolean' || value === 'required' },
  // Keep the tool after each drawing (true), or go back to Select and select the new
  // annotation (false). The freehand pen and a kept tool always stay.
  keepTool: { type: Boolean, default: true },
  // A small badge with the number of comments on every annotation that has some.
  commentBadges: { type: Boolean, default: true },
  // A strip next to the scrollbar with one line per mark: true, or 'comments' for only the marks with a comment.
  scrollMarks: { type: [Boolean, String], default: false, validator: (value) => typeof value === 'boolean' || value === 'comments' },
  // Ctrl + wheel and a touchpad pinch zoom the pages, around the pointer. false: the browser zooms the website.
  wheelZoom: { type: Boolean, default: true },
})

// What comment-after-draw asks about: drawn shapes and marked words (a text box is typed
// already; pins and text edits have their own note). Not the freehand pen: a word or a
// sketch takes several strokes, and a box after each one would be in the way. A stroke
// still gets one with its menu's Comment button.
const COMMENT_AFTER_DRAW_TYPES = ['rectangle', 'ellipse', 'arrow', 'highlight', 'underline', 'strikeout']
// Tools that stay after a drawing even without keep-tool: Select text is a way of
// working, not one drawing; and a word or a sketch takes several pen strokes.
const STAYING_TOOLS = ['select', 'text-select', 'freehand']

const slots = useSlots()
const annotator = useAnnotator(props.annotator, '<PdfPages>')
const internal = annotator[INTERNAL]
const state = annotator.state
/** Read-only, or a replay is on: the user can only look. */
const viewOnly = internal.viewOnly

// A protected PDF: what the password box (ours or #password-prompt) gets.
const passwordProps = computed(() => ({
  incorrect: state.passwordPrompt === 'incorrect',
  submit: (password) => internal.act('user', () => annotator.submitPassword(password)),
  cancel: () => internal.act('user', () => annotator.cancelPassword()),
}))

// What the error message (ours or #error) gets. After a cancelled password: a way back.
const errorProps = computed(() => ({
  message: state.errorMessage,
  passwordCancelled: state.passwordCancelled,
  retryPassword: () => internal.act('user', () => annotator.retryPassword()),
}))
const themeAttrs = useBlockTheme(props)

// Raw refs (no read-only proxies around PDF.js objects).
const { pdfDocument, baseSize, isSizeReady } = internal

// renderPage(): one page of its own, or null (the scrolling pages).
const single = inject(SINGLE_PAGE_KEY, null)
/** The page renderPage() shows: the one asked for, within the document. */
const shownPage = computed(() => (single && state.totalPages ? clamp(Math.round(single.pageNumber), 1, state.totalPages) : 1))
if (single) {
  watch(
    () => [single.pageNumber, state.totalPages],
    ([asked, total]) => {
      if (total && asked !== shownPage.value) {
        console.warn(`[vue-pdf-annotator] renderPage(): there is no page ${asked}, this PDF has ${total}. It shows page ${shownPage.value}.`)
      }
    },
    { immediate: true },
  )
}
/** The strip of marks next to the scrollbar: 'all', 'comments' or null (none; never for one page). */
const scrollMarksMode = computed(() => {
  if (single) return null
  if (props.scrollMarks === true) return 'all'
  return props.scrollMarks === 'comments' ? 'comments' : null
})
// Several views may show this instance: this one's name, for the selection menu (see showMenu).
const viewToken = Symbol('pdfpv-view')

// Every page's annotation and text layer reads this (provide/inject), so the
// scroll view and the pages do not pass it down by hand. The user's actions
// go through the instance, which applies the lock rules and the hooks.
// A look shown on the page but not saved yet (a slider being dragged in the
// selection menu): { id, appearance } or null. Gone when the selection changes.
const lookPreview = shallowRef(null)
watch(
  () => state.selectedId,
  () => (lookPreview.value = null),
  { flush: 'sync' }, // also when deselected and selected again in one go
)

// ---------------------------------------------------------------------------
// The note box: for typing a comment's note, or the new words of a
// replacement / insertion
// ---------------------------------------------------------------------------
/**
 * What the box edits, or null:
 *   { mode: 'edit', id }
 *   { mode: 'reply', id }   a comment on any annotation: saved as a reply of its conversation
 *   { mode: 'new', type, parts, done? }
 *       parts: what saving creates: [{ type, pageNumber, geometry, content?, appearance? }]. The typed
 *              text goes into the first one. (One part; a replacement across pages has one per page.)
 *       done:  called once with the new annotations ([] when nothing was created)
 */
const note = shallowRef(null)
const noteEditorRef = ref(null)

/** The unsaved pin / struck words / caret (the layer of each page draws its own). */
const noteDrafts = computed(() => {
  const n = note.value
  if (n?.mode !== 'new') return []
  return n.parts.map(({ pageNumber, geometry }) => ({
    type: n.type,
    pageNumber,
    geometry: geometry.rects ? { ...unionBounds(geometry.rects), ...geometry } : geometry,
    appearance: internal.toolStyles.value[n.type],
    content: { text: '' },
  }))
})

/** The Comment tool clicked an empty spot: a pin there, and the box for its note. */
function startComment(pageNumber, point) {
  if (viewOnly.value) return
  internal.userSelect(null)
  const geometry = { x: point.x, y: point.y, width: 0, height: 0 }
  note.value = { mode: 'new', type: 'comment', parts: [{ type: 'comment', pageNumber, geometry }] }
}

/**
 * What a replacement of selected words is made of. Across pages the new words
 * go on the first page; the words on the next pages are only struck out (in
 * the same color), so the new text does not appear twice.
 */
function replacementParts(pages) {
  const { strokeColor, opacity } = internal.toolStyles.value.replace
  return pages.map(({ pageNumber, rects, quote, rotation }, index) => ({
    type: index === 0 ? 'replace' : 'strikeout',
    pageNumber,
    geometry: { rects, rotation },
    content: { quote },
    ...(index === 0 ? {} : { appearance: { strokeColor, opacity } }),
  }))
}
const insertionPart = ({ pageNumber, geometry, before, after }) => ({ type: 'insert', pageNumber, geometry, content: { before, after } })

/** Create the parts, with this text in the first one. Resolves with the new annotations (null = refused by a hook). */
function createParts(parts, text) {
  const results = parts.map((part, index) =>
    internal.createNoted(index === 0 ? { ...part, content: { ...part.content, text } } : part),
  )
  return Promise.all(results.map((result) => Promise.resolve(result).catch(() => null)))
}

/** With text: create it now. Without: open the box and wait for what the user does. */
function createOrAsk(type, parts, text) {
  if (viewOnly.value) return Promise.resolve([])
  const clean = typeof text === 'string' ? text.trim() : ''
  if (clean) {
    focusPages()
    return createParts(parts, clean)
  }
  internal.userSelect(null)
  return new Promise((done) => (note.value = { mode: 'new', type, parts, done }))
}

/** The Replace tool picked words / the Insert tool a spot: ask for the new words at once. */
const startReplace = (pages) => createOrAsk('replace', replacementParts(pages))
const startInsert = (spot) => createOrAsk('insert', [insertionPart(spot)])

// The box closed without saving: whoever waits for the result gets an empty list.
watch(
  note,
  (_, previous) => {
    if (previous && !previous.saved) previous.done?.([])
    if (previous?.required && !previous.saved) internal.withdrawDrawing(previous.id) // comment-after-draw="required"
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => note.value?.done?.([]))

/** Open the box for an existing comment, replacement or insertion. @returns {boolean} false when it can not be edited. */
function editNote(id) {
  const annotation = annotator.getAnnotation(id)
  if (!annotation || !NOTE_TYPES.includes(annotation.type) || annotator.isAnnotationLocked(annotation)) return false
  internal.userSelect(id)
  note.value = { mode: 'edit', id }
  return true
}

/**
 * Open the box for a comment on an annotation (a reply of its conversation).
 * `required`: closing it without a comment takes the (just drawn) annotation back.
 * @returns {boolean} false when not allowed.
 */
function commentOn(id, { required = false } = {}) {
  const annotation = annotator.getAnnotation(id)
  if (!annotation || !internal.canReply(annotation)) return false
  internal.userSelect(id)
  note.value = { mode: 'reply', id, required }
  return true
}

/** The menu's Reply button: the comments panel when there is one, else the box on the page. */
function replyTo(id) {
  const annotation = annotator.getAnnotation(id)
  if (!annotation || !internal.canReply(annotation)) return false
  return internal.hasConversationPanel.value ? internal.openConversation(id) : commentOn(id)
}

/**
 * Something was made with a tool. Without keep-tool, put the tool away (back to
 * Select), unless it stays (see STAYING_TOOLS) or was kept.
 * @returns {boolean} true when the tool went back to Select.
 */
function putToolAway() {
  if (props.keepTool || state.toolKept || STAYING_TOOLS.includes(state.activeTool)) return false
  return internal.act('user', () => annotator.setTool('select'))
}

/** A shape was drawn (or words marked): put the tool away, and ask for a comment on it (comment-after-draw). */
function afterDraw(result) {
  Promise.resolve(result)
    .then((created) => {
      if (!created) return
      if (putToolAway()) internal.userSelect(created.id) // its menu is ready: Color, Comment, Delete
      if (props.commentAfterDraw && COMMENT_AFTER_DRAW_TYPES.includes(created.type) && !note.value) {
        commentOn(created.id, { required: props.commentAfterDraw === 'required' })
      }
    })
    .catch(() => {})
  return result
}
const drawEnd = (shape) => afterDraw(internal.drawEnd(shape))

/** A badge was clicked: show the conversation. */
function openComments(id) {
  if (internal.hasConversationPanel.value) internal.openConversation(id)
  else internal.userSelect(id)
}

const focusPages = () => rootRef.value?.focus({ preventScroll: true }) // Delete, Ctrl+Z reach the pages again

/** Save what was typed. A new annotation is created only now (one undo step); empty text saves nothing. */
function saveNote(text) {
  const current = note.value
  const clean = typeof text === 'string' ? text.trim() : ''
  if (current && clean) current.saved = true
  note.value = null
  focusPages()
  if (!current || !clean) return
  if (current.mode === 'new') {
    createParts(current.parts, clean).then((made) => {
      if (made[0]) putToolAway() // a pin placed with the Comment tool, or a correction with Replace / Insert
      // Select a comment, so its note shows in the menu. (The new words of a text edit show on the page.)
      if (current.type === 'comment' && made[0]) internal.userSelect(made[0].id)
      current.done?.(made)
    })
    return
  }
  if (current.mode === 'reply') {
    internal.userAddReply(current.id, clean)
    return
  }
  const annotation = annotator.getAnnotation(current.id)
  if (annotation && annotation.content.text !== clean) internal.userUpdate(current.id, { content: { text: clean } })
}

function cancelNote() {
  note.value = null
  focusPages()
}

// The box closes when what it edits goes away.
watch(
  () => Boolean(note.value?.id) && !state.annotations.some((a) => a.id === note.value.id),
  (gone) => gone && (note.value = null),
)
watch(
  () => [viewOnly.value, pdfDocument.value],
  () => (note.value = null),
)

/** A click outside the box saves it. On the pages, that click does nothing else (like ending a text edit). */
function onNoteOutside(event) {
  if (menuRef.value?.contains(event.target)) return
  saveNote(noteEditorRef.value?.getText() ?? '')
  if (rootRef.value?.contains(event.target)) {
    event.stopPropagation()
    event.preventDefault()
  }
}
watch(
  () => Boolean(note.value),
  (open) => {
    if (open) document.addEventListener('pointerdown', onNoteOutside, true)
    else document.removeEventListener('pointerdown', onNoteOutside, true)
  },
)
onBeforeUnmount(() => document.removeEventListener('pointerdown', onNoteOutside, true))

// renderPage(): another page in the box. What was being typed is saved first (as a click
// elsewhere would), and words picked on the old page are let go.
if (single) {
  watch(shownPage, () => {
    if (note.value) saveNote(noteEditorRef.value?.getText() ?? '')
    textSelection.value = null
  })
}

// ---------------------------------------------------------------------------
// Select text tool: words picked, waiting for Highlight / Underline / Strikeout /
// Replace; or a spot between words, waiting for Insert text
// ---------------------------------------------------------------------------
/**
 * { pages: [{ pageNumber, rects, quote, rotation }], text }                    selected words
 * { pages: [], text: '', insertion: { pageNumber, geometry, before, after } }  a spot between words
 * or null. Nothing is saved until a button is clicked.
 */
const textSelection = shallowRef(null)

/** The text layer picked some words. */
function offerTextSelection(pages) {
  const usable = Array.isArray(pages) ? pages.filter((page) => page?.rects?.length) : []
  if (!usable.length || viewOnly.value) {
    textSelection.value = null
    return
  }
  internal.userSelect(null)
  const text = usable.map((page) => page.quote).filter(Boolean).join(' ')
  textSelection.value = { pages: usable, text }
}

/** The text layer: a click between words. */
function offerInsertion(insertion) {
  // Your own menu for selected words, and none for this: your menu decides what is offered.
  if (viewOnly.value || (slots['text-selection-menu'] && !slots['text-insert-menu'])) return
  internal.userSelect(null)
  textSelection.value = { pages: [], text: '', insertion }
}

const closeTextSelection = () => (textSelection.value = null)

/**
 * Select tool, a click on a found word (Find in the PDF): it becomes the current match,
 * and its words are offered as if they were selected (read-only: only the first part).
 * @param {{ x: number, y: number }} point - In page fractions.
 * @returns {boolean} false when no found word is there.
 */
function pickFoundWord(pageNumber, point) {
  const hit = internal.findHitsByPage.value
    .get(pageNumber)
    ?.find(({ rects }) => rects.some((r) => point.x >= r.x && point.x <= r.x + r.width && point.y >= r.y && point.y <= r.y + r.height))
  if (!hit) return false
  internal.userPickFindResult(hit.index)
  const result = internal.findResults.value[hit.index]
  if (result && !viewOnly.value) {
    offerTextSelection([{ pageNumber, rects: result.rects.map((rect) => ({ ...rect })), quote: result.text, rotation: result.rotation }])
  }
  return true
}

/** The Replace / Insert text buttons. @param {string} [text] - Given by a slot: no box is shown. */
function replaceText(text) {
  const pages = textSelection.value?.pages ?? []
  textSelection.value = null
  return pages.length ? createOrAsk('replace', replacementParts(pages), text) : Promise.resolve([])
}
function insertText(text) {
  const insertion = textSelection.value?.insertion
  textSelection.value = null
  return insertion ? createOrAsk('insert', [insertionPart(insertion)], text) : Promise.resolve([])
}

/** Turn the selection into one mark per page (each its own undo step). */
function markText(type) {
  const current = textSelection.value
  textSelection.value = null
  focusPages()
  if (!current) return Promise.resolve([])
  // Not tied to the tool: a found word (Find in the PDF) is offered with the Select tool too.
  const results = current.pages.map(({ pageNumber, rects, quote, rotation }) =>
    internal.createNoted({ type, pageNumber, geometry: { rects, rotation }, content: { quote } }),
  )
  if (results.length) afterDraw(results[0]) // one comment, on the first page's mark
  return Promise.all(results.map((result) => Promise.resolve(result).catch(() => null)))
}

// It goes away with: Esc, a click anywhere else (which may start a new
// selection), another tool, read-only, another document.
function onTextSelectionKey(event) {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  closeTextSelection()
}
function onTextSelectionOutside(event) {
  if (!menuRef.value?.contains(event.target)) closeTextSelection()
}
watch(
  () => Boolean(textSelection.value),
  (open) => {
    const method = open ? 'addEventListener' : 'removeEventListener'
    document[method]('keydown', onTextSelectionKey, true)
    document[method]('pointerdown', onTextSelectionOutside, true)
  },
)
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onTextSelectionKey, true)
  document.removeEventListener('pointerdown', onTextSelectionOutside, true)
})
watch(
  () => [state.activeTool, viewOnly.value, pdfDocument.value],
  closeTextSelection,
)

provide(ANNOTATIONS_KEY, {
  lookPreview,
  textSelection,
  offerTextSelection,
  offerInsertion,
  pickFoundWord,
  // Find in the PDF: the found words of each page, and the current one (PdfFindLayer)
  findHitsByPage: internal.findHitsByPage,
  findCurrent: internal.findCurrent,
  startReplace,
  startInsert,
  noteDrafts,
  startComment,
  editNote,
  annotationsByPage: internal.annotationsByPage,
  // During a replay: the mark of the step shown (PdfAnnotationLayer rings it)
  replayMark: internal.replayMark,
  drawingType: internal.drawingType,
  selectedId: internal.selectedId,
  isLocked: annotator.isAnnotationLocked,
  onDrawEnd: drawEnd,
  commentBadges: computed(() => props.commentBadges),
  openComments,
  onSelect: internal.userSelect,
  onUpdate: internal.userUpdate,
  onDelete: internal.userDelete,
  // The look of new annotations (drawing previews), and text boxes whose font changed.
  toolStyles: internal.toolStyles,
  onFitText: internal.fitTextBox,
  // A page reports that the user is dragging / drawing / typing on it.
  setBusy(pageNumber, value) {
    if (value) busyPages.add(pageNumber)
    else busyPages.delete(pageNumber)
  },
})

// The scroll view registers itself, so goToPage() from anywhere (a toolbar,
// thumbnails, the developer's code) can scroll it. It exists only while a
// document is shown, hence the watch.
// A renderPage() box does not register: it keeps its own page.
const scrollView = ref(null)
watch(scrollView, (next, previous) => {
  if (single) return
  if (previous) internal.detachView(previous)
  if (next) internal.attachView(next)
})
onBeforeUnmount(() => {
  if (scrollView.value && !single) internal.detachView(scrollView.value)
  internal.forgetView(viewToken)
})

const onKeydown = (event) => handleAnnotationKey(event, internal)

// Clicking a page must give the block keyboard focus, so Delete / Esc reach
// it even if a button outside (a toolbar) had focus. Drawing calls
// preventDefault() on pointerdown, which stops the browser from moving focus
// by itself, hence this. Focus already inside (a text being edited) is kept.
const rootRef = ref(null)
function onPointerDown(event) {
  if (event?.target?.classList?.contains('pdfpv-scroll')) internal.userMovedDuringReplay() // its scrollbar
  internal.useView(viewToken) // the selection menu shows in this view now (when it shows the annotation)
  const root = rootRef.value
  if (root && !root.contains(document.activeElement)) root.focus({ preventScroll: true })
}

// ---------------------------------------------------------------------------
// The floating menu next to the selected annotation
// ---------------------------------------------------------------------------
const busyPages = reactive(new Set())
const MENU_GAP = 12 // px between the annotation (and its handles) and the menu
const EDGE = 8 // px kept free at the edges of the visible area
// Inside the full viewer: the px at the top covered by its floating style bar.
const topInset = inject(TOP_INSET_KEY, ref(0))

/** What the floating box sits next to: what is being typed, else the selected words / spot, else the selected annotation. */
function anchorTarget() {
  const n = note.value
  if (n?.mode === 'new') return noteDrafts.value[0]
  if (!n && textSelection.value) {
    if (textSelection.value.insertion) return { type: 'insert', ...textSelection.value.insertion }
    // The menu sits over the start of the selection: its first page's lines.
    const { pageNumber, rects } = textSelection.value.pages[0]
    return { type: 'highlight', pageNumber, geometry: unionBounds(rects) }
  }
  const id = n?.id ?? state.selectedId
  return id ? (state.annotations.find((a) => a.id === id) ?? null) : null
}

/** Where that is, relative to this block: { anchor, area } or null. */
const placementInput = ref(null)
let stopTracking = () => {}
function track() {
  stopTracking()
  stopTracking = internal.trackRect(anchorTarget, onAnchorRect, () => scrollView.value) // measured in THIS view
}
function onAnchorRect(rect) {
  const root = rootRef.value?.getBoundingClientRect()
  const area = scrollView.value?.getScrollElement()?.getBoundingClientRect()
  if (!rect?.visible || !root || !area) {
    placementInput.value = null
    return
  }
  const relative = (box) => ({ left: box.left - root.left, top: box.top - root.top, right: box.right - root.left, bottom: box.bottom - root.top })
  placementInput.value = { anchor: relative(rect), area: relative(area) }
}
track()
watch([note, textSelection, scrollView, shownPage], track) // a new target or view: start again (the tracker only follows instance events by itself)
onBeforeUnmount(() => stopTracking())

const menuRef = ref(null)
const menuSize = ref({ width: 0, height: 0 })
let menuObserver = null
watch(menuRef, (element) => {
  menuObserver?.disconnect()
  menuObserver = null
  if (!element || typeof ResizeObserver !== 'function') return
  menuObserver = new ResizeObserver(() => (menuSize.value = { width: element.offsetWidth, height: element.offsetHeight }))
  menuObserver.observe(element)
})
onBeforeUnmount(() => menuObserver?.disconnect())

const hasCustomMenu = computed(() => Boolean(slots['selection-menu'] || slots['selection-popover']))

/** Could this view show the menu? (The built-in buttons are pointless while read-only; your slots may not be.) */
const canShowMenu = computed(
  () =>
    !note.value &&
    !textSelection.value &&
    props.selectionMenu &&
    Boolean(state.selectedAnnotation) &&
    Boolean(placementInput.value) &&
    busyPages.size === 0 &&
    // Read-only: only your slots, and what has a text to read (a note, the new words).
    (hasCustomMenu.value || !viewOnly.value || NOTE_TYPES.includes(state.selectedAnnotation.type)),
)
watch(canShowMenu, (possible) => internal.offerMenu(viewToken, possible), { immediate: true })
/** It shows in ONE view: the one pressed in last, if it can; else the first that can. */
const showMenu = computed(() => canShowMenu.value && internal.menuViewFor() === viewToken)

/** The note box is shown (it does not depend on the selectionMenu prop: comments need it). */
const showNote = computed(() => Boolean(note.value) && Boolean(placementInput.value) && busyPages.size === 0)
/** The menu over selected text, or over a spot between words (Select text tool). */
const showText = computed(() => !note.value && Boolean(textSelection.value) && Boolean(placementInput.value) && busyPages.size === 0)

/** What the #text-selection-menu slot receives. */
const textMenuProps = computed(() => {
  const current = textSelection.value
  if (!current || current.insertion) return null
  return {
    text: current.text,
    pages: current.pages.map((page) => ({ pageNumber: page.pageNumber, quote: page.quote, rects: page.rects.map((r) => ({ ...r })), rotation: page.rotation })),
    highlight: () => markText('highlight'),
    underline: () => markText('underline'),
    strikeout: () => markText('strikeout'),
    replace: replaceText,
    close: closeTextSelection,
  }
})

/** The color of each next text mark: the dots on the built-in buttons. */
const markColors = computed(() =>
  Object.fromEntries(['highlight', 'underline', 'strikeout', 'replace'].map((type) => [type, internal.toolStyles.value[type]?.[MAIN_COLOR_KEY[type]] ?? null])),
)

/** What the #text-insert-menu slot receives. */
const insertMenuProps = computed(() => {
  const spot = textSelection.value?.insertion
  if (!spot) return null
  return { pageNumber: spot.pageNumber, before: spot.before, after: spot.after, insert: insertText, close: closeTextSelection }
})

/** The note box: its text and labels. */
const noteBox = computed(() => {
  const n = note.value
  if (!n) return null
  const target = n.mode === 'new' ? n.parts[0] : state.annotations.find((a) => a.id === n.id)
  const key = n.mode === 'new' ? `new:${JSON.stringify(target.geometry)}` : `${n.mode}:${n.id}`
  if (n.mode === 'reply') {
    const first = !target?.replies.length && target?.type !== 'comment'
    return { key, text: '', label: first ? 'Comment' : 'Reply', heading: '', placeholder: first ? 'Add a comment…' : 'Reply…' }
  }
  const common = { key, text: target?.content?.text ?? '' }
  if (target?.type === 'replace') {
    return { ...common, label: 'Replace text', heading: `Replace “${target.content.quote}” with:`, placeholder: 'New text…' }
  }
  if (target?.type === 'insert') {
    const { before, after } = target.content
    const where = before ? ` after “${before}”` : after ? ` before “${after}”` : ''
    return { ...common, label: 'Insert text', heading: `Insert${where}:`, placeholder: 'New text…' }
  }
  return { ...common, label: n.mode === 'new' ? 'New comment' : 'Edit comment', heading: '', placeholder: 'Add a comment…' }
})

/** Below the annotation; above when there is no room below; always inside the visible area. */
const menuPlacement = computed(() => {
  const input = placementInput.value
  if (!input) return null
  const { anchor } = input
  // The strip under the viewer's floating style bar is not free.
  const area = { ...input.area, top: Math.min(input.area.top + topInset.value, input.area.bottom) }
  const { width, height } = menuSize.value
  const below = anchor.bottom + MENU_GAP
  const above = anchor.top - MENU_GAP - height
  const fits = { below: below + height <= area.bottom - EDGE, above: above >= area.top + EDGE }
  // Menus sit below; the text menu sits ABOVE the words (like a browser's), so it hides none of the next lines.
  let placement = showText.value ? 'above' : 'below'
  const other = placement === 'above' ? 'below' : 'above'
  if (!fits[placement] && fits[other]) placement = other
  let top = placement === 'above' ? above : below
  if (!fits[placement]) top = Math.max(area.top + EDGE, Math.min(top, area.bottom - EDGE - height)) // no room either way: stay visible
  const centered = (anchor.left + anchor.right) / 2 - width / 2
  const left = Math.min(Math.max(centered, area.left + EDGE), Math.max(area.left + EDGE, area.right - EDGE - width))
  return { placement, top, left }
})

const menuStyle = computed(() => ({
  top: `${menuPlacement.value?.top ?? 0}px`,
  left: `${menuPlacement.value?.left ?? 0}px`,
  // Measured before it is shown, so it never jumps into place. (Not visibility:
  // hidden: the note box must be able to take focus right away.)
  ...(menuSize.value.width ? {} : { opacity: 0, pointerEvents: 'none' }),
}))

/** What the menu slots receive. */
const menuProps = computed(() => {
  const annotation = state.selectedAnnotation
  if (!annotation) return null
  const id = annotation.id
  return {
    annotation: readonly(annotation),
    locked: annotator.isAnnotationLocked(annotation),
    readOnly: viewOnly.value,
    placement: menuPlacement.value?.placement ?? 'below',
    // Saving ends the preview (once saved, so the look never jumps back in between).
    update: (patch) => {
      const pending = lookPreview.value
      const result = internal.userUpdate(id, patch)
      Promise.resolve(result)
        .catch(() => {})
        .finally(() => {
          if (lookPreview.value === pending) lookPreview.value = null
        })
      return result
    },
    preview: (appearance) => {
      const allowed = appearance && typeof appearance === 'object' && !annotator.isAnnotationLocked(id)
      lookPreview.value = allowed ? { id, appearance: { ...appearance } } : null
    },
    remove: () => internal.userDelete(id),
    close: () => internal.userSelect(null),
    editNote: () => editNote(id),
    // Its conversation. canReply: the user may comment or answer here.
    canReply: internal.canReply(annotation),
    // The comments panel when there is one, else the box on the page.
    reply: () => replyTo(id),
    // The box on the page, next to it: the typed text becomes a reply.
    comment: () => commentOn(id),
  }
})

defineExpose({
  /** Scroll THIS view to a page (without changing the current page). */
  scrollToPage: (pageNumber) => scrollView.value?.scrollToPage(pageNumber),
})
</script>

<template>
  <!-- tabindex="-1": focusable by clicks and code (to hear Delete / Esc), not by Tab -->
  <div
    ref="rootRef"
    class="pdfpv-pages"
    :class="{ 'is-replaying': state.replay.on }"
    v-bind="themeAttrs"
    tabindex="-1"
    @keydown="onKeydown"
    @pointerdown.capture="onPointerDown"
    @wheel.passive="internal.userMovedDuringReplay()"
    @touchmove.passive="internal.userMovedDuringReplay()"
  >
    <!-- A slot you give replaces ours even when it shows nothing (src/utils/slots.js): never <slot>ours</slot> -->
    <div v-if="state.passwordPrompt" class="pdfpv__status">
      <slot v-if="slots['password-prompt']" name="password-prompt" v-bind="passwordProps" />
      <PdfPasswordPrompt v-else :incorrect="passwordProps.incorrect" :submit="passwordProps.submit" :cancel="passwordProps.cancel" />
    </div>

    <div v-else-if="state.isLoading || (pdfDocument && !isSizeReady)" class="pdfpv__status" role="status">
      <slot v-if="slots.loading" name="loading" />
      <template v-else>
        <span class="pdfpv-spinner" aria-hidden="true" />
        Loading PDF…
      </template>
    </div>

    <div
      v-else-if="state.errorMessage"
      class="pdfpv__status pdfpv__status--error"
      :class="{ 'pdfpv__status--locked': state.passwordCancelled }"
      role="alert"
    >
      <slot v-if="slots.error" name="error" v-bind="errorProps" />
      <template v-else-if="state.passwordCancelled">
        <span class="pdfpv-password__icon" aria-hidden="true"><PdfIcon name="lock" :size="20" /></span>
        <span>{{ state.errorMessage }}</span>
        <button
          type="button"
          class="pdfpv-password__btn pdfpv-password__btn--primary"
          data-password-action="retry"
          @click="errorProps.retryPassword()"
        >
          Enter password
        </button>
      </template>
      <template v-else>{{ state.errorMessage }}</template>
    </div>

    <PdfSinglePageView
      v-else-if="pdfDocument && single"
      ref="scrollView"
      :pdf-document="pdfDocument"
      :page-number="shownPage"
      :fit="single.fit"
      :auto-height="single.autoHeight"
      :base-size="baseSize"
      @render-error="internal.reportRenderError"
      @page-rendered="internal.markPageDrawn"
    />

    <PdfScrollView
      v-else-if="pdfDocument"
      ref="scrollView"
      :pdf-document="pdfDocument"
      :total-pages="state.totalPages"
      :scale="state.scale"
      :base-size="baseSize"
      :current-page="state.currentPage"
      :columns="state.columns"
      :paged="state.isPaged"
      :wheel-zoom="wheelZoom"
      :class="{ 'has-scrollmarks': scrollMarksMode }"
      @zoom="(scale) => internal.act('user', () => annotator.setZoom(scale))"
      @page-visible="internal.setVisiblePage"
      @resize="internal.setViewportSize"
      @render-error="internal.reportRenderError"
      @page-rendered="internal.markPageDrawn"
    />

    <div v-else class="pdfpv__status">
      <slot v-if="slots.empty" name="empty" />
      <template v-else>No PDF selected.</template>
    </div>

    <!-- Next to the scrollbar: one line per mark in the whole PDF -->
    <PdfScrollMarks
      v-if="scrollMarksMode && pdfDocument && scrollView && !state.passwordPrompt && !state.errorMessage"
      :annotator="annotator"
      :view="scrollView"
      :only="scrollMarksMode"
    >
      <template v-if="slots['scroll-mark']" #mark="data"><slot name="scroll-mark" v-bind="data" /></template>
    </PdfScrollMarks>

    <!-- The floating box next to the selected annotation: the menu, or the note of a comment being typed -->
    <div
      v-if="showNote || showText || (showMenu && menuProps)"
      ref="menuRef"
      class="pdfpv-selmenu-anchor"
      :data-placement="menuPlacement?.placement ?? 'below'"
      :style="menuStyle"
    >
      <PdfCommentEditor
        v-if="showNote"
        :key="noteBox.key"
        ref="noteEditorRef"
        :text="noteBox.text"
        :label="noteBox.label"
        :heading="noteBox.heading"
        :placeholder="noteBox.placeholder"
        @save="saveNote"
        @cancel="cancelNote"
      />
      <!-- Your menu slot that shows nothing: no menu at all (not our box, empty) -->
      <template v-else-if="showText && insertMenuProps">
        <div
          v-if="!slots['text-insert-menu'] || slotShows(slots['text-insert-menu'], insertMenuProps)"
          class="pdfpv-selmenu"
          role="toolbar"
          aria-label="Between words"
        >
          <slot v-if="slots['text-insert-menu']" name="text-insert-menu" v-bind="insertMenuProps" />
          <button v-else type="button" class="pdfpv-selmenu__btn" data-text-action="insert" @click="insertMenuProps.insert()">
            <PdfIcon name="text-insert" :size="16" />
            <span>Insert text</span>
          </button>
        </div>
      </template>
      <template v-else-if="showText">
        <div
          v-if="!slots['text-selection-menu'] || slotShows(slots['text-selection-menu'], textMenuProps)"
          class="pdfpv-selmenu"
          role="toolbar"
          aria-label="Selected text"
        >
          <slot v-if="slots['text-selection-menu']" name="text-selection-menu" v-bind="textMenuProps" />
          <PdfTextSelectionMenu
            v-else
            :highlight="textMenuProps.highlight"
            :underline="textMenuProps.underline"
            :strikeout="textMenuProps.strikeout"
            :replace="textMenuProps.replace"
            :colors="markColors"
          />
        </div>
      </template>
      <slot v-else-if="slots['selection-popover']" name="selection-popover" v-bind="menuProps" />
      <div
        v-else-if="!slots['selection-menu'] || slotShows(slots['selection-menu'], menuProps)"
        class="pdfpv-selmenu"
        role="toolbar"
        aria-label="Selected annotation"
      >
        <slot v-if="slots['selection-menu']" name="selection-menu" v-bind="menuProps" />
        <PdfSelectionMenu
          v-else
          :annotation="menuProps.annotation"
          :locked="menuProps.locked"
          :colors="colors"
          :update="menuProps.update"
          :remove="menuProps.remove"
          :preview="menuProps.preview"
          :edit-note="menuProps.editNote"
          :can-reply="menuProps.canReply"
          :reply="menuProps.reply"
          :comment="menuProps.comment"
        />
      </div>
    </div>
  </div>
</template>
