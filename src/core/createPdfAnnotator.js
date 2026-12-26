// src/core/createPdfAnnotator.js
// ---------------------------------------------------------------------------
// THE CORE. One "annotator instance" owns everything that is not drawing:
// the PDF document, page, zoom, layout, tools, annotations and selection.
//
//   const annotator = createPdfAnnotator({ src: '/file.pdf', user: { id: '7', name: 'Ana' } })
//   annotator.on('annotation-created', (annotation, { source }) => save(annotation))
//   annotator.goToPage(3)
//   annotator.state.currentPage   // 3 (reactive, read-only)
//   annotator.destroy()           // free the PDF and the listeners
//
// The built-in <PdfAnnotatorViewer> creates one of these and only RENDERS it, so
// everything the viewer can do, a developer can do with the same instance.
//
// Layers (each only talks to the one below):
//
//   UI (components)  ->  core instance (this file)  ->  composables / store  ->  src/pdf
//
// HOW `meta.source` IS KNOWN
// Every change runs inside act(source, fn). Event watchers run synchronously
// (flush: 'sync'), so while fn runs they can read the current source:
//   public methods        -> 'api'  (unless already inside another act)
//   viewer UI handlers    -> act('user', ...)
//   viewer prop watchers  -> act('sync', ...)
//   anything else         -> 'system' (async results, resizes, ...)
// ---------------------------------------------------------------------------
import { computed, effectScope, getCurrentScope, nextTick, onScopeDispose, reactive, readonly, shallowRef, watch } from 'vue'
import { usePdfDocument } from '../composables/usePdfDocument.js'
import { usePageBaseSize } from '../composables/usePageBaseSize.js'
import { useLayoutMode } from '../composables/useLayoutMode.js'
import { usePagination } from '../composables/usePagination.js'
import { useZoom } from '../composables/useZoom.js'
import { groupByPage, useAnnotationStore } from '../annotations/annotationStore.js'
import { ANNOTATION_TYPES, PLACELESS_TYPES, buildReply, cloneAnnotation, createAnnotation, defaultAppearance, isAnnotationLocked, isConversation, patchAnnotation, resolveAppearance, sanitizeList } from '../annotations/annotationModel.js'
import { MAIN_COLOR_KEY } from '../annotations/styleControls.js'
import { clamp } from '../utils/clamp.js'
import { TOOLS } from '../tools.js'
import { DEFAULT_LAYOUT } from '../layouts.js'
import { PIN_SIZE, ZOOM_DEFAULT } from '../constants.js'
import { createEmitter } from './emitter.js'
import { EVENTS } from './events.js'
import { PdfAnnotatorError } from './errors.js'
import { createThumbnailService } from './thumbnails.js'
import { createFindService } from './find.js'
import { byPlace, personKey, reviewSummary, starterOf, stepOpenComment, summaryToCsv, summaryToHtml, summaryToText, titleFromSrc } from './review.js'
import { activitySteps, listAt, stepKey } from './activity.js'
import { normalizeSource } from '../pdf/pdfSource.js'
import { CANCEL, HOOK_OPTION_NAMES, createHookRegistry, isThenable, runHooks } from './hooks.js'
import { DEFAULT_HISTORY_LIMIT, createHistory } from './history.js'

/**
 * Key of the PRIVATE part of an instance, used only by the library's own
 * components (raw refs, UI-only actions). Not part of the public API: it may
 * change in any release.
 */
export const INTERNAL = Symbol('pdfpv-internal')

/** A plain object (not null, not an array)? */
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Copy of an annotation for the outside world, or null. */
const copyOrNull = (annotation) => (annotation ? cloneAnnotation(annotation) : null)

/**
 * Create an annotator instance.
 *
 * @param {object} [options]
 * @param {string|URL|File|Blob|ArrayBuffer|Uint8Array|{url?: string|URL, data?: any, httpHeaders?: object, withCredentials?: boolean}} [options.src='']
 *                                              The PDF: a URL, a File, bytes, or a URL with headers
 *                                              (see src/pdf/pdfSource.js). Loaded right away (on the next
 *                                              microtask, so listeners added just after creation hear every event).
 * @param {string}  [options.workerSrc='']      Custom PDF.js worker URL (see pdfWorker.js).
 * @param {string}  [options.password='']       Password of the starting PDF, if it is protected. Wrong or
 *                                              missing: the load waits for submitPassword() (state.passwordPrompt).
 * @param {boolean} [options.loadOnDemand=false] For PDFs opened by URL: download only the parts of the file
 *                                              the viewed pages need (HTTP range requests), not the whole file.
 * @param {{id: string|number, name?: string}|null} [options.user=null]  Becomes `author` of what the user draws.
 * @param {boolean} [options.readOnly=false]    true = the user cannot draw, move, resize or delete.
 * @param {number}  [options.initialPage=1]     Page shown when a document opens.
 * @param {number|'fit-width'|'fit-page'} [options.initialZoom='fit-width']
 * @param {string}  [options.layoutMode='continuous']  'single' | 'continuous' | 'facing' | 'continuous-facing'
 * @param {object[]} [options.annotations=[]]   Annotations to start with (invalid ones are dropped).
 * @param {{beforeCreate?: Function, beforeUpdate?: Function, beforeDelete?: Function}} [options.hooks]
 *                                              Before-hooks to add right away (same as addHook(); see src/core/hooks.js).
 * @param {object} [options.toolStyles]          The look of NEW annotations, per type:
 *                                              { rectangle: { strokeColor: '#2563eb' }, text: { fontSize: 18 } }.
 *                                              Missing values keep the defaults. Change later with setToolStyle().
 * @param {{limit?: number}|false} [options.history]  Undo / redo: how many steps to keep (default 100),
 *                                              or false to turn it off (see src/core/history.js).
 * @param {string[]|null} [options.tools=null]  The tools offered, in toolbar order: ['select', 'rectangle', 'comment'].
 *                                              Others are hidden AND refused by setTool(). 'select' is always
 *                                              included (added first if missing). null = all (see src/tools.js).
 *                                              Change later with setTools().
 */
