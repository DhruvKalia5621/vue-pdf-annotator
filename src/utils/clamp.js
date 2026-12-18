// src/utils/clamp.js

/**
 * Keep a number inside a range.
 * Example: clamp(10, 1, 5) -> 5   |   clamp(-2, 1, 5) -> 1   |   clamp(3, 1, 5) -> 3
 *
 * We use it for page numbers (1..totalPages) and zoom (ZOOM_MIN..ZOOM_MAX).
 *
 * @param {number} value - The number to limit.
 * @param {number} min   - Lowest allowed value.
 * @param {number} max   - Highest allowed value.
 * @returns {number} The value, forced to lie between min and max.
 */
export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}
