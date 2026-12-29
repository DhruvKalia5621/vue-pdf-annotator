// src/mountPages.js
// ---------------------------------------------------------------------------
// The pages in any HTML element, without writing a Vue template:
//
//   import { createPdfAnnotator } from 'vue-pdf-annotator/core'
//   import { mountPages } from 'vue-pdf-annotator'
//   import 'vue-pdf-annotator/style.css'
//
//   const annotator = createPdfAnnotator({ src: '/file.pdf' })
//   const pages = mountPages(annotator, { container: document.querySelector('#pages') })
//   pages.update({ theme: 'dark' })
//   pages.unmount() // the annotator stays; annotator.destroy() also unmounts
//
// renderPage() is the same with ONE page of its own, fitted to the box:
//
//   const view = renderPage(annotator, { container: box, pageNumber: 3, fit: 'page' })
//   view.update({ pageNumber: 4 })
//
// It is NOT a second version of the pages: it runs a small Vue app that holds
// only <PdfPages>. So it lives in the main entry, never in 'vue-pdf-annotator/core'.
//
// `parts` are the slots of <PdfPages> for people without a template. Each is
//   a text                       shown as text, never as HTML
//   a Vue component              gets the slot's data as props
//   a function (box, data)       fills `box` with HTML elements; may return
//                                { update(data), cleanup() }
// ---------------------------------------------------------------------------
import { createApp, defineComponent, getCurrentScope, h, markRaw, onBeforeUnmount, onMounted, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import PdfPages from './components/PdfPages.vue'
import { INTERNAL } from './core/createPdfAnnotator.js'
import { ANNOTATOR_KEY, SINGLE_PAGE_KEY } from './core/context.js'
import { growsWithContent } from './utils/height.js'

/** Name in `parts` -> slot of <PdfPages>. (scripts/check-types.mjs compares them with the types.) */
export const PART_SLOTS = {
  loading: 'loading',
  empty: 'empty',
  error: 'error',
  passwordPrompt: 'password-prompt',
  selectionMenu: 'selection-menu',
  selectionPopover: 'selection-popover',
  textSelectionMenu: 'text-selection-menu',
  textInsertMenu: 'text-insert-menu',
  scrollMark: 'scroll-mark',
}
/** The options update() can change. */
const LOOK_OPTIONS = ['theme', 'colors', 'selectionMenu', 'commentAfterDraw', 'commentBadges', 'keepTool', 'scrollMarks', 'wheelZoom', 'parts']

const STYLE_CHECK_DELAY = 500 // ms: a stylesheet may still be loading

/** What is mounted in each container: container -> unmount(). (mountPages() and renderPage() replace each other.) */
const mounted = new WeakMap()

/** The two ways in: all pages, scrolling; or one page of its own. */
const PAGES = { prefix: '[vue-pdf-annotator] mountPages()', name: 'mountPages', single: false }
const ONE_PAGE = { prefix: '[vue-pdf-annotator] renderPage()', name: 'renderPage', single: true }
const FITS = ['page', 'width']

/**
 * Show the pages of an annotator in an element.
 * @param {object} annotator - from createPdfAnnotator()
 * @param {object} options
 * @param {Element} options.container - give it a height; what is already in it stays
 * @param {string} [options.theme] - 'light' | 'dark' | 'amber'
 * @param {string[]} [options.colors] - the colors of the selection menu
 * @param {boolean} [options.selectionMenu] - false: no menu next to the selected annotation
 * @param {boolean | 'required'} [options.commentAfterDraw] - true: ask for a comment right after a shape is drawn;
 *   'required': without one, the drawing is taken back
 * @param {boolean} [options.commentBadges] - false: no comment badges on the annotations
 * @param {boolean} [options.keepTool] - false: after each drawing, back to Select with it selected (default true: tools stay)
 * @param {boolean | 'comments'} [options.scrollMarks] - true: a strip next to the scrollbar with one line per mark;
 *   'comments': only the marks with a comment (default false)
 * @param {boolean} [options.wheelZoom] - false: Ctrl + wheel and a touchpad pinch are left to the browser
 *   (default true: they zoom the pages, around the pointer)
 * @param {object} [options.parts] - your own texts, menus and messages (see above)
 * @returns {{ update(options: object): void, unmount(): void }}
 */
export function mountPages(annotator, options) {
  return mountInto(annotator, options, PAGES)
}

/**
 * Show ONE page of an annotator in an element, fitted to it, with drawing, marks and menus.
 * It has its own page and size: goToPage() and the zoom do not move it, and it does not
 * change the current page. The same other options as mountPages().
 * @param {object} annotator - from createPdfAnnotator()
 * @param {object} options
 * @param {Element} options.container - the box; without a height, it grows to the page's height
 * @param {number} [options.pageNumber=1] - the page; outside the document, the nearest one (and a warning)
 * @param {'page'|'width'|number} [options.fit='page'] - the whole page in the box, as wide as the box, or a zoom (1 = 100%)
 * @returns {{ update(options: object): void, unmount(): void }}
 */
export function renderPage(annotator, options) {
  return mountInto(annotator, options, ONE_PAGE)
}

function mountInto(annotator, options, kind) {
  const { prefix } = kind
  const { container, pageNumber, fit, ...look } = options ?? {}
  // Everything is checked first: a wrong call leaves what is already mounted alone.
  checkAnnotator(annotator, prefix)
  checkContainer(container, prefix)
  if (kind.single) checkPageNumber(pageNumber, prefix)
  else extraOptions({ pageNumber, fit }, look)
  const page = kind.single ? reactive({ pageNumber: pageNumber ?? 1, fit: checkFit(fit, prefix), autoHeight: false }) : null
  checkLook(look, prefix)
  mounted.get(container)?.()

  const current = shallowRef(mergeLook({}, look))
  const box = container.ownerDocument.createElement('div')
  box.style.cssText = 'width: 100%; height: 100%'
  const app = createApp({ name: kind.single ? 'RenderedPage' : 'MountedPages', render: () => renderPages(annotator, current.value, prefix) })
  app.provide(ANNOTATOR_KEY, annotator) // useAnnotator() works in your own components
  if (page) app.provide(SINGLE_PAGE_KEY, page)

  let stop = () => {}
  let isMounted = true
  function unmount() {
    if (!isMounted) return
    isMounted = false
    stop()
    if (mounted.get(container) === unmount) mounted.delete(container)
    app.unmount() // a text box being typed in is saved here, so before the annotator is destroyed
    box.remove()
  }

  container.append(box)
  mounted.set(container, unmount)
  const forget = annotator[INTERNAL].onDestroy(unmount)
  // One page in a box without a height: the page at the box's width, and the box as tall as the page.
  // (Fitting the whole page to such a box would shrink both, step by step, to nothing.)
  const onGrows = page ? () => (page.autoHeight = true) : null
  if (page && box.offsetWidth && growsWithContent(box)) page.autoHeight = true
  const stopChecks = checkSurroundings(box, prefix, onGrows)
  stop = () => {
    forget()
    stopChecks()
  }
  try {
    app.mount(box)
  } catch (error) {
    stop()
    mounted.delete(container)
    box.remove()
    throw error
  }
  // Called inside a Vue component: the pages go away with it.
  if (getCurrentScope()) onScopeDispose(unmount)

  return {
    update(next) {
      if (!isMounted) return
      const { container: moved, pageNumber: nextPage, fit: nextFit, ...changes } = next ?? {}
      if (moved !== undefined && moved !== container) {
        console.warn(`${prefix}: update() cannot change the container. Call unmount(), then ${kind.name}() with the new one.`)
      }
      if (page) {
        checkPageNumber(nextPage, prefix) // throws before anything changes
        if (nextPage !== undefined) page.pageNumber = nextPage
        if (nextFit !== undefined) page.fit = checkFit(nextFit, prefix)
      } else extraOptions({ pageNumber: nextPage, fit: nextFit }, changes)
      checkLook(changes, prefix)
      current.value = mergeLook(current.value, changes)
    },
    unmount,
  }
}

/** mountPages() does not know pageNumber and fit: give them back to the options, so checkLook() warns about them. */
function extraOptions(extra, look) {
  for (const [name, value] of Object.entries(extra)) if (value !== undefined) look[name] = value
}

// ---------------------------------------------------------------------------
// Checking what was given
// ---------------------------------------------------------------------------
const isElement = (value) => value?.nodeType === 1

function describe(value) {
  if (value === null || value === undefined) return String(value)
  return Array.isArray(value) ? 'an array' : typeof value === 'object' ? 'an object' : `a ${typeof value}`
}

function checkAnnotator(annotator, prefix) {
  if (!annotator?.[INTERNAL]) {
    throw new TypeError(`${prefix} needs an annotator from createPdfAnnotator() as its first argument, but got ${describe(annotator)}.`)
  }
  if (annotator.isDestroyed()) {
    throw new TypeError(`${prefix}: this annotator was already destroyed. Create a new one with createPdfAnnotator().`)
  }
}

function checkContainer(container, prefix) {
  if (isElement(container)) return
  const start = `${prefix} needs a container element, but got`
  if (typeof container === 'string') {
    throw new TypeError(`${start} the text "${container}". Use container: document.querySelector('${container}').`)
  }
  const hint = container === null || container === undefined ? ' Does the element exist yet at this moment?' : ''
  throw new TypeError(`${start} ${describe(container)}.${hint}`)
}

/** renderPage(): a page number, or nothing (page 1). Out of range is fine: the nearest page is shown, with a warning. */
function checkPageNumber(pageNumber, prefix) {
  if (pageNumber === undefined || Number.isFinite(pageNumber)) return
  throw new TypeError(`${prefix}: pageNumber must be a number, like 3, but got ${typeof pageNumber === 'string' ? `the text "${pageNumber}"` : describe(pageNumber)}.`)
}

/** renderPage(): 'page', 'width' or a zoom above 0. Anything else: a warning, and 'page'. */
function checkFit(fit, prefix) {
  if (fit === undefined) return 'page'
  if (FITS.includes(fit) || (Number.isFinite(fit) && fit > 0)) return fit
  console.warn(`${prefix}: fit must be 'page', 'width' or a number above 0 (1 = 100%), but got ${JSON.stringify(fit) ?? describe(fit)}. It uses 'page'.`)
  return 'page'
}

function checkLook({ parts, ...look }, prefix) {
  const single = prefix === ONE_PAGE.prefix
  const known = single ? ['pageNumber', 'fit', ...LOOK_OPTIONS] : LOOK_OPTIONS
  for (const name of Object.keys(look)) {
    if (!LOOK_OPTIONS.includes(name)) console.warn(`${prefix}: unknown option "${name}". It knows container, ${known.join(', ')}.`)
  }
  if (look.scrollMarks !== undefined && look.scrollMarks !== null) {
    if (single) console.warn(`${prefix} shows one page, with no scrollbar to mark: scrollMarks does nothing here.`)
    else if (!isScrollMarks(look.scrollMarks)) {
      console.warn(`${prefix}: scrollMarks must be true, false or 'comments', but got ${JSON.stringify(look.scrollMarks) ?? describe(look.scrollMarks)}. It shows no strip.`)
    }
  }
  if (single && look.wheelZoom !== undefined && look.wheelZoom !== null) {
    console.warn(`${prefix} keeps its own size (fit): wheelZoom does nothing here.`)
  }
  for (const [name, part] of Object.entries(parts ?? {})) {
    if (single && name === 'scrollMark' && part !== null && part !== undefined) {
      console.warn(`${prefix} shows one page, with no scrollbar to mark: parts.scrollMark does nothing here.`)
    }
    if (!Object.hasOwn(PART_SLOTS, name)) {
      console.warn(`${prefix}: unknown part "${name}". It knows ${Object.keys(PART_SLOTS).join(', ')}.`)
    } else if (!isPart(part)) {
      throw new TypeError(
        `${prefix}: the part "${name}" must be a text, a Vue component or a function (box, data), but got ` +
          `${isElement(part) ? 'an HTML element. Use a function: (box) => box.append(element)' : describe(part)}.`,
      )
    }
  }
}

const isScrollMarks = (value) => typeof value === 'boolean' || value === 'comments'

const isPart = (part) =>
  part === null || part === undefined || typeof part === 'string' || typeof part === 'function' ||
  (typeof part === 'object' && !Array.isArray(part) && !part.nodeType)

/** The new options over the old ones. Parts are changed one by one; null or undefined = ours again. */
function mergeLook(before, { parts, ...look }) {
  const merged = { ...before, ...look, parts: { ...before.parts } }
  for (const [name, part] of Object.entries(parts ?? {})) {
    if (part === null || part === undefined) delete merged.parts[name]
    else if (Object.hasOwn(PART_SLOTS, name)) merged.parts[name] = typeof part === 'object' ? markRaw(part) : part
  }
  return merged
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function renderPages(annotator, { theme, colors, selectionMenu, commentAfterDraw, commentBadges, keepTool, scrollMarks, wheelZoom, parts }, prefix) {
  const slots = {}
  for (const [name, part] of Object.entries(parts)) slots[PART_SLOTS[name]] = (data) => renderPart(name, part, data, prefix)
  // <PdfPages> looks once at WHICH slots it has, so another set of parts needs a new one (the annotator keeps page and zoom).
  const key = Object.keys(parts).sort().join()
  const props = { key, annotator, theme, colors, selectionMenu, commentAfterDraw, commentBadges, keepTool, scrollMarks: isScrollMarks(scrollMarks) ? scrollMarks : undefined, wheelZoom }
  for (const name of Object.keys(props)) if (props[name] == null) props[name] = undefined // left out: the block's default
  return h(PdfPages, props, slots)
}

function renderPart(name, part, data = {}, prefix) {
  if (typeof part === 'string') return part
  if (typeof part === 'function') return h(FunctionPart, { name, run: part, data, prefix })
  return h(part, propsFor(part, data))
}

/** Only the props a component declares; otherwise the rest would end up as HTML attributes. */
function propsFor(component, data) {
  const { props } = component
  // Props that come from elsewhere cannot be listed here: give it everything.
  if (component.extends || component.mixins || component.__asyncLoader) return data
  const declared = Array.isArray(props) ? props : Object.keys(props ?? {})
  return Object.fromEntries(declared.map((prop) => [camelCase(prop), prop]).filter(([key]) => key in data).map(([key]) => [key, data[key]]))
}
const camelCase = (text) => text.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())

/** Did something change that can be seen? (The functions in the data are new each time, but do the same.) */
function hasChanged(before, after, ignored) {
  const names = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...names].some((name) => name !== ignored && typeof after[name] !== 'function' && !Object.is(before[name], after[name]))
}

