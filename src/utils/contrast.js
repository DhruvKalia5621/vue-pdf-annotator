// src/utils/contrast.js
// ---------------------------------------------------------------------------
// A readable color ON TOP of a given color: dark on light ones (yellow,
// white...), white on dark ones. Used by comment pins and text-edit tags.
// ---------------------------------------------------------------------------

/**
 * @param {string} color - '#rrggbb' (other notations count as dark).
 * @returns {string}
 */
export function contrastColor(color) {
  const match = /^#([0-9a-f]{6})$/i.exec(color)
  if (!match) return '#ffffff'
  const n = parseInt(match[1], 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#1f2937' : '#ffffff'
}
