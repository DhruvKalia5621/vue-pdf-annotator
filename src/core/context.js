// src/core/context.js
// ---------------------------------------------------------------------------
// How BUILDING-BLOCK components find their annotator instance.
//
// Every block (<PdfPages>, <PdfThumbnails>, <PdfToolbar>, ...) works on ONE
// instance. Give it in either of two ways:
//
//   1) As a prop, on each block:
//        <PdfPages :annotator="annotator" />
//
//   2) Once, for everything inside a component (no prop needed below it):
//        const annotator = createPdfAnnotator({ src: '/file.pdf' })
//        provideAnnotator(annotator)
//        ...
//        <PdfToolbar />  <PdfPages />  <PdfThumbnails />
//
// The prop wins when both are present. The instance is read ONCE when the
// block is created: to show another instance, re-create the block
// (for example with :key).
// ---------------------------------------------------------------------------
import { computed, inject, provide } from 'vue'
import { INTERNAL } from './createPdfAnnotator.js'

/** Key under which a parent shares its instance with every block below it. */
export const ANNOTATOR_KEY = Symbol('pdfpv-annotator')

/**
 * Set by <PdfAnnotatorViewer>: its blocks are already inside a themed `.pdfpv`
 * box, so they must not start a theme of their own (that would reset it).
 */
export const THEME_ROOT_KEY = Symbol('pdfpv-theme-root')

/**
 * Set by <PdfAnnotatorViewer>: a ref with how many px at the top of the pages
 * its floating style bar covers (0 when it is not shown). <PdfPages> keeps its
 * menus out of that strip, so they never hide behind the bar.
 */
export const TOP_INSET_KEY = Symbol('pdfpv-top-inset')

/**
 * Set by renderPage(): <PdfPages> shows ONE page, fitted to its box, instead of
 * the scrolling pages. A reactive { pageNumber, fit, autoHeight }.
 */
export const SINGLE_PAGE_KEY = Symbol('pdfpv-single-page')

const isInstance = (value) => Boolean(value && typeof value === 'object' && value[INTERNAL])

/**
 * Share an instance with every building block inside the current component.
 * Call it in `setup()`.
 * @param {object} instance - from createPdfAnnotator()
 * @returns {object} The same instance (handy for chaining).
 */
export function provideAnnotator(instance) {
  if (!isInstance(instance)) {
    throw new TypeError('[vue-pdf-annotator] provideAnnotator() needs an instance created by createPdfAnnotator().')
  }
  provide(ANNOTATOR_KEY, instance)
  return instance
}

/**
 * The instance a block works on: its `annotator` prop, or the one a parent
 * provided. Throws a clear error when there is none.
 *
 * @param {object|null|undefined} fromProp
 * @param {string} componentName - for the error message
 */
export function useAnnotator(fromProp, componentName = 'This component') {
  const instance = fromProp ?? inject(ANNOTATOR_KEY, null)
  if (!isInstance(instance)) {
    throw new Error(
      `[vue-pdf-annotator] ${componentName} needs an annotator instance: pass :annotator="..." ` +
        'or call provideAnnotator(instance) in a parent component.',
    )
  }
  if (instance.isDestroyed()) {
    console.warn(`[vue-pdf-annotator] ${componentName} received an instance that was already destroyed.`)
  }
  return instance
}

/**
 * Theme attributes for a block's root element.
 * Used on its own, a block is its own theme root (`pdfpv-root` + data-theme);
 * inside <PdfAnnotatorViewer> it simply inherits the viewer's theme.
 *
 * @param {{ theme?: string }} props
 * @returns {import('vue').ComputedRef<object>} Bind with v-bind="themeAttrs".
 */
export function useBlockTheme(props) {
  const insideThemedRoot = inject(THEME_ROOT_KEY, false)
  return computed(() =>
    insideThemedRoot ? {} : { class: 'pdfpv-root', 'data-theme': props.theme || 'light' },
  )
}
