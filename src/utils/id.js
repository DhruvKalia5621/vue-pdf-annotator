// src/utils/id.js

/**
 * Create a unique id for an annotation, e.g. "ann_8f3a1c2e-...".
 *
 * Uses the browser's built-in `crypto.randomUUID()` when available (it is in
 * all modern browsers on https and localhost). Older environments fall back
 * to time + random digits, which is unique enough for a single document.
 *
 * @returns {string}
 */
export function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ann_${crypto.randomUUID()}`
  }
  return `ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}