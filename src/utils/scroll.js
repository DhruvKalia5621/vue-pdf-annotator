// src/utils/scroll.js

/**
 * Scroll a container just enough to make `element` fully visible.
 *
 * Why not `element.scrollIntoView()`? It also scrolls every ancestor, which
 * could scroll the developer's whole web page. This function only ever moves
 * the ONE container we give it.
 *
 * Requirement: `container` must be positioned (CSS `position: relative`), so
 * that `element.offsetTop` is measured from the container.
 *
 * @param {HTMLElement} container - The scrollable box.
 * @param {HTMLElement} element   - A descendant that should become visible.
 * @param {number} [padding=8]    - Extra breathing room in pixels.
 */
export function scrollIntoContainer(container, element, padding = 8) {
  const top = element.offsetTop
  const bottom = top + element.offsetHeight

  if (top - padding < container.scrollTop) {
    container.scrollTop = top - padding // element is above: scroll up
  } else if (bottom + padding > container.scrollTop + container.clientHeight) {
    container.scrollTop = bottom + padding - container.clientHeight // below: scroll down
  }
}
