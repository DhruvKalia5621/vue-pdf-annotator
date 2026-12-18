// src/core/emitter.js
// ---------------------------------------------------------------------------
// A tiny event emitter: on / off / once / emit. Plain JavaScript, no Vue, so
// the events work the same with or without a Vue component around them.
//
// Two safety rules:
//   - A listener that THROWS never breaks the library or the other listeners:
//     the error is logged and the next listener still runs.
//   - A misspelled event name ('annotation-create') logs a warning, because
//     otherwise the listener would silently never be called.
//
// The special name '*' listens to EVERY event: fn(name, payload, meta).
// Handy for logging and debugging.
// ---------------------------------------------------------------------------

const WILDCARD = '*'

/**
 * @param {readonly string[]} [knownEvents] - Valid names; others trigger a warning in on().
 */
export function createEmitter(knownEvents) {
  /** Map { eventName -> Set of listener functions } */
  const listeners = new Map()

  /**
   * Start listening.
   * @param {string} name - An event name, or '*' for all events.
   * @param {Function} listener
   * @returns {() => void} Call it to stop listening (same as off()).
   */
  function on(name, listener) {
    if (typeof listener !== 'function') {
      throw new TypeError(`[vue-pdf-annotator] on("${name}", listener): listener must be a function.`)
    }
    if (knownEvents && name !== WILDCARD && !knownEvents.includes(name)) {
      console.warn(`[vue-pdf-annotator] Unknown event "${name}". Known events: ${knownEvents.join(', ')}.`)
    }
    let set = listeners.get(name)
    if (!set) listeners.set(name, (set = new Set()))
    set.add(listener)
    return () => off(name, listener)
  }

  /** Stop listening. Unknown listeners are ignored. */
  function off(name, listener) {
    listeners.get(name)?.delete(listener)
  }

  /** Listen for the NEXT occurrence only. Returns an unsubscribe function. */
  function once(name, listener) {
    const stop = on(name, (...args) => {
      stop()
      listener(...args)
    })
    return stop
  }

  /** Call one listener, never letting its error escape. */
  function callSafely(name, listener, args) {
    try {
      listener(...args)
    } catch (error) {
      console.error(`[vue-pdf-annotator] A listener for "${name}" threw an error:`, error)
    }
  }

  /** Notify the listeners of `name`, then the '*' listeners. */
  function emit(name, payload, meta) {
    // Copy the set first: a listener may call off() / once() while we loop.
    for (const listener of [...(listeners.get(name) ?? [])]) callSafely(name, listener, [payload, meta])
    for (const listener of [...(listeners.get(WILDCARD) ?? [])]) callSafely(name, listener, [name, payload, meta])
  }

  /** Remove every listener (used by destroy()). */
  function clear() {
    listeners.clear()
  }

  return { on, off, once, emit, clear }
}
