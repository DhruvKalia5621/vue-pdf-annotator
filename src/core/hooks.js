// src/core/hooks.js
// ---------------------------------------------------------------------------
// BEFORE-HOOKS: let the developer DECIDE about a change before it happens.
// (Events only tell you afterwards.)
//
//   annotator.addHook('before-delete', (annotation, { source, user }) => {
//     if (source === 'user' && annotation.author?.id !== user?.id) return false // cancel
//   })
//
//   annotator.addHook('before-create', async (annotation) => {
//     const saved = await api.save(annotation)        // wait for the server
//     if (!saved.ok) return false                      // ...and cancel if it failed
//     annotation.custom.serverId = saved.id            // change it before it is stored
//   })
//
// What a hook can return:
//   false                       cancel the change
//   an annotation object        use THIS instead (it is validated again)
//   anything else / nothing     go ahead (with any changes made to the argument)
//   a Promise of the above      the change waits for it
//
// Several hooks of the same kind run in the order they were added; each gets
// the result of the previous one. The first `false` stops the chain.
// A hook that throws (or rejects) cancels the change, and the instance emits
// `error` with code 'hook-failed'.
// ---------------------------------------------------------------------------

/**
 *   hook            first argument               context (second argument)
 *   --------------  ---------------------------  ---------------------------------
 *   before-create   the new annotation (a copy)  { source, user }
 *   before-update   the RESULT of the change     { source, user, previous, patch, reply? }
 *                                                reply: { action, replyId? } for a change of the
 *                                                conversation; action 'add' | 'update' | 'delete' |
 *                                                'resolve' | 'reopen'
 *   before-delete   the annotation (a copy)      { source, user }
 */
export const HOOKS = Object.freeze(['before-create', 'before-update', 'before-delete'])

/** The camelCase names accepted in createPdfAnnotator({ hooks: { ... } }). */
export const HOOK_OPTION_NAMES = Object.freeze({
  beforeCreate: 'before-create',
  beforeUpdate: 'before-update',
  beforeDelete: 'before-delete',
})

/** Returned by runHooks when a hook cancelled the change. */
export const CANCEL = Symbol('pdfpv-cancel')

export const isThenable = (value) => value !== null && typeof value === 'object' && typeof value.then === 'function'

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * Run hooks one after another.
 * SYNCHRONOUS while every hook returns synchronously (so a change with no
 * async hook still happens immediately); a Promise from the first async one on.
 * A hook that throws makes this throw (or reject): the caller handles it.
 *
 * @param {Function[]} fns
 * @param {object} draft - What the hooks decide about (they may change it).
 * @param {object} context
 * @returns {object|typeof CANCEL|Promise<object|typeof CANCEL>}
 */
export function runHooks(fns, draft, context) {
  const step = (index, value) => {
    for (let i = index; i < fns.length; i++) {
      const result = fns[i](value, context)
      if (isThenable(result)) {
        return Promise.resolve(result).then((resolved) => {
          const next = applyResult(value, resolved)
          return next === CANCEL ? CANCEL : step(i + 1, next)
        })
      }
      value = applyResult(value, result)
      if (value === CANCEL) return CANCEL
    }
    return value
  }
  return step(0, draft)
}

function applyResult(value, result) {
  if (result === false) return CANCEL
  if (isPlainObject(result)) return result
  return value
}

/**
 * The hook lists of one instance.
 * @returns {{ add(name, fn): () => void, list(name): Function[], clear(): void }}
 */
export function createHookRegistry() {
  const registry = new Map(HOOKS.map((name) => [name, []]))

  return {
    /** Add a hook. @returns {() => void} Call it to remove the hook again. */
    add(name, fn) {
      if (!registry.has(name)) {
        throw new TypeError(`[vue-pdf-annotator] Unknown hook "${name}". Known hooks: ${HOOKS.join(', ')}.`)
      }
      if (typeof fn !== 'function') throw new TypeError(`[vue-pdf-annotator] The "${name}" hook must be a function.`)
      // Wrapped, so adding the same function twice gives two independent entries.
      const entry = (value, context) => fn(value, context)
      registry.get(name).push(entry)
      return () => {
        const list = registry.get(name)
        const index = list.indexOf(entry)
        if (index >= 0) list.splice(index, 1)
      }
    },
    /** A SNAPSHOT of the hooks (adding/removing one during a run does not affect that run). */
    list(name) {
      return [...registry.get(name)]
    },
    clear() {
      for (const list of registry.values()) list.length = 0
    },
  }
}