/**
 * A part given as a function: an empty box that the function fills. Each call gets a NEW box, and we never take
 * elements out of an old one: they may belong to another framework (React) that removes them a moment later.
 */
const FunctionPart = defineComponent({
  name: 'FunctionPart',
  props: { name: { type: String, required: true }, run: { type: Function, required: true }, data: { type: Object, required: true }, prefix: { type: String, required: true } },
  setup(props) {
    const place = ref(null)
    let result = null

    /** An error in your function must not break the pages. */
    function attempt(fn) {
      try {
        return fn()
      } catch (error) {
        console.error(`${props.prefix}: the part "${props.name}" failed.`, error)
        return null
      }
    }
    function fill() {
      const box = place.value.ownerDocument.createElement('div')
      box.style.display = 'contents' // your elements sit in our menu as if the box was not there
      place.value.replaceChildren(box)
      result = attempt(() => props.run(box, props.data))
    }
    function cleanUp() {
      if (typeof result?.cleanup === 'function') attempt(() => result.cleanup())
      result = null
    }

    onMounted(fill)
    watch(
      [() => props.run, () => props.data],
      ([run, data], [oldRun, oldData]) => {
        if (run === oldRun && typeof result?.update === 'function') {
          if (hasChanged(oldData, data)) attempt(() => result.update(data))
        } else if (run !== oldRun || hasChanged(oldData, data, 'placement')) {
          // `placement` alone changes while scrolling: not worth starting again.
          cleanUp()
          fill()
        }
      },
      { flush: 'post' },
    )
    onBeforeUnmount(cleanUp)
    return () => h('div', { ref: place, style: 'display: contents' })
  },
})

