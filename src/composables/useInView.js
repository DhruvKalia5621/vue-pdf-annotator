// src/composables/useInView.js
// ---------------------------------------------------------------------------
// "Is this element near the visible area of its scroll container?"
//
// This is what makes the viewer fast: a 300-page PDF only draws the handful
// of pages the user can actually see (plus a safety margin), and frees the
// rest. It uses the browser's IntersectionObserver, which is much cheaper than
// listening to scroll events.
//
// The scroll container is handed down by a parent via provide/inject:
//   parent:  provide(SCROLL_ROOT_KEY, scrollerRef)
//   child:   const isNear = useInView(elRef)
// ---------------------------------------------------------------------------
import { ref, inject, onMounted, onBeforeUnmount } from 'vue'
import { RENDER_MARGIN } from '../constants.js'

/** The key parents use to share their scrollable element with descendants. */
export const SCROLL_ROOT_KEY = Symbol('pdfpv-scroll-root')

/**
 * @param {import('vue').Ref<HTMLElement|null>} elementRef - Element to watch.
 * @param {object} [options]
 * @param {string} [options.rootMargin] - Extra distance around the visible area.
 * @returns {import('vue').Ref<boolean>} true while the element is near the viewport.
 */
export function useInView(elementRef, { rootMargin = RENDER_MARGIN } = {}) {
  const scrollRoot = inject(SCROLL_ROOT_KEY, null) // null = use the browser window
  const isNear = ref(false)
  let observer = null

  onMounted(() => {
    // Very old browsers: skip the optimization and always render.
    if (typeof IntersectionObserver === 'undefined') {
      isNear.value = true
      return
    }
    observer = new IntersectionObserver(
      ([entry]) => {
        isNear.value = entry.isIntersecting
      },
      { root: scrollRoot?.value ?? null, rootMargin },
    )
    observer.observe(elementRef.value)
  })

  onBeforeUnmount(() => observer?.disconnect())

  return isNear
}
