// src/utils/slots.js
// A slot the developer gives always replaces ours, even when it shows nothing. Vue does it the
// other way: `<slot>ours</slot>` shows ours whenever the slot given renders nothing, such as a
// `v-if` that is false. So the components write `<slot v-if="$slots.x" name="x" />` with ours in
// a `v-else`, and a box around a slot (a menu) asks `slotShows()` whether to show at all.
import { Comment, Fragment, Text, isVNode } from 'vue'

/** Whether rendered slot content shows something: not only comments (a false v-if), blank text or empty fragments. */
function hasContent(vnodes) {
  return vnodes.some((vnode) => {
    if (!isVNode(vnode)) return vnode != null && String(vnode).trim() !== ''
    if (vnode.type === Comment) return false
    if (vnode.type === Text) return String(vnode.children ?? '').trim() !== ''
    if (vnode.type === Fragment) return Array.isArray(vnode.children) ? hasContent(vnode.children) : Boolean(vnode.children)
    return true
  })
}

/**
 * Whether a slot shows something with these props: false when it is not given or renders nothing.
 * Call it while rendering (in the template), like the slot itself.
 */
export function slotShows(slot, props) {
  if (!slot) return false
  const vnodes = slot(props)
  return hasContent(Array.isArray(vnodes) ? vnodes : [vnodes])
}