// ---------------------------------------------------------------------------
// Two common mistakes, told in the console: no height, no stylesheet
// ---------------------------------------------------------------------------
/**
 * Looks once, when the box is first visible. `onGrows`: what to do instead of the height warning.
 * @returns {() => void} Stop looking.
 */
function checkSurroundings(box, prefix, onGrows = null) {
  if (typeof ResizeObserver !== 'function') return () => {}
  let timer
  const observer = new ResizeObserver(() => {
    if (!box.offsetWidth || !box.offsetHeight) return // hidden: wait until it is shown
    observer.disconnect()
    if (onGrows && growsWithContent(box)) onGrows()
    else if (!onGrows && growsWithContent(box)) {
      console.warn(
        `${prefix}: the container has no fixed height, so it grows as long as the whole PDF: every page is drawn ` +
          'and goToPage() cannot scroll. Give it a height, for example style="height: 600px".',
      )
    }
    timer = setTimeout(() => {
      const root = box.querySelector('.pdfpv-pages')
      if (root && root.isConnected && !getComputedStyle(root).getPropertyValue('--pdfpv-bg')) {
        console.warn(`${prefix}: the styles are missing. Add: import 'vue-pdf-annotator/style.css'`)
      }
    }, STYLE_CHECK_DELAY)
  })
  observer.observe(box)
  return () => {
    observer.disconnect()
    clearTimeout(timer)
  }
}

