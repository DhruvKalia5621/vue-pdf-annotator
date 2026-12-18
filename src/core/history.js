// src/core/history.js
// ---------------------------------------------------------------------------
// UNDO / REDO: two stacks of steps.
//
//   undo stack  [ step1, step2, step3 ]   <- undo() takes the LAST one
//   redo stack  [ ]                       <- what undo() took goes here
//
// A STEP is one user action: { changes: [{ before, after, index }, ...] }
//   before  the annotation BEFORE the action (null = it did not exist)
//   after   the annotation AFTER the action  (null = it was deleted)
//   index   its position in the list (so an undone delete comes back in the
//           same place, which keeps the drawing order)
//
// Most steps hold one change; clearAnnotations() is ONE step with many.
// Undo puts every `before` back; redo puts every `after` back.
//
// This file only keeps the stacks. Applying a step (and the events it
// fires) is done by the instance (src/core/createPdfAnnotator.js).
// ---------------------------------------------------------------------------
import { computed, shallowRef } from 'vue'

/** Steps kept by default. The oldest is forgotten when there are more. */
export const DEFAULT_HISTORY_LIMIT = 100

/**
 * @param {{ limit?: number }} [options]
 */
export function createHistory({ limit = DEFAULT_HISTORY_LIMIT } = {}) {
  // Arrays are REPLACED on every change (never edited in place), so Vue
  // notices and `canUndo` / `canRedo` stay reactive.
  const undoStack = shallowRef([])
  const redoStack = shallowRef([])

  const stackOf = (direction) => (direction === 'undo' ? undoStack : redoStack)
  const otherOf = (direction) => (direction === 'undo' ? redoStack : undoStack)

  return {
    canUndo: computed(() => undoStack.value.length > 0),
    canRedo: computed(() => redoStack.value.length > 0),

    /** { canUndo, canRedo, undoCount, redoCount }: the `history-change` payload. */
    info() {
      return {
        canUndo: undoStack.value.length > 0,
        canRedo: redoStack.value.length > 0,
        undoCount: undoStack.value.length,
        redoCount: redoStack.value.length,
      }
    },

    /** A NEW action: add it, and forget what could be redone (that branch is gone). */
    push(step) {
      const next = [...undoStack.value, step]
      if (next.length > limit) next.splice(0, next.length - limit)
      undoStack.value = next
      redoStack.value = []
    },

    /** The step undo() / redo() would apply next, or null. */
    peek(direction) {
      const stack = stackOf(direction).value
      return stack.length ? stack[stack.length - 1] : null
    },

    /** The step was applied: move it to the other stack. */
    move(direction) {
      const stack = stackOf(direction)
      const step = stack.value[stack.value.length - 1]
      if (!step) return
      stack.value = stack.value.slice(0, -1)
      otherOf(direction).value = [...otherOf(direction).value, step]
    },

    /** The step can no longer be applied (its annotations changed elsewhere): forget it. */
    discard(direction) {
      const stack = stackOf(direction)
      stack.value = stack.value.slice(0, -1)
    },

    /** Forget everything. @returns {boolean} true if there was anything to forget. */
    clear() {
      const had = undoStack.value.length > 0 || redoStack.value.length > 0
      undoStack.value = []
      redoStack.value = []
      return had
    },
  }
}
