// src/utils/height.js
// Parts that scroll inside themselves (the pages, the full viewer) need a box with a height.
// These tell whether a box has one, and choose one for the full viewer when it has none.

const PROBE_HEIGHT = 10000 // px: higher than any screen

/** Put something very high in the box for a moment: does the box grow with it? (Nothing is painted in between.) */
export function growsWithContent(box) {
  const probe = box.ownerDocument.createElement('div')
  probe.style.height = `${PROBE_HEIGHT}px`
  probe.style.flex = 'none'
  box.append(probe)
  const grows = box.offsetHeight >= PROBE_HEIGHT
  probe.remove()
  return grows
}

/**
 * A height for a box that has none: the rest of the window, from where the box starts on the
 * page, less the padding, borders and margins under it (when nothing comes after it: a footer
 * is content, and the page scrolls to it). The whole window when less than half of it is left.
 * A CSS value, so it follows the window when it changes size.
 */
export function restOfWindow(box) {
  const doc = box.ownerDocument
  const view = doc.defaultView
  // For a moment the box is as high as the window, so the page is higher than the window too
  // and its height says where the page ends. (Nothing is painted in between.)
  const saved = box.style.height
  box.style.height = `${view.innerHeight}px`
  const rect = box.getBoundingClientRect()
  const top = Math.max(0, Math.round(rect.top + view.scrollY))
  // Measured, not added up from the styles: margins that collapse count once
  const under = followedByContent(box) ? 0 : Math.max(0, Math.round(doc.documentElement.scrollHeight - (rect.bottom + view.scrollY)))
  box.style.height = saved
  const rest = view.innerHeight - top - under
  return rest >= view.innerHeight / 2 ? `calc(100dvh - ${top + under}px)` : '100dvh'
}

/** Does anything with a size come after the box on the page (not counting what floats over it)? */
function followedByContent(box) {
  const body = box.ownerDocument.body
  for (let element = box; element && element !== body; element = element.parentElement) {
    for (let next = element.nextElementSibling; next; next = next.nextElementSibling) {
      const { position } = getComputedStyle(next)
      if (position !== 'absolute' && position !== 'fixed' && next.getBoundingClientRect().height > 0) return true
    }
  }
  return false
}

let noteGiven = false
/** A note in the console, once per page (several viewers need it only once). */
export function noteOnce(message) {
  if (noteGiven) return
  noteGiven = true
  console.info(message)
}