export function createPdfAnnotator(options = {}) {
  const {
    src = '',
    workerSrc = '',
    password = '',
    loadOnDemand = false,
    user = null,
    readOnly = false,
    initialPage = 1,
    initialZoom = ZOOM_DEFAULT,
    layoutMode = DEFAULT_LAYOUT,
    annotations = [],
    hooks = null,
    history: historyOption = {},
    toolStyles: toolStylesOption = null,
    tools: toolsOption = null,
  } = options

  const emitter = createEmitter(EVENTS)
  const hookRegistry = createHookRegistry()
  if (isPlainObject(hooks)) {
    for (const [key, fn] of Object.entries(hooks)) {
      if (fn == null) continue
      if (!HOOK_OPTION_NAMES[key]) {
        console.warn(`[vue-pdf-annotator] Unknown hook option "${key}". Known: ${Object.keys(HOOK_OPTION_NAMES).join(', ')}.`)
        continue
      }
      hookRegistry.add(HOOK_OPTION_NAMES[key], fn)
    }
  }
  let destroyed = false
  let destroying = false
  const destroyListeners = new Set()

  // ----- Who is causing the current change? (see the header) -----
  let activeSource = null
  // 'undo' | 'redo' while a history step is applied; added to `meta` as `cause`.
  let activeCause = null

  /** Run `fn` with `source` as the cause of every event it triggers. */
  function act(source, fn) {
    const previous = activeSource
    activeSource = source
    try {
      return fn()
    } finally {
      activeSource = previous
    }
  }

  const meta = () => (activeCause ? { source: activeSource ?? 'system', cause: activeCause } : { source: activeSource ?? 'system' })

  /** Emit a public event with the current source. */
  const emit = (name, payload) => emitter.emit(name, payload, meta())

  // A DETACHED effect scope: it owns every watcher and computed below, and is
  // stopped only by destroy(). (Not tied to whichever component happens to be
  // running, so the instance can also live outside any component.)
  const scope = effectScope(true)

  const instance = scope.run(() => {
    // ===================================================================
    // State
    // ===================================================================
    // What is open, as a LABEL for display: the URL, the file name or
    // '(data, 245 KB)'. The source itself (bytes, headers) stays private.
    const currentSrc = shallowRef('')
    /** The prepared source of the current document (kept so a reload works, even for bytes). */
    let currentSource = null
    const currentWorkerSrc = shallowRef(workerSrc || '')
    // The password of the current document (memory only: never in state, events or exports).
    // Kept so a reload (setWorkerSrc) does not ask again.
    let currentPassword = typeof password === 'string' ? password : ''
    const currentUser = shallowRef(isPlainObject(user) ? user : null)
    const isReadOnly = shallowRef(Boolean(readOnly))
    // Replay a review (see "REPLAY" below). While it is on, the pages show the annotations as
    // they were after a step, and the user can only look: viewOnly, whatever readOnly says.
    const replayOn = shallowRef(false)
    const replayStep = shallowRef(0)
    const replayPlaying = shallowRef(false)
    const replaySpeed = shallowRef(1)
    /** The user may not change anything: a read-only instance, or a replay is on. */
    const viewOnly = computed(() => isReadOnly.value || replayOn.value)
    // The person chosen with a Comments panel's People button (their id, or '' for comments with no
    // author id), or null for everyone: the arrows and N go through that person's comments, and the
    // strips fade the others. Another PDF starts with everyone.
    const commentAuthor = shallowRef(null)

    // Document loading. Async callbacks cannot see `activeSource` any more,
    // so the source of the load() call is remembered for its events.
    let loadSource = 'system'
    const loadMeta = () => ({ source: loadSource })
    const doc = usePdfDocument({
      onLoading: (info) => emitter.emit('document-loading', info, loadMeta()),
      onOpening: () => act(loadSource, swapList),
      onLoaded: (info) => {
        emitter.emit('document-loaded', info, loadMeta())
        announceSwap()
      },
      onError: (info) => emitter.emit('error', info, loadMeta()),
    })

    const { baseSize, isReady: isSizeReady } = usePageBaseSize(doc.pdfDocument)
    const layout = useLayoutMode(layoutMode)
    const pagination = usePagination(doc.totalPages, initialPage, layout.columns)

    // The size of the visible area, reported by the view. "Fit" zoom needs it;
    // without a view it stays 0 x 0 and fit modes fall back to 100%.
    const viewportSize = shallowRef({ width: 0, height: 0 })
    const zoom = useZoom({ initial: initialZoom, viewportSize, baseSize, columns: layout.columns })

    const store = useAnnotationStore(annotations)

    // A tool chosen with setTool(id, { keep: true }) (the toolbar: a double-click) stays
    // after each drawing, also where the pages go back to Select (keep-tool off).
    // Any other change of tool ends it.
    const toolKept = shallowRef(false)
    watch(store.activeTool, () => (toolKept.value = false), { flush: 'sync' })

    // Tool styles: the look of the NEXT annotation drawn with each tool,
    // per annotation type. Not part of the undo history (a preference, not data).
    // A page comment has no look (nothing is drawn), so no tool style.
    const STYLED_TYPES = ANNOTATION_TYPES.filter((type) => !PLACELESS_TYPES.includes(type))
    const toolStyles = shallowRef(
      Object.fromEntries(STYLED_TYPES.map((type) => [type, resolveAppearance(type, toolStylesOption?.[type])])),
    )

    // Undo / redo (see src/core/history.js). `history: false` turns it off.
    const historyEnabled = historyOption !== false
    const historyLimit = Number.isInteger(historyOption?.limit) && historyOption.limit > 0 ? historyOption.limit : DEFAULT_HISTORY_LIMIT
    const history = createHistory({ limit: historyLimit })

    /** The annotation type being drawn, or null. Always null in a read-only instance and during a replay. */
    const effectiveDrawingType = computed(() => (viewOnly.value ? null : store.drawingType.value))

    /** true once a document is open AND its page size is known (the view can render). */
    const isReady = computed(() => Boolean(doc.pdfDocument.value) && isSizeReady.value)

    // Thumbnails (images of pages). Any change of document cancels pending
    // renders, empties the cache and revokes the managed URLs.
    const thumbnails = createThumbnailService({ getDocument: () => doc.pdfDocument.value })
    watch(doc.pdfDocument, () => thumbnails.onDocumentChange(), { flush: 'sync' })

    // Pages a view has drawn. With loadOnDemand, their data is downloaded, so
    // <PdfThumbnails> draws a thumbnail only for these (a placeholder for the
    // rest), instead of downloading pages nobody has opened.
    const drawnPages = shallowRef(new Set())
    watch(doc.pdfDocument, () => (drawnPages.value = new Set()), { flush: 'sync' })

    // ===================================================================
    // Events driven by state (sync, so they see the current source)
    // ===================================================================
    const SYNC = { flush: 'sync' }
    watch(pagination.currentPage, (page) => emit('page-change', page), SYNC)
    watch([zoom.mode, zoom.scale], ([mode, scale]) => emit('zoom-change', { mode, scale }), SYNC)
    watch(layout.layoutMode, (mode) => emit('layout-change', mode), SYNC)
    watch(store.activeTool, (toolId) => emit('tool-change', toolId), SYNC)
    watch(store.selectedId, () => emit('annotation-selected', copyOrNull(store.selectedAnnotation.value)), SYNC)

    // ===================================================================
    // Document
    // ===================================================================
    let loadRequested = false

    // ----- The list given to load(src, { annotations }) -----
    // It replaces the old list only when the new PDF HAS OPENED, so:
    //   - a PDF that fails (or a cancelled password) never costs the user their work
    //   - the old annotations never show on the new PDF (it happens just before the
    //     document is set: see onOpening in usePdfDocument.js)
    // It is kept after a failure: retryPassword() and setWorkerSrc() can still open that PDF.
    // It is used once: a later reload of the same PDF keeps what the user drew on it.
    /** The cleaned list waiting for its PDF, or null. */
    let pendingList = null
    /** Counts the swaps: a change still waiting for an async hook must not reach the next list. */
    let listNumber = 0
    let swapToAnnounce = false
    /**
     * Told after a swap. NOT the `annotations-change` event: nobody changed anything, and an app
     * that saves on that event would save the new list under the old file.
     */
    const swapListeners = new Set()

    /** Put the waiting list (if any) in place of the current one. */
    function swapList() {
      if (!pendingList) return
      const list = pendingList
      pendingList = null
      listNumber++
      store.setAnnotations(list)
      swapToAnnounce = true
      forgetHistory() // steps made while the PDF was opening
      store.dropStaleSelection()
    }

    /** After `document-loaded`, where the app changes the file it saves to. */
    function announceSwap() {
      if (!swapToAnnounce || destroyed) return
      swapToAnnounce = false
      for (const listener of [...swapListeners]) listener(store.annotations.value)
    }

    /** load('', { annotations }): close the PDF, then swap. */
    async function closeWithList(prepared) {
      const list = pendingList
      const opened = await openSource(prepared)
      await nextTick() // the pages are gone now: text still being typed was saved, into the OLD list
      if (!destroyed && pendingList === list) {
        act(loadSource, swapList)
        announceSwap()
      }
      return opened
    }

    /** Why this value can not be the list of a load(), or ''. */
    function listProblem(value, clean) {
      if (!Array.isArray(value)) return `\`annotations\` must be an array (got ${value === null ? 'null' : typeof value}). Leave it out to keep the current annotations, or give [] to start without any.`
      if (value.length && !clean.length) return 'None of the given `annotations` can be read.'
      return ''
    }

    /**
     * Prepare a source. An unusable one becomes a `{ error }` (reported by
     * openSource), so a bad `src` never throws out of createPdfAnnotator().
     */
    function prepare(input) {
      try {
        return normalizeSource(input)
      } catch (error) {
        return { error }
      }
    }

    /** Open a prepared source (or report why it cannot be opened). */
    function openSource(prepared) {
      loadRequested = true
      loadSource = meta().source
      if (prepared.error) {
        currentSource = null
        currentSrc.value = ''
        const { error } = prepared
        return doc.fail(error.message, error, error.code ?? 'invalid-options')
      }
      currentSource = prepared
      currentSrc.value = prepared.label
      return doc.load(prepared, {
        workerSrc: currentWorkerSrc.value,
        password: currentPassword || undefined,
        loadOnDemand: Boolean(loadOnDemand),
      })
    }

    /**
     * Open a PDF: a URL, a File / Blob, bytes (Uint8Array, ArrayBuffer), or
     * { url, httpHeaders, withCredentials }. '' / null closes the current one.
     * Bytes are copied: your array is never emptied or changed.
     * A protected PDF: `password` is tried first; wrong or missing, the load
     * waits for submitPassword() (see state.passwordPrompt).
     *
     * `annotations`: the list of the new PDF. It replaces the current one when the PDF has
     * opened; if it does not open, the current list stays. Left out: the current list stays.
     * Anything that is not a usable list (also undefined and null: a failed request?) is
     * refused: nothing changes, `error` fires ('invalid-options') and the result is false.
     * @param {{ password?: string, annotations?: object[] }} [options]
     * @returns {Promise<boolean>} true when this document opened (after the password, if one was asked).
     */
    function load(input, options = {}) {
      const { password } = options
      let list = null
      if (isPlainObject(options) && 'annotations' in options) {
        list = sanitizeList(options.annotations)
        const problem = listProblem(options.annotations, list)
        if (problem) {
          const message = `load() was refused, nothing changed: ${problem}`
          console.error(`[vue-pdf-annotator] ${message}`)
          emit('error', { code: 'invalid-options', message, error: new PdfAnnotatorError('invalid-options', message) })
          return Promise.resolve(false)
        }
      }
      pendingList = list
      forgetHistory() // a new document: the old steps no longer make sense
      commentAuthor.value = null // and everyone's comments again
      stopReplay() // and no replay of the old one
      currentPassword = typeof password === 'string' ? password : ''
      const prepared = prepare(input)
      return list && prepared.kind === 'none' ? closeWithList(prepared) : openSource(prepared)
    }

    /**
     * Answer the password question of the PDF being opened (state.passwordPrompt).
     * The download is not repeated.
     * @returns {Promise<boolean>} true when the PDF opened; false when the password was
     *          wrong (state.passwordPrompt becomes 'incorrect'), or nothing was asked.
     */
    function submitPassword(value) {
      if (!doc.passwordPrompt.value) return Promise.resolve(false)
      // What follows ('password-incorrect' or 'document-loaded') is caused by THIS call.
      loadSource = meta().source
      currentPassword = typeof value === 'string' ? value : String(value ?? '')
      return doc.submitPassword(currentPassword)
    }

    /**
     * Give up on the PDF that waits for a password: it stays closed
     * (state.errorMessage says why). @returns {boolean} false when nothing was asked.
     */
    function cancelPassword() {
      currentPassword = ''
      return doc.cancelPassword()
    }

    /**
     * After cancelPassword(): ask for the password of the same PDF again
     * (state.passwordPrompt becomes 'required'). Bytes and files are not asked for again.
     * @returns {Promise<boolean>} true when the PDF opened (after the password);
     *          false when it was not cancelled, or it fails / is cancelled again.
     */
    function retryPassword() {
      if (!doc.passwordCancelled.value || !currentSource) return Promise.resolve(false)
      return openSource(currentSource)
    }

    /** Change the PDF.js worker URL and reload the current document with it. */
    function setWorkerSrc(url) {
      const next = typeof url === 'string' ? url : ''
      if (next === currentWorkerSrc.value) return Promise.resolve(Boolean(doc.pdfDocument.value))
      currentWorkerSrc.value = next
      return currentSource ? openSource(currentSource) : Promise.resolve(false)
    }

    // The starting source is prepared NOW (bytes copied right away), opened
    // on the next microtask (see the end of this function).
    const initialSource = prepare(src)
    if (!initialSource.error) currentSrc.value = initialSource.label

    // ===================================================================
    // Navigation
    // ===================================================================
    /** The attached view ({ scrollToPage }), or null when nothing renders the instance. */
    let view = null

    /** After Vue re-rendered (a paged layout may show a new row), bring the current page into view. */
    function revealCurrentPage() {
      annotationScroll++
      nextTick(() => view?.scrollToPage(pagination.currentPage.value))
    }

    /**
     * Go to a page and scroll it into view. Out-of-range numbers are corrected.
     * @returns {number} The page now current.
     */
    function goToPage(page) {
      const number = Number(page)
      if (Number.isFinite(number) && doc.totalPages.value > 0) {
        pagination.goToPage(number)
        revealCurrentPage()
      }
      return pagination.currentPage.value
    }

    /** Next page (or next row of two pages in facing layouts). @returns {number} */
    function nextPage() {
      if (pagination.canGoNext.value) {
        pagination.nextPage()
        revealCurrentPage()
      }
      return pagination.currentPage.value
    }

    /** Previous page (or row). @returns {number} */
    function prevPage() {
      if (pagination.canGoPrev.value) {
        pagination.prevPage()
        revealCurrentPage()
      }
      return pagination.currentPage.value
    }

    // ===================================================================
    // Zoom and layout
    // ===================================================================
    const getZoom = () => ({ mode: zoom.mode.value, scale: zoom.scale.value })

    /** A number (1 = 100%, limited to 25%-400%) or 'fit-width' / 'fit-page'. @returns {{mode, scale}} */
    function setZoom(value) {
      zoom.setZoom(value)
      return getZoom()
    }
    function zoomIn() {
      zoom.zoomIn()
      return getZoom()
    }
    function zoomOut() {
      zoom.zoomOut()
      return getZoom()
    }

    // ===================================================================
    // Tools, user, read-only
    // ===================================================================
    /**
     * Activate a tool. Unknown or not-yet-available tools are refused, and so
     * are drawing tools while the instance is read-only.
     * `{ keep: true }`: keep it after each drawing, until another tool or Esc
     * (only matters where the pages go back to Select after a drawing).
     * @param {string} toolId
     * @param {{ keep?: boolean }} [options]
     * @returns {boolean} true if the tool is now active.
     */
    function setTool(toolId, options = {}) {
      const tool = TOOLS.find((item) => item.id === toolId)
      if (viewOnly.value && tool?.annotationType) return false
      if (!offeredTools.value.includes(toolId)) return false // left out with `tools`
      if (!store.setTool(toolId)) return false
      toolKept.value = options?.keep === true && toolId !== 'select'
      return true
    }

    /**
     * Clean a `tools` list: known ids only (unknown ones warned about), no
     * duplicates, 'select' always there. null / undefined = every tool.
     * @returns {string[]|null}
     */
    function resolveTools(ids, label) {
      if (ids == null) return null
      if (!Array.isArray(ids)) {
        console.warn(`[vue-pdf-annotator] ${label}: expected an array of tool ids or null; all tools are offered.`)
        return null
      }
      const known = TOOLS.map((tool) => tool.id)
      const unknown = ids.filter((id) => !known.includes(id))
      if (unknown.length) console.warn(`[vue-pdf-annotator] ${label}: unknown tool(s) ${unknown.join(', ')}. Known: ${known.join(', ')}.`)
      const list = [...new Set(ids.filter((id) => known.includes(id)))]
      return list.includes('select') ? list : ['select', ...list] // without it nothing could be selected or deleted
    }

    // The tools the developer chose (null = all). Private: state.tools is the resolved list.
    const chosenTools = shallowRef(resolveTools(toolsOption, 'tools option'))
    /** The tools offered, in order. All: the toolbar's tools PLUS the code-only ones (setTool works for them). */
    const offeredTools = computed(() => chosenTools.value ?? TOOLS.map((tool) => tool.id))
    /** What a toolbar shows: the chosen list as given; without one, the tools not marked code-only. */
    const toolbarTools = computed(() => chosenTools.value ?? TOOLS.filter((tool) => tool.toolbar !== false).map((tool) => tool.id))

    /**
     * Choose the tools offered (toolbar buttons, in this order, and what setTool() accepts).
     * null = all. If the active tool is left out, the Select tool becomes active.
     * @param {string[]|null} ids
     * @returns {string[]} The tools now in the toolbar.
     */
    function setTools(ids) {
      chosenTools.value = resolveTools(ids, 'setTools()')
      if (!offeredTools.value.includes(store.activeTool.value)) store.setTool('select')
      return [...toolbarTools.value]
    }
    if (chosenTools.value && !chosenTools.value.includes(store.activeTool.value)) store.setTool('select')

    /** Lock or unlock the interface. Becoming read-only switches back to the Select tool. */
    function setReadOnly(value) {
      isReadOnly.value = Boolean(value)
      if (isReadOnly.value) store.setTool('select')
    }

    /** The person using the viewer ({ id, name }), or null. Becomes `author` of what they draw. */
    function setUser(value) {
      currentUser.value = isPlainObject(value) ? value : null
    }

    // ===================================================================
    // Annotations
    // ===================================================================
    const findAnnotation = (id) => store.annotations.value.find((annotation) => annotation.id === id) ?? null
    const announceList = () => emit('annotations-change', store.annotations.value)

    /**
     * Is this annotation locked for the USER (instance read-only, or the annotation itself)?
     * @param {string|object} idOrAnnotation
     */
    function isLocked(idOrAnnotation) {
      const annotation = typeof idOrAnnotation === 'string' ? findAnnotation(idOrAnnotation) : idOrAnnotation
      return isAnnotationLocked(annotation, viewOnly.value)
    }

    // ----- Before-hooks (src/core/hooks.js) -----
    // Every change below goes: validate -> hooks decide -> apply -> events.
    // With no async hook, all of it happens before the method returns; the
    // returned Promise is then already settled. With an async hook, the change
    // is applied (and its events fire) when the hooks are done, still with the
    // `source` of the original call.

    /**
     * What every hook gets as its second argument. `user.id` is a STRING, like
     * `annotation.author.id` (the model stores ids as strings), so
     * `annotation.author?.id === user?.id` works even if the app passed a number.
     */
    const hookContext = (source, extra) => ({
      source,
      user: currentUser.value ? { ...currentUser.value, id: String(currentUser.value.id) } : null,
      ...extra,
    })

    /**
     * Ask the hooks. Returns the final value or CANCEL, synchronously when it
     * can. A failing hook cancels and emits `error` (code 'hook-failed').
     */
    function decide(hookName, draft, context) {
      const fail = (error) => {
        console.error(`[vue-pdf-annotator] A "${hookName}" hook failed; the change was cancelled.`, error)
        if (!destroyed) {
          emitter.emit(
            'error',
            { code: 'hook-failed', hook: hookName, message: `A "${hookName}" hook failed; the change was cancelled.`, error },
            { source: context.source },
          )
        }
        return CANCEL
      }
      try {
        const outcome = runHooks(hookRegistry.list(hookName), draft, context)
        return isThenable(outcome) ? outcome.then((value) => value, fail) : outcome
      } catch (error) {
        return fail(error)
      }
    }

    /**
     * decide(), then apply(finalValue) unless cancelled, destroyed, or load() brought
     * another list meanwhile (the change was about the old PDF).
     * @returns {Promise} Resolves with apply's result, or `cancelled`.
     */
    function guarded(hookName, draft, extraContext, apply, cancelled) {
      const source = meta().source
      const number = listNumber
      const outcome = decide(hookName, draft, hookContext(source, extraContext))
      const finish = (value) => (value === CANCEL || destroyed || number !== listNumber ? cancelled : act(source, () => apply(value)))
      return isThenable(outcome) ? outcome.then(finish) : Promise.resolve(finish(outcome))
    }

    /**
     * Add an annotation (missing fields get defaults). Runs the `before-create` hooks.
     * @returns {Promise<object|null>} A copy of the stored annotation, or null if the
     *          input was invalid, the id exists, or a hook cancelled it.
     */
    function addAnnotation(input) {
      const draft = createAnnotation(input)
      if (!draft || findAnnotation(draft.id)) return Promise.resolve(null)
      return guarded('before-create', cloneAnnotation(draft), {}, (final) => {
        const created = store.addAnnotation(final) // validated again (a hook may have replaced it)
        if (!created) {
          console.warn('[vue-pdf-annotator] Nothing was created: the annotation is invalid or its id already exists.')
          return null
        }
        emit('annotation-created', cloneAnnotation(created))
        announceList()
        record([{ before: null, after: cloneAnnotation(created), index: indexOf(created.id) }])
        return cloneAnnotation(created)
      }, null)
    }

    /**
     * updateAnnotation(id, { geometry: { x: 0.3 } }). Runs the `before-update` hooks,
     * which receive the RESULT of the change (and `previous`, `patch` in the context).
     * @returns {Promise<object|null>} A copy of the result, or null (unknown id, invalid
     *          result, cancelled, or deleted while an async hook ran).
     */
    function updateAnnotation(id, patch) {
      const previous = findAnnotation(id)
      const next = previous ? patchAnnotation(previous, patch) : null
      if (!next) return Promise.resolve(null)
      const extra = { previous: cloneAnnotation(previous), patch }
      return guarded('before-update', cloneAnnotation(next), extra, (final) => {
        const before = findAnnotation(id) // now (an async hook may have taken a while)
        const updated = store.replaceAnnotation(id, final)
        if (!updated) return null
        emit('annotation-updated', cloneAnnotation(updated))
        announceList()
        // A "change" that changed nothing (a click without a drag) is not worth an undo step.
        if (before && !sameContent(before, updated)) {
          record([{ before: cloneAnnotation(before), after: cloneAnnotation(updated), index: indexOf(id) }])
        }
        return cloneAnnotation(updated)
      }, null)
    }

    /**
     * Remove an annotation. Runs the `before-delete` hooks.
     * @returns {Promise<boolean>} true if it was removed.
     */
    function deleteAnnotation(id) {
      const annotation = findAnnotation(id)
      if (!annotation) return Promise.resolve(false)
      return guarded('before-delete', cloneAnnotation(annotation), {}, () => {
        const index = indexOf(id)
        const before = index >= 0 ? cloneAnnotation(store.annotations.value[index]) : null
        if (!store.deleteAnnotation(id)) return false
        emit('annotation-deleted', id)
        announceList()
        store.dropStaleSelection()
        record([{ before, after: null, index }])
        return true
      }, false)
    }

    // ===================================================================
    // Conversations: replies and resolving (see "Replies" in annotationModel.js)
    // ===================================================================

    /**
     * Change the conversation of an annotation. Works like updateAnnotation (the
     * `before-update` hooks, with `reply: { action, replyId }` in their context; one
     * undo step; `annotation-updated`), then `tell(updated)` emits the reply event
     * and gives the result.
     */
    function changeConversation(id, patch, reply, tell) {
      const previous = findAnnotation(id)
      const next = previous ? patchAnnotation(previous, patch) : null
      if (!next) return Promise.resolve(null)
      const extra = { previous: cloneAnnotation(previous), patch: JSON.parse(JSON.stringify(patch)), reply }
      return guarded('before-update', cloneAnnotation(next), extra, (final) => {
        const before = findAnnotation(id)
        const updated = store.replaceAnnotation(id, final)
        if (!updated) return null
        emit('annotation-updated', cloneAnnotation(updated))
        const result = tell(updated)
        announceList()
        if (before && !sameContent(before, updated)) {
          record([{ before: cloneAnnotation(before), after: cloneAnnotation(updated), index: indexOf(id) }])
        }
        return result
      }, null)
    }

    /** The text of a reply, or '' when it can not be one. */
    const replyText = (text) => (typeof text === 'string' ? text.trim() : '')
    const findReply = (annotation, replyId) => annotation?.replies.find((reply) => reply.id === replyId) ?? null
    const copyOf = (value) => (value ? JSON.parse(JSON.stringify(value)) : null)

    /**
     * addReply(id, text): answer in the conversation of an annotation, as the current user.
     * @returns {Promise<object|null>} A copy of the stored reply, or null (unknown id,
     *          empty text, or a hook cancelled it).
     */
    function addReply(id, text) {
      const annotation = findAnnotation(id)
      const reply = replyText(text) && annotation ? buildReply({ text: replyText(text), author: currentUser.value }) : null
      if (!reply) return Promise.resolve(null)
      const patch = { replies: [...annotation.replies, reply] }
      return changeConversation(id, patch, { action: 'add', replyId: reply.id }, (updated) => {
        const stored = findReply(updated, reply.id)
        if (stored) emit('reply-added', { annotation: cloneAnnotation(updated), reply: copyOf(stored) })
        return copyOf(stored)
      })
    }

    /**
     * Change the text of a reply. Its author and creation date stay.
     * @returns {Promise<object|null>} A copy of the stored reply, or null.
     */
    function updateReply(id, replyId, text) {
      const annotation = findAnnotation(id)
      const reply = findReply(annotation, replyId)
      const value = replyText(text)
      if (!reply || !value) return Promise.resolve(null)
      if (value === reply.text) return Promise.resolve(copyOf(reply)) // nothing to change
      const changed = { ...reply, text: value, updatedAt: new Date().toISOString() }
      const patch = { replies: annotation.replies.map((item) => (item.id === replyId ? changed : item)) }
      return changeConversation(id, patch, { action: 'update', replyId }, (updated) => {
        const stored = findReply(updated, replyId)
        if (stored) emit('reply-updated', { annotation: cloneAnnotation(updated), reply: copyOf(stored) })
        return copyOf(stored)
      })
    }

    /** Remove a reply. @returns {Promise<boolean>} true if it was removed. */
    function deleteReply(id, replyId) {
      const annotation = findAnnotation(id)
      if (!findReply(annotation, replyId)) return Promise.resolve(false)
      const patch = { replies: annotation.replies.filter((item) => item.id !== replyId) }
      return changeConversation(id, patch, { action: 'delete', replyId }, (updated) => {
        if (findReply(updated, replyId)) return false // a hook put it back
        emit('reply-deleted', { annotation: cloneAnnotation(updated), replyId })
        return true
      }).then((removed) => removed === true)
    }

    /**
     * Mark the conversation done: `resolved` becomes { by: the current user, at: now }.
     * @returns {Promise<object|null>} A copy of the annotation, or null (unknown id,
     *          already resolved, or cancelled).
     */
    function resolve(id) {
      const annotation = findAnnotation(id)
      if (!annotation || annotation.resolved) return Promise.resolve(null)
      const patch = { resolved: { by: currentUser.value, at: new Date().toISOString() } }
      return changeConversation(id, patch, { action: 'resolve' }, (updated) => {
        if (!updated.resolved) return null
        emit('annotation-resolved', { annotation: cloneAnnotation(updated), resolved: copyOf(updated.resolved) })
        return cloneAnnotation(updated)
      })
    }

    /** Open a resolved conversation again. @returns {Promise<object|null>} A copy of the annotation, or null. */
    function reopen(id) {
      const annotation = findAnnotation(id)
      if (!annotation?.resolved) return Promise.resolve(null)
      return changeConversation(id, { resolved: null }, { action: 'reopen' }, (updated) => {
        if (updated.resolved) return null
        emit('annotation-reopened', { annotation: cloneAnnotation(updated) })
        return cloneAnnotation(updated)
      })
    }

    /**
     * Remove every annotation the `before-delete` hooks allow (they run once per
     * annotation; refused ones stay). One `annotation-deleted` event per item.
     * @returns {Promise<number>} How many were removed.
     */
    function clearAnnotations() {
      const source = meta().source
      const number = listNumber
      const list = store.annotations.value
      if (!list.length) return Promise.resolve(0)
      const outcomes = list.map((annotation) => decide('before-delete', cloneAnnotation(annotation), hookContext(source)))
      const finish = (values) => {
        if (destroyed || number !== listNumber) return 0
        const approved = list.filter((_, index) => values[index] !== CANCEL).map((annotation) => annotation.id)
        return act(source, () => {
          // Remember them (with their places) BEFORE removing: the whole clear is ONE undo step.
          const wanted = new Set(approved)
          const changes = store.annotations.value
            .map((annotation, index) => ({ before: cloneAnnotation(annotation), after: null, index }))
            .filter((change) => wanted.has(change.before.id))
            .reverse() // last place first, so undo puts them back first place first (see restore order)
          const removed = store.deleteAnnotations(approved)
          if (!removed.length) return 0
          for (const id of removed) emit('annotation-deleted', id)
          announceList()
          store.dropStaleSelection()
          record(changes)
          return removed.length
        })
      }
      return outcomes.some(isThenable) ? Promise.all(outcomes).then(finish) : Promise.resolve(finish(outcomes))
    }

    /**
     * Replace the whole list (invalid items are dropped). Fires only `annotations-change`.
     * Does NOT run hooks: it is "this is the data", used for loading and v-model.
     * Clears the undo history (its steps were about the old list).
     */
    function setAnnotations(list) {
      store.setAnnotations(list)
      announceList()
      store.dropStaleSelection()
      forgetHistory()
    }

    // ===================================================================
    // Where annotations are on screen (to place your own menus / cards)
    // ===================================================================

    /**
     * Where an annotation is on screen now, in CSS pixels relative to the
     * browser window (like element.getBoundingClientRect()):
     *   { pageNumber, left, top, right, bottom, width, height, visible }
     * `visible`: at least partly inside the scrolling area. null when nothing
     * renders the instance, the id is unknown, or its page is not shown
     * (a paged layout showing another row).
     */
    function getAnnotationRect(id) {
      return rectOf(findAnnotation(id))
    }

    /**
     * Where each mark is in the whole PDF, from 0 (top of page 1) to 1 (end of the last page),
     * for a strip of marks next to a scrollbar. With scrolling pages on screen (a continuous
     * layout) it is measured from them, so a mark on screen sits next to the scrollbar thumb;
     * otherwise each page counts as an equal part. Sorted from top to bottom.
     * @param {'all' | 'comments'} only - 'comments': only marks with a conversation
     * @param {object} [inView] - the view to measure in (default: the attached one)
     * @returns {Array<{ id, annotation, pageNumber, position, color, resolved, hasComment }>} with the store's own annotation objects
     */
    function markPositions(only = 'all', inView = view) {
      const total = doc.totalPages.value
      if (!total) return []
      const place = placeInPdf(inView)
      const list = []
      for (const annotation of shownAnnotations.value) {
        const hasComment = isConversation(annotation)
        if (only === 'comments' && !hasComment) continue
        const pageNumber = clamp(Math.round(annotation.pageNumber) || 1, 1, total)
        const g = annotation.geometry
        // The middle of the mark; a pin's tip; a page comment: the top of its page.
        const within = !g ? 0 : annotation.type === 'comment' ? g.y : g.y + g.height / 2
        const position = place(pageNumber, within)
        const color =
          annotation.type === 'page-comment'
            ? toolStyles.value.comment?.fillColor ?? null
            : annotation.appearance?.[MAIN_COLOR_KEY[annotation.type]] ?? null
        list.push({ id: annotation.id, annotation, pageNumber, position, color, resolved: Boolean(annotation.resolved), hasComment })
      }
      return list.sort((a, b) => a.position - b.position)
    }

    /**
     * Where a spot of a page is in the whole PDF, from 0 (top of page 1) to 1 (end of the last page).
     * With scrolling pages on screen in `inView` (a continuous layout) it is measured from them;
     * otherwise each page counts as an equal part.
     * @returns {(pageNumber: number, within: number) => number} `within`: 0 = the top of the page, 1 = its bottom
     */
    function placeInPdf(inView = view) {
      const total = doc.totalPages.value || 1
      const area = layout.isPaged.value ? null : inView?.getScrollElement?.()
      const height = area?.scrollHeight || 0
      // A page's top and height in the scrolled content (read once per page).
      const contentTop = height ? area.getBoundingClientRect().top - area.scrollTop : 0
      const boxes = new Map()
      const pageBox = (pageNumber) => {
        if (!boxes.has(pageNumber)) {
          const box = inView.getPageLayer?.(pageNumber)?.getBoundingClientRect()
          boxes.set(pageNumber, box ? { top: box.top - contentTop, height: box.height } : null)
        }
        return boxes.get(pageNumber)
      }
      return (pageNumber, within) => {
        const box = height ? pageBox(pageNumber) : null
        return clamp(box ? (box.top + within * box.height) / height : (pageNumber - 1 + within) / total, 0, 1)
      }
    }

    /** The public one: checks `only`, and hands out copies of the annotations. */
    function getMarkPositions(options) {
      let only = options?.only ?? 'all'
      if (only !== 'all' && only !== 'comments') {
        console.warn(`[vue-pdf-annotator] getMarkPositions(): only must be 'all' or 'comments', but got ${JSON.stringify(only) ?? String(only)}. It counts every mark.`)
        only = 'all'
      }
      return markPositions(only).map((mark) => ({ ...mark, annotation: cloneAnnotation(mark.annotation) }))
    }

    /**
     * The screen rect of an annotation-like { type, pageNumber, geometry } (also an unsaved comment draft). A page comment has none.
     * `inView`: where to look; by default the attached view (the scrolling pages). A renderPage() box passes its own.
     */
    function rectOf(annotation, inView = view) {
      if (!annotation?.geometry || !inView?.getPageLayer) return null
      const layer = inView.getPageLayer(annotation.pageNumber)
      const area = inView.getScrollElement?.()
      if (!layer || !area) return null
      const page = layer.getBoundingClientRect()
      const { x, y, width, height } = annotation.geometry
      const left = page.left + x * page.width
      const top = page.top + y * page.height
      const rect =
        annotation.type === 'comment'
          ? // The pin: a constant-size square whose bottom-left corner (its tip) is the point.
            { pageNumber: annotation.pageNumber, left, top: top - PIN_SIZE, width: PIN_SIZE, height: PIN_SIZE }
          : { pageNumber: annotation.pageNumber, left, top, width: width * page.width, height: height * page.height }
      rect.right = rect.left + rect.width
      rect.bottom = rect.top + rect.height
      const box = area.getBoundingClientRect()
      rect.visible = rect.right > box.left && rect.left < box.right && rect.bottom > box.top && rect.top < box.bottom
      return rect
    }

    /** Stop functions of every running trackAnnotationRect() (all stopped by destroy()). */
    const trackers = new Set()
    onScopeDispose(() => [...trackers].forEach((stop) => stop()))

    /**
     * Call `callback(rect)` now and whenever the annotation moves on screen
     * (scrolling, zoom, layout, resizing, the annotation changing...), at most
     * once per frame and only when the rect really changed. `target` is an id,
     * or a function returning one (e.g. () => annotator.state.selectedId); no
     * id or no rect gives `callback(null)`.
     * @returns {() => void} Stop tracking.
     */
    function trackAnnotationRect(target, callback) {
      const idOf = typeof target === 'function' ? target : () => target
      return trackRect(() => {
        const id = idOf()
        return typeof id === 'string' && id ? findAnnotation(id) : null
      }, callback)
    }

    /**
     * trackAnnotationRect, for any annotation-like target (internal: comment drafts are not saved yet).
     * `getView`: the view to measure in (default: the attached one).
     */
    function trackRect(target, callback, getView = () => view) {
      if (typeof callback !== 'function') throw new TypeError('[vue-pdf-annotator] trackAnnotationRect(target, callback): callback must be a function.')
      const idOf = target
      let frame = 0
      let last
      let observed = null
      const resizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => schedule()) : null

      function update() {
        frame = 0
        // The scrolling area can be replaced (new document): watch the current one for size changes.
        const inView = getView()
        const area = inView?.getScrollElement?.() ?? null
        if (area !== observed && resizes) {
          resizes.disconnect()
          if (area) resizes.observe(area)
          observed = area
        }
        const rect = rectOf(idOf(), inView)
        const key = JSON.stringify(rect)
        if (key === last) return
        last = key
        try {
          callback(rect)
        } catch (error) {
          console.error('[vue-pdf-annotator] A trackAnnotationRect() callback threw an error:', error)
        }
      }
      function schedule() {
        if (!frame) frame = requestAnimationFrame(update)
      }

      // Scrolling anywhere (capture: the page area's own scroll does not bubble), window size,
      // and every change that moves annotations or pages.
      window.addEventListener('scroll', schedule, { capture: true, passive: true })
      window.addEventListener('resize', schedule)
      const offs = [
        'document-loaded', 'page-change', 'zoom-change', 'layout-change', 'annotation-created',
        'annotation-updated', 'annotation-deleted', 'annotation-selected', 'annotations-change',
      ].map((name) => emitter.on(name, schedule))
      swapListeners.add(schedule)
      schedule()

      function stop() {
        if (!trackers.delete(stop)) return
        cancelAnimationFrame(frame)
        window.removeEventListener('scroll', schedule, { capture: true })
        window.removeEventListener('resize', schedule)
        resizes?.disconnect()
        offs.forEach((off) => off())
        swapListeners.delete(schedule)
      }
      trackers.add(stop)
      return stop
    }

    /** Counts the scrollToAnnotation() calls and page jumps: an older one must not scroll after a newer one. */
    let annotationScroll = 0

    /**
     * Bring an annotation into view: go to its page, then center it in the
     * visible area. Selects it too, unless `{ select: false }`.
     * @param {object} [inView] - private: the view to scroll (default: the attached one). Another
     *        scrolling view is scrolled by itself, without changing the current page.
     * @returns {Promise<boolean>} true when it is on screen; false for an
     *          unknown id or when nothing renders the instance.
     */
    async function scrollToAnnotation(id, options = {}, inView = view) {
      const annotation = findAnnotation(id)
      if (!annotation) return false
      if (options?.select !== false && !replayOn.value) store.selectAnnotation(id) // nothing is selected during a replay
      return revealPlace(() => findAnnotation(id), inView)
    }

    /**
     * Scroll `inView` so that a place on a page is in the middle: go to its page, then center it.
     * `placeOf()` gives { type, pageNumber, geometry } (read again after each wait: it may move).
     * `onlyIfHidden`: when all of it is on screen already, the pages do not move.
     * @returns {Promise<boolean>} true when it is on screen.
     */
    async function revealPlace(placeOf, inView = view, { onlyIfHidden = false } = {}) {
      const place = placeOf()
      if (!place || !inView) return false
      if (onlyIfHidden && isFullyShown(rectOf(place, inView), inView)) return true
      // A paged layout shows the current page's row in every view, so the page must change.
      if (inView === view || layout.isPaged.value) goToPage(place.pageNumber)
      // A page comment has no place on its page: the top of the page is where it is.
      if (!place.geometry) return true
      // Wait until the page is shown at its place (a paged layout renders the new row first).
      let rect = null
      for (let frame = 0; frame < 6 && !rect; frame++) {
        await nextTick()
        await new Promise((resolve) => requestAnimationFrame(resolve))
        if (destroyed) return false // (a view that went away finds no rect: the loop ends)
        rect = rectOf(placeOf(), inView)
      }
      const area = inView.getScrollElement?.()
      if (!rect || !area) return false
      const center = () => {
        const target = rectOf(placeOf(), inView)
        if (!target) return
        const box = area.getBoundingClientRect()
        area.scrollTop += target.top + target.height / 2 - (box.top + box.height / 2)
        // Sideways only when needed (a page wider than the view).
        if (target.left < box.left || target.right > box.right) {
          area.scrollLeft += target.left + target.width / 2 - (box.left + box.width / 2)
        }
      }
      center()

      // A page never shown before has an ESTIMATED size (that of page 1). When its real
      // size differs, the annotation moves: center again, unless the user took over.
      const myScroll = ++annotationScroll
      let interrupted = false
      const interrupt = () => (interrupted = true)
      const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown']
      inputs.forEach((name) => area.addEventListener(name, interrupt, { passive: true }))
      try {
        if (await pageHasRealSize(place.pageNumber, inView)) {
          if (!destroyed && !interrupted && myScroll === annotationScroll) center()
        }
      } finally {
        inputs.forEach((name) => area.removeEventListener(name, interrupt))
      }
      return !destroyed
    }

    /** Is all of a screen rect (from rectOf) inside the visible part of the view? */
    function isFullyShown(rect, inView) {
      const area = rect && inView?.getScrollElement?.()
      if (!area) return false
      const box = area.getBoundingClientRect()
      return rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1
    }

    /** Wait until a shown page has its real size on screen. @returns {Promise<boolean>} false when it does not get it. */
    async function pageHasRealSize(pageNumber, inView = view) {
      const pdf = doc.pdfDocument.value
      try {
        const size = (await pdf.getPage(pageNumber)).getViewport({ scale: 1 })
        for (let frame = 0; frame < 20; frame++) {
          const layer = !destroyed && doc.pdfDocument.value === pdf ? inView?.getPageLayer?.(pageNumber) : null
          if (!layer) return false
          const box = layer.getBoundingClientRect()
          const isReal = Math.abs(box.width - size.width * zoom.scale.value) < 2 && Math.abs(box.height - size.height * zoom.scale.value) < 2
          if (isReal) return true
          await new Promise((resolve) => requestAnimationFrame(resolve))
        }
      } catch {
        /* the page can not be read: its own error is reported when it is drawn */
      }
      return false
    }

    // ===================================================================
    // Tool styles
    // ===================================================================

    /**
     * Change the look of NEW annotations of a type (what the next drawing gets).
     * setToolStyle('rectangle', { strokeColor: '#2563eb' })  merges with the current style;
     * setToolStyle('rectangle', null)                         goes back to the defaults.
     * Bad values are replaced by the defaults, unknown keys dropped.
     * @returns {object|null} The full new style (a copy), or null for an unknown type.
     */
    function setToolStyle(type, style) {
      if (!STYLED_TYPES.includes(type)) {
        console.warn(`[vue-pdf-annotator] setToolStyle(): unknown type "${type}". Known: ${STYLED_TYPES.join(', ')}.`)
        return null
      }
      const current = toolStyles.value[type]
      const next = style === null ? defaultAppearance(type) : resolveAppearance(type, { ...current, ...(isPlainObject(style) ? style : {}) })
      if (JSON.stringify(next) !== JSON.stringify(current)) {
        toolStyles.value = { ...toolStyles.value, [type]: next }
        emit('tool-style-change', { type, appearance: { ...next } })
      }
      return { ...next }
    }

    /** The current style for new annotations of a type (a copy), or null for an unknown type. */
    function getToolStyle(type) {
      return toolStyles.value[type] ? { ...toolStyles.value[type] } : null
    }

    // ===================================================================
    // Undo / redo (the stacks live in src/core/history.js)
    // ===================================================================
    // RECORDED: changes by the user and by code ('user', 'api'), as they are
    // applied (after the hooks). NOT recorded: setAnnotations() / v-model
    // (that is "the data", and it clears the history), and undo/redo themselves.
    // Undo and redo do NOT run before-hooks: they put back states your hooks
    // already allowed. Their events carry meta.cause = 'undo' | 'redo'.
    const RECORDED_SOURCES = ['user', 'api']

    const indexOf = (id) => store.annotations.value.findIndex((annotation) => annotation.id === id)

    /** Equal apart from `updatedAt`? */
    const sameContent = (a, b) => JSON.stringify({ ...a, updatedAt: '' }) === JSON.stringify({ ...b, updatedAt: '' })

    const announceHistory = () => emit('history-change', history.info())

    /** Add one undo step (called right after a change was applied). */
    function record(changes) {
      if (!historyEnabled || activeCause || !changes.length) return
      if (!RECORDED_SOURCES.includes(meta().source)) return
      history.push({ changes })
      announceHistory()
    }

    /** Forget every step (new document, new data, or clearHistory()). */
    function forgetHistory() {
      if (history.clear()) announceHistory()
    }

    /**
     * What applying one change in `direction` would do NOW, or null when it
     * cannot (or need not) be done. A change is skipped when its annotation is
     * no longer where the step left it, e.g. it was deleted by code or by
     * setAnnotations() in the meantime: undo never brings back or overwrites
     * something it does not know about.
     */
    function planChange(change, direction) {
      const target = direction === 'undo' ? change.before : change.after
      const origin = direction === 'undo' ? change.after : change.before
      const id = (change.before ?? change.after).id
      const current = findAnnotation(id)
      if (Boolean(current) !== Boolean(origin)) return null // not in the state the step expects
      if (!target) return { kind: 'remove', id, current }
      if (!origin) return { kind: 'restore', target, index: change.index }
      if (sameContent(current, target)) return null // already like that
      return { kind: 'replace', id, target, current }
    }

    /**
     * Apply the next undo or redo step.
     * @param {'undo'|'redo'} direction
     * @param {{ asUser?: boolean }} [options] - asUser: refuse steps touching a locked annotation.
     * @returns {boolean} true if something changed.
     */
    function step(direction, { asUser = false } = {}) {
      let stackChanged = false
      let applied = false
      for (let entry = history.peek(direction); entry && !applied; entry = history.peek(direction)) {
        // Undo goes back through the changes in reverse order; redo replays them in order.
        const ordered = direction === 'undo' ? [...entry.changes].reverse() : entry.changes
        const plan = ordered.map((change) => planChange(change, direction)).filter(Boolean)
        if (!plan.length) {
          history.discard(direction) // nothing left to do: a stale step, try the one before it
          stackChanged = true
          continue
        }
        // A user may not change a locked annotation through undo either.
        if (asUser && plan.some((item) => item.current && isLocked(item.current))) break
        history.move(direction)
        stackChanged = applied = true
        activeCause = direction
        try {
          for (const item of plan) {
            if (item.kind === 'remove') {
              if (store.deleteAnnotation(item.id)) emit('annotation-deleted', item.id)
            } else if (item.kind === 'restore') {
              const restored = store.insertAnnotation(item.target, item.index)
              if (restored) emit('annotation-created', cloneAnnotation(restored))
            } else {
              const replaced = store.replaceAnnotation(item.id, item.target)
              if (replaced) emit('annotation-updated', cloneAnnotation(replaced))
            }
          }
          announceList()
          store.dropStaleSelection()
        } finally {
          activeCause = null
        }
      }
      if (stackChanged) {
        activeCause = applied ? direction : null
        try {
          announceHistory()
        } finally {
          activeCause = null
        }
      }
      return applied
    }

    // ===================================================================
    // Find in the PDF (the searching: src/core/find.js)
    // ===================================================================

    /** The box around all the boxes of a match: { x, y, width, height }. */
    function boundsOf(rects) {
      if (!rects.length) return { x: 0, y: 0, width: 0, height: 0 }
      const left = Math.min(...rects.map((r) => r.x))
      const top = Math.min(...rects.map((r) => r.y))
      const right = Math.max(...rects.map((r) => r.x + r.width))
      const bottom = Math.max(...rects.map((r) => r.y + r.height))
      return { x: left, y: top, width: right - left, height: bottom - top }
    }
    /** A match as a place on its page (for rectOf() and scrolling). */
    const placeOfMatch = (result) => ({ type: 'find', pageNumber: result.pageNumber, geometry: boundsOf(result.rects) })
    /** Where a match is on its page, from 0 (its top) to 1 (its bottom): the middle of its first line. */
    const withinPage = (result) => (result.rects[0] ? result.rects[0].y + result.rects[0].height / 2 : 0)

    /** A match for the outside world: a copy, with its place in the whole PDF. */
    function copyMatch(result, place = placeInPdf()) {
      const { index, pageNumber, text, before, after, rects, rotation } = result
      return { index, pageNumber, text, before, after, rects: rects.map((r) => ({ ...r })), rotation, position: place(pageNumber, withinPage(result)) }
    }

    const finder = createFindService({
      pdfDocument: doc.pdfDocument,
      isWaiting: () => doc.isLoading.value || Boolean(doc.passwordPrompt.value),
      currentPage: () => pagination.currentPage.value,
      emit,
      act,
      source: () => meta().source,
      copy: (result) => copyMatch(result),
      reveal: (result) => revealPlace(() => placeOfMatch(result), view, { onlyIfHidden: true }),
    })
    /** Bring a match into view in `inView` (a view's own strip of marks), unless it is all on screen. */
    const revealIn = (inView) => (result) => revealPlace(() => placeOfMatch(result), inView, { onlyIfHidden: true })

    /** The find bars on screen (the viewer's, <PdfFindBar>): without one, Ctrl+F stays the browser's. */
    const findBars = new Set()
    const hasFindBar = shallowRef(false)
    /** Counts the requests to put the typing cursor in the find bar (Ctrl+F, the Find button, openFind()). */
    const findFocus = shallowRef(0)
    /** The found words of each page: page number -> [{ index, rects }]. */
    const findHitsByPage = computed(() => {
      const byPage = new Map()
      for (const { index, pageNumber, rects } of finder.results.value) {
        if (!byPage.has(pageNumber)) byPage.set(pageNumber, [])
        byPage.get(pageNumber).push({ index, rects })
      }
      return byPage
    })

    function openFind() {
      finder.openBar()
      findFocus.value++
    }

    // ===================================================================
    // THE END OF A REVIEW: going through the open comments, the summary (see review.js)
    // ===================================================================

    /** How many comments are open (any annotation with a conversation, not resolved). */
    const openComments = computed(() => store.annotations.value.filter((annotation) => isConversation(annotation) && !annotation.resolved).length)
    /** The title the summary is named after: the viewer's `title` prop; otherwise the PDF's file name. */
    const documentTitle = shallowRef('')
    /** Told when the user goes to another open comment: a comments panel says where, and shows Open. */
    const commentStepListeners = new Set()
    /** The comments panels with arrows (<PdfComments>): without one, N stays a plain key. */
    const commentSteppers = new Set()
    const hasCommentSteps = shallowRef(false)

    /**
     * Go to the next (1) or previous (-1) open comment: from the selected annotation's place, or
     * from the top of the page being read. With `author` (an id), only that person's comments
     * count. Selects it, shows the viewer's Comments tab, and brings it into view in `inView`.
     * @returns {Promise<object|null>} A copy of it, or null when none is open.
     */
    async function stepComment(direction, author = null, inView = view) {
      const from = { selectedId: store.selectedId.value, currentPage: pagination.currentPage.value, author }
      const target = stepOpenComment(store.annotations.value, from, direction < 0 ? -1 : 1)
      if (!target) return null
      const theirs = author === null ? () => true : (annotation) => personKey(starterOf(annotation)) === author
      const open = store.annotations.value.filter((annotation) => isConversation(annotation) && !annotation.resolved && theirs(annotation)).sort(byPlace)
      const step = { id: target.id, number: open.indexOf(target) + 1, total: open.length, pageNumber: target.pageNumber }
      for (const listener of [...conversationOpeners]) listener(target.id) // the viewer shows its Comments tab
      for (const listener of [...commentStepListeners]) listener(step)
      await scrollToAnnotation(target.id, {}, inView)
      return copyOrNull(findAnnotation(target.id))
    }

    /**
     * The person of nextOpenComment({ author }): their id as a string, or null (everyone: also for
     * no options). Anything else warns, and everyone's comments count.
     */
    function authorOption(name, options) {
      if (options === undefined || options === null) return null
      const got = (value) => (typeof value === 'function' ? 'a function' : typeof value === 'number' ? String(value) : JSON.stringify(value) ?? String(value))
      if (!isPlainObject(options)) {
        console.warn(`[vue-pdf-annotator] ${name}(): give the person as { author: '8' }, but got ${got(options)}. Every open comment counts.`)
        return null
      }
      const { author } = options
      if (author === undefined || author === null) return null
      if (typeof author === 'string' || (typeof author === 'number' && Number.isFinite(author))) return String(author)
      console.warn(`[vue-pdf-annotator] ${name}(): author must be a person's id, like '8', but got ${got(author)}. Every open comment counts.`)
      return null
    }

    const SUMMARY_FORMATS = { csv: summaryToCsv, text: summaryToText, html: summaryToHtml }

    /**
     * The review: one row for each comment and each text change, by page, and the counts.
     * getReviewSummary({ format: 'csv' | 'text' | 'html' }) gives it as a string instead.
     * @param {{ format?: string, textChanges?: boolean, title?: string }} [options]
     */
    function getReviewSummary(options) {
      const { format, textChanges, title } = options && typeof options === 'object' ? options : {}
      const summary = reviewSummary(destroyed ? [] : store.annotations.value, {
        title: typeof title === 'string' ? title : documentTitle.value || titleFromSrc(currentSrc.value),
        pageCount: destroyed ? 0 : doc.totalPages.value,
        textChanges: textChanges !== false,
      })
      if (format === undefined || format === null) return summary
      if (Object.hasOwn(SUMMARY_FORMATS, format)) return SUMMARY_FORMATS[format](summary)
      const got = typeof format === 'string' ? `'${format}'` : String(format)
      console.warn(`[vue-pdf-annotator] getReviewSummary(): format must be 'csv', 'text' or 'html', but got ${got}. The data is returned instead.`)
      return summary
    }

    /** Every step of the review so far: a mark made, a reply, a resolve, oldest first (see activity.js). */
    const activity = computed(() => activitySteps(store.annotations.value))

    /** The steps, as plain copies; none once destroyed. */
    function getActivity() {
      return destroyed ? [] : JSON.parse(JSON.stringify(activity.value))
    }

    // ===================================================================
    // REPLAY A REVIEW: the pages show the annotations as they were after a step (listAt() in
    // activity.js). The data never changes: no events about annotations, no undo steps, the
    // v-model stays. While it is on, the user can only look (viewOnly): no drawing, selecting,
    // answering or undo. Your code can still change the data; the steps are then rebuilt.
    // ===================================================================

    /** How long a step stays at 1× (ms); 2× and 4× are faster. */
    const REPLAY_STEP_TIME = 1000
    const REPLAY_SPEEDS = [1, 2, 4]
    const replayTotal = computed(() => activity.value.length)
    /** What the pages show: the annotations as they were after the step, or all of them. */
    const shownAnnotations = computed(() => (replayOn.value ? listAt(store.annotations.value, activity.value, replayStep.value) : store.annotations.value))
    const shownByPage = computed(() => (replayOn.value ? groupByPage(shownAnnotations.value) : store.annotationsByPage.value))
    /** The id of the annotation of the step shown (the ring is around it), or null. */
    const replayMark = computed(() => (replayOn.value ? (activity.value[replayStep.value - 1]?.annotationId ?? null) : null))
    /** The bars on screen (<PdfReplayBar>, the viewer's): without one, the toolbar has no Replay button. */
    const replayBars = new Set()
    const hasReplayBar = shallowRef(false)

    let shownKey = null // the step shown, to find it again when the steps change
    let replayTimer = 0
    let playSource = 'api' // who pressed Play: the steps that follow come from them
    let reveal = 0 // a newer step makes the pages stop going to an older one
    let toolBeforeReplay = null

    const replayInfo = () => ({ on: replayOn.value, step: replayStep.value, total: replayTotal.value, playing: replayPlaying.value, speed: replaySpeed.value })
    let lastReplayInfo = JSON.stringify(replayInfo())
    /** replay-change, once for each change (a step and the end of playing are one change). */
    function announceReplay() {
      const info = replayInfo()
      const text = JSON.stringify(info)
      if (text === lastReplayInfo) return
      lastReplayInfo = text
      emit('replay-change', info)
    }

    function stopTimer() {
      if (replayTimer) clearTimeout(replayTimer)
      replayTimer = 0
    }
    /** While playing: the next step after one step's time (from now). */
    function scheduleNext() {
      stopTimer()
      if (!replayOn.value || !replayPlaying.value || destroyed) return
      replayTimer = setTimeout(() => {
        replayTimer = 0
        act(playSource, nextStep)
      }, REPLAY_STEP_TIME / replaySpeed.value)
    }
    async function nextStep() {
      if (!replayOn.value || !replayPlaying.value) return
      show(replayStep.value + 1)
      announceReplay()
      await goToShown()
      scheduleNext()
    }

    /** Show step n (1 to the last); at the last step, playing stops. */
    function show(n) {
      const step = clamp(n, 1, replayTotal.value)
      replayStep.value = step
      shownKey = stepKey(activity.value[step - 1])
      if (step >= replayTotal.value) replayPlaying.value = false
    }
    /** The pages go to the mark of the step shown, when it is not on screen. */
    function goToShown() {
      const id = replayMark.value
      const run = ++reveal
      if (!id) return Promise.resolve(false)
      const placeOf = () => (run === reveal ? (shownAnnotations.value.find((annotation) => annotation.id === id) ?? null) : null)
      return revealPlace(placeOf, view, { onlyIfHidden: true })
    }
    /** Turn the replay on at step n: nothing selected, the Select tool (yours comes back after). */
    function begin(n) {
      toolBeforeReplay = store.activeTool.value
      store.selectAnnotation(null)
      if (toolBeforeReplay !== 'select') setTool('select')
      replayOn.value = true
      show(n)
    }

    const speedProblem = (name, speed) => {
      if (REPLAY_SPEEDS.includes(speed)) return false
      const got = typeof speed === 'number' ? String(speed) : (JSON.stringify(speed) ?? String(speed))
      console.warn(`[vue-pdf-annotator] ${name}(): speed must be 1, 2 or 4, but got ${got}. It stays ${replaySpeed.value}.`)
      return true
    }

    /** Start at step 1, paused. @returns {Promise<boolean>} false when there is nothing to replay. */
    async function startReplay() {
      if (replayOn.value) return true
      if (!replayTotal.value) return false
      begin(1)
      announceReplay()
      await goToShown()
      return true
    }

    /** Show step n (rounded, kept between 1 and the last); off: start there. Playing goes on from it. */
    async function replayTo(n) {
      if (typeof n !== 'number' || !Number.isFinite(n)) {
        const got = JSON.stringify(n) ?? String(n)
        console.warn(`[vue-pdf-annotator] replayTo(): give a step number, like 3, but got ${got}. Nothing changes.`)
        return false
      }
      if (!replayTotal.value) return false
      stopTimer()
      const step = Math.round(n)
      if (replayOn.value) show(step)
      else begin(step)
      announceReplay()
      await goToShown()
      scheduleNext()
      return true
    }

    /** Play from the step shown (off: from step 1; at the last step: from step 1 again). */
    async function playReplay(options) {
      const speed = isPlainObject(options) ? options.speed : undefined
      if (speed !== undefined && !speedProblem('playReplay', speed)) replaySpeed.value = speed
      if (!replayTotal.value) return false
      stopTimer()
      playSource = activeSource ?? 'api'
      replayPlaying.value = true
      if (!replayOn.value) begin(1)
      else if (replayStep.value >= replayTotal.value) show(1)
      if (replayTotal.value === 1) replayPlaying.value = false
      announceReplay()
      await goToShown()
      scheduleNext()
      return true
    }

    /** @returns {boolean} true when it was playing. */
    function pauseReplay() {
      if (!replayPlaying.value) return false
      stopTimer()
      replayPlaying.value = false
      announceReplay()
      return true
    }

    /** 1, 2 or 4 (kept for the next replay). While playing, the next step comes at the new speed. */
    function setReplaySpeed(speed) {
      if (speedProblem('setReplaySpeed', speed)) return false
      replaySpeed.value = speed
      if (replayPlaying.value) scheduleNext()
      announceReplay()
      return true
    }

    /** Off: the pages show everything as it is now; the tool you had comes back. @returns {boolean} true when it was on. */
    function stopReplay() {
      if (!replayOn.value) return false
      stopTimer()
      reveal++
      replayOn.value = false
      replayPlaying.value = false
      replayStep.value = 0
      shownKey = null
      const tool = toolBeforeReplay
      toolBeforeReplay = null
      if (tool && tool !== 'select') setTool(tool)
      announceReplay()
      return true
    }

    // The data changed during a replay (your code, v-model): the same step stays shown, wherever
    // it is now; when it is gone, the same number (at most the last). Nothing left: it ends.
    watch(
      activity,
      (steps) => {
        if (!replayOn.value) return
        if (!steps.length) {
          stopReplay()
          return
        }
        const index = steps.findIndex((step) => stepKey(step) === shownKey)
        show(index >= 0 ? index + 1 : replayStep.value)
        announceReplay()
      },
      { flush: 'sync' },
    )
    onScopeDispose(() => {
      stopTimer()
      replayOn.value = false
      replayPlaying.value = false
    })

    // ===================================================================
    // Read-only views of the state
    // ===================================================================

    /**
     * Reactive and read-only. In Vue, use it in templates and computed();
     * outside Vue, read it whenever you need the current value.
     * (`annotations` / `selectedAnnotation` are the live internal objects:
     * read them, never change them; use the methods instead.)
     */
    const state = readonly(
      reactive({
        src: currentSrc,
        isLoading: doc.isLoading,
        errorMessage: doc.errorMessage,
        passwordPrompt: doc.passwordPrompt,
        passwordCancelled: doc.passwordCancelled,
        isReady,
        totalPages: doc.totalPages,
        currentPage: pagination.currentPage,
        canGoPrev: pagination.canGoPrev,
        canGoNext: pagination.canGoNext,
        zoomMode: zoom.mode,
        scale: zoom.scale,
        canZoomIn: zoom.canZoomIn,
        canZoomOut: zoom.canZoomOut,
        layoutMode: layout.layoutMode,
        columns: layout.columns,
        isPaged: layout.isPaged,
        activeTool: store.activeTool,
        toolKept,
        tools: toolbarTools,
        readOnly: isReadOnly,
        replay: readonly(reactive({ on: replayOn, step: replayStep, total: replayTotal, playing: replayPlaying, speed: replaySpeed })),
        user: currentUser,
        annotations: store.annotations,
        selectedId: store.selectedId,
        selectedAnnotation: store.selectedAnnotation,
        canUndo: history.canUndo,
        canRedo: history.canRedo,
        toolStyles,
        find: finder.state,
        openComments,
      }),
    )

    /** A plain, non-reactive snapshot of the state (safe to log, store or send). */
    function getState() {
      return {
        src: currentSrc.value,
        isLoading: doc.isLoading.value,
        errorMessage: doc.errorMessage.value,
        passwordPrompt: doc.passwordPrompt.value,
        passwordCancelled: doc.passwordCancelled.value,
        isReady: isReady.value,
        totalPages: doc.totalPages.value,
        currentPage: pagination.currentPage.value,
        canGoPrev: pagination.canGoPrev.value,
        canGoNext: pagination.canGoNext.value,
        zoomMode: zoom.mode.value,
        scale: zoom.scale.value,
        canZoomIn: zoom.canZoomIn.value,
        canZoomOut: zoom.canZoomOut.value,
        layoutMode: layout.layoutMode.value,
        columns: layout.columns.value,
        isPaged: layout.isPaged.value,
        activeTool: store.activeTool.value,
        toolKept: toolKept.value,
        tools: [...toolbarTools.value],
        readOnly: isReadOnly.value,
        replay: replayInfo(),
        user: currentUser.value ? { ...currentUser.value } : null,
        annotations: store.exportAnnotations(),
        selectedId: store.selectedId.value,
        selectedAnnotation: copyOrNull(store.selectedAnnotation.value),
        canUndo: history.canUndo.value,
        canRedo: history.canRedo.value,
        toolStyles: JSON.parse(JSON.stringify(toolStyles.value)),
        find: finder.snapshot(),
        openComments: openComments.value,
      }
    }

    // ===================================================================
    // PRIVATE: for the library's own components only
    // ===================================================================
    const conversationPanels = new Set()
    const conversationOpeners = new Set()
    const hasConversationPanel = shallowRef(false)
    // Several views of the pages (a renderPage() box, the scrolling pages…) may show the
    // selected annotation; its menu shows in ONE of them: see menuViewFor().
    const menuCandidates = reactive(new Map()) // view token -> true while it could show the menu
    const lastUsedView = shallowRef(null) // the view the user pressed in last

    const internal = {
      act,
      // Raw refs the components render from (no read-only proxies around PDF.js objects).
      pdfDocument: doc.pdfDocument,
      baseSize,
      isSizeReady,
      zoomOptions: zoom.zoomOptions,
      zoomSelectValue: zoom.selectValue,
      annotations: store.annotations,
      /** What the pages draw, by page: during a replay, the annotations as they were then. */
      annotationsByPage: shownByPage,
      /** The same, as a list (the strip next to the scrollbar). */
      shownAnnotations,
      selectedId: store.selectedId,
      drawingType: effectiveDrawingType,
      /** load(src, { annotations }) replaced the list: listener(list), right after `document-loaded`. */
      onListSwap: (listener) => swapListeners.add(listener),

      /** Before the instance is destroyed: listener(). @returns {() => void} Forget it. */
      onDestroy(listener) {
        destroyListeners.add(listener)
        return () => destroyListeners.delete(listener)
      },

      /** The view renders this instance and can scroll: { scrollToPage(n) } or null. */
      attachView(nextView) {
        view = nextView ?? null
      },
      /** A view went away. Only forgets it if it is still the attached one (another <PdfPages> may have taken over). */
      detachView(oldView) {
        if (view === oldView) view = null
      },
      /** The view measured its visible area (drives "fit" zoom). */
      setViewportSize(size) {
        act('system', () => (viewportSize.value = { width: size.width, height: size.height }))
      },
      /** The user scrolled: this page is now being read. Does NOT scroll again. */
      setVisiblePage(page) {
        act('user', () => pagination.goToPage(page))
      },
      /** Opened with loadOnDemand (thumbnails then wait for their page: see drawnPages). */
      loadOnDemand: Boolean(loadOnDemand),
      drawnPages,
      /** A view drew this page (so its data is downloaded). */
      markPageDrawn(pageNumber) {
        if (drawnPages.value.has(pageNumber)) return
        drawnPages.value = new Set(drawnPages.value).add(pageNumber)
      },
      /** A page failed to draw ({ error, pageNumber } from PdfPage). */
      reportRenderError({ error, pageNumber }) {
        act('system', () =>
          emit('error', { code: 'render-failed', message: `Page ${pageNumber} could not be drawn.`, error, pageNumber }),
        )
      },

      // ----- What the USER does in the interface: lock rules are applied here -----
      toolStyles,
      /**
       * The user saved something typed in the note box (a comment, a replacement,
       * an insertion), or picked a button of the text menu. Not tied to the active
       * tool: the text is typed after the click, and the tool may have changed since
       * (and a found word is offered with the Select tool).
       */
      createNoted(shape) {
        if (destroyed || viewOnly.value) return undefined
        const appearance = { ...toolStyles.value[shape.type], ...shape.appearance }
        return act('user', () => addAnnotation({ ...shape, appearance, author: currentUser.value }))
      },
      /** Placement of comment drafts and their editor. */
      trackRect: (target, callback, getView) => (destroyed ? () => {} : trackRect(target, callback, getView)),
      drawEnd(shape) {
        if (!effectiveDrawingType.value) return
        // The look comes from the tool style; the shape may override parts of it.
        const appearance = { ...toolStyles.value[shape.type], ...shape.appearance }
        return act('user', () => addAnnotation({ ...shape, appearance, author: currentUser.value }))
      },
      /**
       * A text box's rendered size no longer matches its stored size (its font
       * changed). Correct the box. Source 'system': not an undo step of its own.
       */
      fitTextBox(id, size) {
        const annotation = findAnnotation(id)
        if (!annotation || annotation.type !== 'text') return
        const { width, height } = annotation.geometry
        if (Math.abs(size.width - width) < 1e-3 && Math.abs(size.height - height) < 1e-3) return
        act('system', () => updateAnnotation(id, { geometry: { width: size.width, height: size.height } }))
      },
      /** @returns the updateAnnotation Promise, or undefined when refused. */
      userUpdate(id, patch) {
        const annotation = findAnnotation(id)
        if (!annotation || isLocked(annotation)) return undefined
        return act('user', () => updateAnnotation(id, patch))
      },
      /** May the user answer in (or resolve) this annotation's conversation? */
      canReply(annotation) {
        return !destroyed && !viewOnly.value && Boolean(annotation) && !isLocked(annotation)
      },
      /** May the user change or remove this reply? Only its author can (or anyone, for a reply without one). */
      canEditReply(reply) {
        if (destroyed || viewOnly.value || !reply) return false
        return !reply.author || reply.author.id === String(currentUser.value?.id ?? '')
      },
      /** The user's conversation actions. Each returns the method's Promise, or undefined when refused. */
      userAddReply(id, text) {
        if (!internal.canReply(findAnnotation(id))) return undefined
        return act('user', () => addReply(id, text))
      },
      userUpdateReply(id, replyId, text) {
        const annotation = findAnnotation(id)
        if (!internal.canReply(annotation) || !internal.canEditReply(findReply(annotation, replyId))) return undefined
        return act('user', () => updateReply(id, replyId, text))
      },
      userDeleteReply(id, replyId) {
        const annotation = findAnnotation(id)
        if (!internal.canReply(annotation) || !internal.canEditReply(findReply(annotation, replyId))) return undefined
        return act('user', () => deleteReply(id, replyId))
      },
      userResolve(id) {
        if (!internal.canReply(findAnnotation(id))) return undefined
        return act('user', () => resolve(id))
      },
      userReopen(id) {
        if (!internal.canReply(findAnnotation(id))) return undefined
        return act('user', () => reopen(id))
      },
      // ----- Page comments (typed in the comments panel, about the page being read) -----
      /** Post a page comment. @returns the addAnnotation Promise, or undefined when refused (no text, read-only). */
      createPageComment(pageNumber, text) {
        const words = typeof text === 'string' ? text.trim() : ''
        if (destroyed || viewOnly.value || !words) return undefined
        return act('user', () => addAnnotation({ type: 'page-comment', pageNumber, content: { text: words }, author: currentUser.value }))
      },
      /** May the user change or delete this page comment's text? Like a reply: only its author (or anyone, without one). */
      canEditPageComment(annotation) {
        return annotation?.type === 'page-comment' && internal.canReply(annotation) && internal.canEditReply(annotation)
      },
      userUpdatePageComment(id, text) {
        const words = typeof text === 'string' ? text.trim() : ''
        if (!words || !internal.canEditPageComment(findAnnotation(id))) return undefined
        return act('user', () => updateAnnotation(id, { content: { text: words } }))
      },
      /** Its text is the comment: deleting the text deletes the page comment (no empty card stays). */
      userDeletePageComment(id) {
        if (!internal.canEditPageComment(findAnnotation(id))) return undefined
        return act('user', () => deleteAnnotation(id))
      },
      // ----- One selection menu across several views -----
      /** A view of the pages could show the selection menu now (or no longer). */
      offerMenu(token, possible) {
        if (possible) menuCandidates.set(token, true)
        else menuCandidates.delete(token)
      },
      /** The user pressed in this view. */
      useView(token) {
        lastUsedView.value = token
      },
      /** A view went away. */
      forgetView(token) {
        menuCandidates.delete(token)
        if (lastUsedView.value === token) lastUsedView.value = null
      },
      /** Which view shows the menu: the one pressed in last, if it can; else the first that can. */
      menuViewFor() {
        if (lastUsedView.value !== null && menuCandidates.has(lastUsedView.value)) return lastUsedView.value
        return menuCandidates.keys().next().value ?? null
      },

      // ----- The strip of marks next to a scrollbar (PdfScrollMarks) -----
      /** Where the marks are, measured in `inView`: see markPositions(). Reads the store's own annotations. */
      markPositions,
      /** The user clicked a mark's line: scroll `inView` to it, select it (its menu opens). */
      // During a replay (the strip): only the pages go there, and a playing replay pauses
      userScrollTo: (id, inView) =>
        act('user', () => {
          if (replayOn.value) pauseReplay()
          return scrollToAnnotation(id, {}, inView)
        }),

      // ----- Find in the PDF -----
      /** Every match (the service's own objects: read them, never change them). */
      findResults: finder.results,
      /** The number of the current match, or -1. */
      findCurrent: finder.current,
      findHitsByPage,
      /** Where the matches are, measured in `inView` (see placeInPdf): [{ index, pageNumber, position, text, before, after }]. */
      findPositions(inView) {
        const place = placeInPdf(inView)
        return finder.results.value.map((result) => ({
          index: result.index,
          pageNumber: result.pageNumber,
          position: place(result.pageNumber, withinPage(result)),
          text: result.text,
          before: result.before,
          after: result.after,
        }))
      },
      hasFindBar,
      /** A find bar is on screen (Ctrl+F opens it now). @returns {() => void} It went away. */
      registerFindBar() {
        const token = {}
        findBars.add(token)
        hasFindBar.value = true
        return () => {
          findBars.delete(token)
          hasFindBar.value = findBars.size > 0
        }
      },
      findFocus,
      /** The words of the last search (the bar shows them when it opens again). */
      lastFindWords: () => finder.lastWords(),
      userFind: (words, options) => (destroyed ? undefined : act('user', () => finder.find(words, options))),
      /** Next (1) or previous (-1) match, brought into view in `inView` (default: the attached view). */
      userFindStep: (direction, inView = view) => (destroyed ? undefined : act('user', () => (direction < 0 ? finder.previous(revealIn(inView)) : finder.next(revealIn(inView))))),
      /** The user clicked a match's line on a strip: bring it into view in that strip's view. */
      userGoToFindResult: (index, inView = view) => (destroyed ? undefined : act('user', () => finder.goTo(index, revealIn(inView)))),
      /** The user clicked a found word on the page: it becomes the current one. */
      userPickFindResult: (index) => (destroyed ? undefined : act('user', () => finder.pick(index))),
      userOpenFind: () => (destroyed ? undefined : act('user', openFind)),
      userCloseFind: () => (destroyed ? undefined : act('user', () => finder.closeBar())),

      // ----- Going through the open comments, the summary (see review.js) -----
      openComments,
      documentTitle,
      hasCommentSteps,
      /** The steps of the Activity list (the live list: read it, never change it). */
      activity,
      /** A comments panel with arrows is shown (N goes to the next open comment now). @returns {() => void} It went away. */
      registerCommentSteps() {
        const token = {}
        commentSteppers.add(token)
        hasCommentSteps.value = true
        return () => {
          commentSteppers.delete(token)
          hasCommentSteps.value = commentSteppers.size > 0
        }
      },
      /** Told { id, number, total, pageNumber } when the user goes to another open comment. @returns {() => void} */
      onCommentStep(listener) {
        commentStepListeners.add(listener)
        return () => commentStepListeners.delete(listener)
      },
      /** The person chosen with a Comments panel's People button: an id, '' (no author id) or null (everyone). */
      commentAuthor,
      /** The arrows, N and Shift+N: the next (1) or previous (-1) open comment (of the chosen person). */
      userStepComment: (direction) => (destroyed || replayOn.value ? undefined : act('user', () => stepComment(direction, commentAuthor.value))),

      // ----- Opening a conversation (the Reply button -> a comments panel) -----
      /** true while a comments panel (<PdfComments>) is shown somewhere: the Reply button needs one. */
      hasConversationPanel,
      /** A comments panel registers: open(id) shows that conversation, ready to answer. @returns {() => void} */
      addConversationPanel(open) {
        conversationPanels.add(open)
        hasConversationPanel.value = true
        return () => {
          conversationPanels.delete(open)
          hasConversationPanel.value = conversationPanels.size > 0
        }
      },
      /** Told before a conversation opens (the viewer shows its Comments tab). @returns {() => void} */
      onOpenConversation(listener) {
        conversationOpeners.add(listener)
        return () => conversationOpeners.delete(listener)
      },
      /** The user wants to answer: select the annotation and open its conversation. @returns {boolean} false when no panel can show it. */
      openConversation(id) {
        if (destroyed || replayOn.value || !conversationPanels.size || !findAnnotation(id)) return false
        act('user', () => store.selectAnnotation(id))
        for (const listener of [...conversationOpeners]) listener(id)
        for (const open of [...conversationPanels]) open(id)
        return true
      },
      userDelete(id) {
        const annotation = findAnnotation(id)
        if (!annotation || isLocked(annotation)) return
        act('user', () => deleteAnnotation(id))
      },
      userSelect(id) {
        if (replayOn.value && id !== null && id !== undefined) return // nothing is selected during a replay
        act('user', () => store.selectAnnotation(id))
      },
      /** Esc with nothing selected: put the tool away (back to Select). @returns {boolean} true if it did. */
      userDropTool() {
        if (destroyed || store.activeTool.value === 'select') return false
        return act('user', () => setTool('select'))
      },
      /**
       * comment-after-draw "required" and no comment was given: take the new drawing
       * back as if it was never made (its undo step is applied and then forgotten, so
       * Redo cannot bring it back). When something else changed since, delete it.
       */
      withdrawDrawing(id) {
        if (destroyed || !findAnnotation(id)) return
        const top = history.peek('undo')
        const isItsStep = top?.changes.length === 1 && top.changes[0].before === null && top.changes[0].after?.id === id
        if (isItsStep && internal.userUndo()) {
          history.discard('redo')
          announceHistory()
          return
        }
        internal.userDelete(id)
      },
      /** Ctrl+Z / the toolbar. Refused in a read-only instance, during a replay and for locked annotations. */
      userUndo() {
        if (destroyed || viewOnly.value) return false
        return act('user', () => step('undo', { asUser: true }))
      },
      userRedo() {
        if (destroyed || viewOnly.value) return false
        return act('user', () => step('redo', { asUser: true }))
      },

      // ----- Replay a review (the Replay button, <PdfReplayBar>, the keys) -----
      /** The user may not change anything (read-only, or a replay is on). */
      viewOnly,
      replayOn,
      /** The id of the annotation of the step shown (the ring), or null. */
      replayMark,
      hasReplayBar,
      /** A replay bar is shown: the toolbar has a Replay button. @returns {() => void} It went away. */
      registerReplayBar() {
        const token = {}
        replayBars.add(token)
        hasReplayBar.value = true
        return () => {
          replayBars.delete(token)
          hasReplayBar.value = replayBars.size > 0
        }
      },
      /** The Replay button: start, or end it. */
      userToggleReplay: () => (destroyed ? undefined : act('user', () => (replayOn.value ? stopReplay() : startReplay()))),
      userReplayTo: (n) => (destroyed ? undefined : act('user', () => replayTo(n))),
      /** Previous (-1) / next (1). */
      userStepReplay: (direction) => (destroyed || !replayOn.value ? undefined : act('user', () => replayTo(replayStep.value + (direction < 0 ? -1 : 1)))),
      userPlayReplay: () => (destroyed ? undefined : act('user', () => playReplay())),
      userPauseReplay: () => (destroyed ? undefined : act('user', pauseReplay)),
      /** The Play / Pause button and Space. */
      userTogglePlay: () => (destroyed ? undefined : act('user', () => (replayPlaying.value ? pauseReplay() : playReplay()))),
      userSetReplaySpeed: (speed) => (destroyed ? undefined : act('user', () => setReplaySpeed(speed))),
      /** The speed button: 1× → 2× → 4× → 1×. */
      userNextSpeed: () => (destroyed ? undefined : act('user', () => setReplaySpeed(REPLAY_SPEEDS[(REPLAY_SPEEDS.indexOf(replaySpeed.value) + 1) % REPLAY_SPEEDS.length]))),
      userStopReplay: () => (destroyed ? undefined : act('user', stopReplay)),
      /** The user scrolled the pages (wheel, touch, keys, the scrollbar): a playing replay pauses. */
      userMovedDuringReplay: () => (destroyed || !replayPlaying.value ? undefined : act('user', pauseReplay)),
    }

    // ===================================================================
    // Public methods
    // ===================================================================

    /** Wrap a method: refuse after destroy(), and default the source to 'api'. */
    const method = (fn) =>
      (...args) => {
        if (destroyed) {
          console.warn('[vue-pdf-annotator] This instance was destroyed; the call is ignored.')
          return undefined
        }
        return activeSource ? fn(...args) : act('api', () => fn(...args))
      }

    // First load on the next microtask, so `annotator.on(...)` written right
    // after createPdfAnnotator() still hears `document-loading`.
    queueMicrotask(() => {
      if (!destroyed && !loadRequested) act('system', () => openSource(initialSource))
    })

    return {
      /** Reactive, read-only state (see above). */
      state,
      getState,

      // Events
      on: emitter.on,
      off: emitter.off,
      once: emitter.once,

      // Before-hooks: addHook('before-delete', fn) -> remove(). See src/core/hooks.js.
      addHook: (name, fn) => hookRegistry.add(name, fn),

      // Document
      load: method(load),
      submitPassword: method(submitPassword),
      cancelPassword: method(cancelPassword),
      retryPassword: method(retryPassword),
      setWorkerSrc: method(setWorkerSrc),

      // Navigation
      goToPage: method(goToPage),
      nextPage: method(nextPage),
      prevPage: method(prevPage),

      // Zoom and layout
      setZoom: method(setZoom),
      zoomIn: method(zoomIn),
      zoomOut: method(zoomOut),
      getZoom,
      setLayoutMode: method((mode) => layout.setLayoutMode(mode)),

      // Tools, user, read-only
      setTool: method(setTool),
      setTools: method(setTools),
      setReadOnly: method(setReadOnly),
      setUser: method(setUser),

      // Annotations
      addAnnotation: method(addAnnotation),
      updateAnnotation: method(updateAnnotation),
      deleteAnnotation: method(deleteAnnotation),
      clearAnnotations: method(clearAnnotations),
      setAnnotations: method(setAnnotations),
      // Nothing is selected during a replay
      selectAnnotation: method((id) => (replayOn.value && id !== null && id !== undefined ? false : store.selectAnnotation(id))),
      getAnnotation: (id) => copyOrNull(findAnnotation(id)),
      getSelectedAnnotation: () => copyOrNull(store.selectedAnnotation.value),
      exportAnnotations: () => store.exportAnnotations(),
      isAnnotationLocked: isLocked,

      // Conversations (any annotation can have replies; see "Replies" in annotationModel.js)
      addReply: method(addReply),
      updateReply: method(updateReply),
      deleteReply: method(deleteReply),
      resolve: method(resolve),
      reopen: method(reopen),

      // Undo / redo (no hooks run; events carry meta.cause = 'undo' | 'redo')
      /** Go back one step. @returns {boolean} true if something changed. */
      undo: method(() => step('undo')),
      /** Go forward again. @returns {boolean} true if something changed. */
      redo: method(() => step('redo')),
      /** Forget every step, e.g. after saving. */
      clearHistory: method(forgetHistory),

      // Where annotations are on screen (to place your own UI next to them)
      getAnnotationRect,
      /** Where each mark is in the whole PDF (0 to 1), for a strip of marks next to a scrollbar. */
      getMarkPositions: (options) => (destroyed ? [] : getMarkPositions(options)),
      // After destroy() it tracks nothing but still returns a stop function (safe to call).
      trackAnnotationRect: (target, callback) => (destroyed ? () => {} : trackAnnotationRect(target, callback)),
      scrollToAnnotation: method(scrollToAnnotation),

      // The end of a review (see src/core/review.js)
      /**
       * Go to the next open comment and select it. Promise of a copy of it, or null when none is open.
       * { author: '8' }: only the comments that person started (not the panel's choice: everyone by default).
       */
      nextOpenComment: method((options) => stepComment(1, authorOption('nextOpenComment', options))),
      /** The same, backwards. */
      previousOpenComment: method((options) => stepComment(-1, authorOption('previousOpenComment', options))),
      /** Every comment and text change, by page, with the counts; or as 'csv', 'text' or 'html'. */
      getReviewSummary,
      /** Every step of the review, oldest first: a mark made, a reply, a resolve (plain copies). */
      getActivity,

      // Replay a review: the pages show the annotations as they were after a step; the data never changes
      /** Start at step 1, paused. Promise of false when there is nothing to replay. */
      startReplay: method(startReplay),
      /** Show step n (from 1); off: start there. Playing goes on from it. */
      replayTo: method(replayTo),
      /** Play (about one step a second at 1×); { speed: 1 | 2 | 4 }. At the last step it stops. */
      playReplay: method(playReplay),
      pauseReplay: method(pauseReplay),
      /** 1, 2 or 4; kept for the next replay. */
      setReplaySpeed: method(setReplaySpeed),
      /** End it: everything as it is now; the tool you had comes back. */
      stopReplay: method(stopReplay),

      // Find in the PDF (the built-in bar and the marks on the pages use the same; see src/core/find.js)
      /** Find words: Promise of every match (copies). The marks show on the pages; the first match is brought into view. */
      find: method(finder.find),
      findNext: method(() => finder.next()),
      findPrevious: method(() => finder.previous()),
      goToFindResult: method(finder.goToResult),
      clearFind: method(finder.clear),
      getFindResults: () => {
        if (destroyed) return []
        const place = placeInPdf()
        return finder.results.value.map((result) => copyMatch(result, place))
      },
      /** Open the built-in find bar (the viewer's or <PdfFindBar>), ready to type. */
      openFind: method(openFind),
      /** Close the find bar; the search is cleared. */
      closeFind: method(() => finder.closeBar()),

      // Tool styles (the look of NEW annotations; not part of undo)
      setToolStyle: method(setToolStyle),
      getToolStyle,

      // Thumbnails (no annotations are drawn on them; see src/core/thumbnails.js)
      /**
       * renderThumbnail({ pageNumber, maxWidth?, maxHeight?, pixelRatio?, type?, quality?, signal? })
       * -> Promise<{ pageNumber, blob, type, width, height, pixelWidth, pixelHeight }>
       * You own any object URL you create from `blob`.
       */
      renderThumbnail: (options) => thumbnails.renderThumbnail(options),
      /**
       * Same options. -> Promise<{ ...thumbnail, url, revoke() }>
       * The URL is revoked automatically when the document changes or the instance is destroyed.
       */
      createThumbnailUrl: (options) => thumbnails.createThumbnailUrl(options),

      // Life-cycle
      destroy,
      isDestroyed: () => destroyed,

      [INTERNAL]: { ...internal, disposeThumbnails: thumbnails.dispose },
    }
  })

  /**
   * Free everything: cancel loading, release the PDF and its worker, stop all
   * watchers and remove all listeners. Safe to call twice.
   */
  function destroy() {
    if (destroyed || destroying) return
    destroying = true
    // mountPages() removes its pages first, while a text being typed can still be saved.
    for (const listener of [...destroyListeners]) {
      try {
        listener()
      } catch (error) {
        console.error('[vue-pdf-annotator] Removing the pages failed.', error)
      }
    }
    destroyed = true
    instance[INTERNAL].attachView(null)
    instance[INTERNAL].disposeThumbnails() // rejects pending renders with 'destroyed', revokes managed URLs
    scope.stop() // runs onScopeDispose: releases the PDF document
    emitter.clear()
    hookRegistry.clear() // changes still waiting for an async hook resolve as cancelled
  }

  // Created inside a component (or another effect scope)? Then clean up
  // automatically when it goes away. Outside of one, call destroy() yourself.
  if (getCurrentScope()) onScopeDispose(destroy)

  return instance
}
