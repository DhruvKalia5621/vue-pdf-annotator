// src/utils/annotationKeys.js
// ---------------------------------------------------------------------------
// Keyboard shortcuts, shared by every block that can have focus (pages,
// annotation list, the full viewer):
//   Delete / Backspace              delete the selected annotation (unless locked)
//   Escape                          deselect it; with nothing selected, back to the Select tool
//   Ctrl+Z  (Cmd+Z on Mac)          undo
//   Ctrl+Y, Ctrl+Shift+Z            redo
//   Ctrl+F  (Cmd+F on Mac)          open the find bar (only where there is one:
//                                   otherwise the browser's own Find stays)
//   N, Shift+N                      the next / previous open comment (only where a
//                                   comments panel with arrows is shown)
//   During a replay: Space          play or pause
//                    ← / →          the step before / the next step
//                    Esc            end the replay
//                    PageUp, ↑...   scroll as always, and pause it
// (While typing in a field, the field keeps its own undo.)
//
// A block that handled a key calls preventDefault(); an outer element with the
// same handler (the full viewer) then skips it, so nothing happens twice.
// ---------------------------------------------------------------------------

/** Typing in a field (page number box, zoom dropdown, a text annotation...) must never delete annotations. */
export function isTypingTarget(target) {
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName) || target?.isContentEditable === true
}

/**
 * N: the next open comment; Shift+N: the one before. Only where a comments panel with arrows is
 * shown (<PdfComments>, the viewer's), and not while typing.
 * @returns {boolean} true when the key was used.
 */
export function handleCommentKey(event, internal) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false
  if ((event.key !== 'n' && event.key !== 'N') || !internal.hasCommentSteps?.value || isTypingTarget(event.target)) return false
  event.preventDefault()
  if (!event.repeat) internal.userStepComment(event.shiftKey ? -1 : 1)
  return true
}

/** Keys that scroll the pages: during a replay they pause it (and still scroll). */
const SCROLL_KEYS = ['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown']

/**
 * The keys of a replay, while one is on (not while typing). Space and Enter on a button are the
 * button's own; on the slider, its arrows, Home and End are its own (Esc still ends it).
 * @returns {boolean} true when the key was used.
 */
export function handleReplayKey(event, internal) {
  if (event.defaultPrevented || !internal.replayOn?.value || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false
  const target = event.target
  const onSlider = target?.tagName === 'INPUT' && target.type === 'range'
  if (isTypingTarget(target) && !onSlider) return false
  if (event.key === 'Escape') {
    event.preventDefault()
    internal.userStopReplay()
    return true
  }
  if (onSlider) return false
  if (SCROLL_KEYS.includes(event.key)) {
    internal.userMovedDuringReplay()
    return false
  }
  if (event.key === ' ' && target?.tagName !== 'BUTTON') {
    event.preventDefault() // not a scroll of the pages
    if (!event.repeat) internal.userTogglePlay()
    return true
  }
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault()
    internal.userStepReplay(event.key === 'ArrowLeft' ? -1 : 1)
    return true
  }
  return false
}

/**
 * @param {KeyboardEvent} event
 * @param {object} internal - instance[INTERNAL]
 */
export function handleAnnotationKey(event, internal) {
  if (event.defaultPrevented) return
  if (handleReplayKey(event, internal)) return
  const isCommand = (event.ctrlKey || event.metaKey) && !event.altKey
  // Also while typing in a field of the viewer (a comment): Find changes nothing there.
  if (isCommand && !event.shiftKey && event.key.toLowerCase() === 'f' && internal.hasFindBar?.value) {
    event.preventDefault()
    internal.userOpenFind()
    return
  }
  if (isTypingTarget(event.target)) return
  if (handleCommentKey(event, internal)) return
  if (isCommand) {
    const key = event.key.toLowerCase()
    const isUndo = key === 'z' && !event.shiftKey
    const isRedo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)
    if (isUndo || isRedo) {
      event.preventDefault()
      if (isUndo) internal.userUndo()
      else internal.userRedo()
    }
    return
  }
  const id = internal.selectedId.value
  if (!id) {
    if (event.key === 'Escape' && internal.userDropTool()) event.preventDefault()
    return
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault() // Backspace must not also navigate "back" in old browsers
    internal.userDelete(id)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    internal.userSelect(null)
  }
}
