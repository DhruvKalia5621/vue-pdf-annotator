// src/annotations/geometry.js
// ---------------------------------------------------------------------------
// Pure math helpers for annotations. No Vue, no DOM state: just numbers in,
// numbers out, so they are easy to test.
//
// THE KEY IDEA: NORMALIZED COORDINATES
// Every position is stored as a fraction of the page, from 0 to 1:
//
//     (0,0) ────────────► x         x = 0.5 means "half way across the page"
//       │  ┌──────────┐             y = 0.25 means "a quarter of the way down"
//       │  │  page    │
//       ▼  └──────────┘
//       y                  (1,1) = bottom-right corner
//
// Why? A rectangle at x = 0.25 stays at 25% of the page width whether the page
// is 400px or 1600px wide. So annotations survive zoom changes, window resizes
// and different layouts WITHOUT any recalculation, and the saved JSON does not
// depend on the screen it was drawn on.
// ---------------------------------------------------------------------------
import { clamp } from '../utils/clamp.js'

/** Keep a number between 0 and 1. */
export const clamp01 = (value) => clamp(value, 0, 1)

/** Round to 6 decimals so saved JSON stays short (0.123457 instead of 0.12345678901). */
const round6 = (value) => Math.round(value * 1e6) / 1e6

/**
 * Convert a pointer (mouse/touch/pen) position into normalized page
 * coordinates, relative to an element (the page's SVG layer).
 *
 * @param {{ clientX: number, clientY: number }} event - Any pointer event.
 * @param {Element} element - The element that covers exactly one page.
 * @returns {{ x: number, y: number }} Position from 0 to 1 (clamped to the page).
 */
export function pointerToNormalized(event, element) {
  const rect = element.getBoundingClientRect() // where the page is on screen right now
  if (!rect.width || !rect.height) return { x: 0, y: 0 } // page not laid out yet
  return {
    x: clamp01((event.clientX - rect.left) / rect.width),
    y: clamp01((event.clientY - rect.top) / rect.height),
  }
}

/**
 * Build a bounding box from two corner points, in ANY drag direction.
 * Dragging up-left gives the same box as dragging down-right.
 *
 * @param {{x:number,y:number}} a - Where the drag started.
 * @param {{x:number,y:number}} b - Where the pointer is now.
 * @returns {{ x: number, y: number, width: number, height: number }}
 */
export function boundsFromPoints(a, b) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  }
}

/**
 * Is a drawn shape too small to be intentional (an accidental click)?
 * Normalized sizes are converted to real pixels for the check, so the rule
 * "smaller than 4px" feels the same on every zoom level.
 *
 * @param {{width:number,height:number}} bounds - Normalized size.
 * @param {{width:number,height:number}} pagePixels - The page's size on screen, in pixels.
 * @param {number} [minPixels=4]
 */
export function isTooSmall(bounds, pagePixels, minPixels = 4) {
  return bounds.width * pagePixels.width < minPixels || bounds.height * pagePixels.height < minPixels
}

/**
 * Validate and tidy a bounding box that came from OUTSIDE (saved JSON, the
 * addAnnotation() API). Forces everything inside the page.
 *
 * @param {{x:unknown,y:unknown,width:unknown,height:unknown}} input
 * @returns {{x:number,y:number,width:number,height:number}|null} null if unusable.
 */
export function normalizeBounds(input) {
  const [x, y, width, height] = [input?.x, input?.y, input?.width, input?.height].map(Number)
  if (![x, y, width, height].every(Number.isFinite)) return null
  if (width <= 0 || height <= 0) return null

  const safeX = clamp01(x)
  const safeY = clamp01(y)
  const safeWidth = Math.min(width, 1 - safeX) // must not stick out of the page
  const safeHeight = Math.min(height, 1 - safeY)
  if (safeWidth <= 0 || safeHeight <= 0) return null

  return { x: round6(safeX), y: round6(safeY), width: round6(safeWidth), height: round6(safeHeight) }
}

/**
 * Move a box by (dx, dy), keeping it fully inside the page.
 *
 * @param {{x:number,y:number,width:number,height:number}} start - The box when the drag began.
 * @param {number} dx - Horizontal movement, as a fraction of the page width.
 * @param {number} dy - Vertical movement, as a fraction of the page height.
 */
export function moveBounds(start, dx, dy) {
  return {
    ...start,
    x: clamp(start.x + dx, 0, 1 - start.width),
    y: clamp(start.y + dy, 0, 1 - start.height),
  }
}

/**
 * Resize a box by dragging one of its 8 handles.
 *
 * A handle name says which SIDES it moves: 'n' (top), 's' (bottom), 'e' (right),
 * 'w' (left). Corners combine two ('nw', 'se'...). The opposite sides stay where
 * they are. A box can never become smaller than `min`, and never leaves the page.
 *
 *     nw ─── n ─── ne
 *     │             │
 *     w             e
 *     │             │
 *     sw ─── s ─── se
 *
 * @param {{x:number,y:number,width:number,height:number}} start - The box when the drag began.
 * @param {string} handle - One of 'n','s','e','w','nw','ne','sw','se'.
 * @param {{x:number,y:number}} pointer - Where the pointer is now (normalized, 0 to 1).
 * @param {{width:number,height:number}} [min] - Smallest allowed size (normalized).
 */
export function resizeBounds(start, handle, pointer, min = { width: 0.01, height: 0.01 }) {
  let left = start.x
  let right = start.x + start.width
  let top = start.y
  let bottom = start.y + start.height

  // Each moved side follows the pointer, but stops before it would crush the
  // box below `min` or leave the page. (Math.max/min guard tiny boxes at an edge.)
  if (handle.includes('w')) left = clamp(pointer.x, 0, Math.max(0, right - min.width))
  if (handle.includes('e')) right = clamp(pointer.x, Math.min(1, left + min.width), 1)
  if (handle.includes('n')) top = clamp(pointer.y, 0, Math.max(0, bottom - min.height))
  if (handle.includes('s')) bottom = clamp(pointer.y, Math.min(1, top + min.height), 1)

  // A dimension that no moved side touches keeps its exact original value
  // (recomputing it would add tiny floating-point errors, like 0.4000000000000001).
  const movesHorizontally = handle.includes('w') || handle.includes('e')
  const movesVertically = handle.includes('n') || handle.includes('s')
  return {
    x: left,
    y: top,
    width: movesHorizontally ? right - left : start.width,
    height: movesVertically ? bottom - top : start.height,
  }
}

/** Do two boxes have (practically) the same position and size? */
export function sameBounds(a, b) {
  return ['x', 'y', 'width', 'height'].every((key) => Math.abs(a[key] - b[key]) < 1e-9)
}

// ---------------------------------------------------------------------------
// POINTS and RECTS (arrow, freehand, highlight)
//
// These types store extra shapes inside `geometry`, always in the same
// normalized page coordinates:
//   arrow / freehand   geometry.points  [{ x, y }, ...]
//   highlight          geometry.rects   [{ x, y, width, height }, ...]   one per line of text
// Their x / y / width / height is the BOUNDING BOX of those points or rects,
// derived automatically, so selecting, moving and resizing still work on one
// box for every type.
// ---------------------------------------------------------------------------

/** One point, checked, kept on the page and rounded. null if unusable. */
function normalizePoint(point) {
  const x = Number(point?.x)
  const y = Number(point?.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x: round6(clamp01(x)), y: round6(clamp01(y)) }
}

/**
 * Validate a list of points coming from outside.
 * @param {unknown} input
 * @param {number} [minPoints=2]
 * @returns {{x:number,y:number}[]|null} null if not an array, too short, or any point is unusable.
 */
export function normalizePoints(input, minPoints = 2) {
  if (!Array.isArray(input) || input.length < minPoints) return null
  const points = input.map(normalizePoint)
  return points.every(Boolean) ? points : null
}

/** The smallest box around a list of points (width / height may be 0, e.g. a horizontal arrow). */
export function boundsOfPoints(points) {
  let minX = 1
  let minY = 1
  let maxX = 0
  let maxY = 0
  for (const { x, y } of points) {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  return { x: round6(minX), y: round6(minY), width: round6(maxX - minX), height: round6(maxY - minY) }
}

/** The smallest box around a list of boxes. */
export function unionBounds(rects) {
  const corners = rects.flatMap((r) => [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y + r.height },
  ])
  return boundsOfPoints(corners)
}

/** Only the box part of a geometry. */
export const boxOf = ({ x, y, width, height }) => ({ x, y, width, height })

/**
 * Move / resize a geometry to a NEW bounding box, carrying its points or rects
 * along (they keep their relative position inside the box).
 * A side of length 0 (a horizontal arrow has height 0) is only moved, never scaled.
 *
 * @param {object} geometry - { x, y, width, height, points?, rects? }
 * @param {{x:number,y:number,width:number,height:number}} bounds - The new box.
 */
export function fitGeometryToBounds(geometry, bounds) {
  const from = geometry
  const scaleX = from.width > 0 ? bounds.width / from.width : 1
  const scaleY = from.height > 0 ? bounds.height / from.height : 1
  const mapX = (x) => clamp01(bounds.x + (x - from.x) * scaleX)
  const mapY = (y) => clamp01(bounds.y + (y - from.y) * scaleY)

  const next = { ...geometry, ...bounds }
  if (Array.isArray(geometry.points)) {
    next.points = geometry.points.map((p) => ({ x: mapX(p.x), y: mapY(p.y) }))
  }
  if (Array.isArray(geometry.rects)) {
    next.rects = geometry.rects.map((r) => ({ x: mapX(r.x), y: mapY(r.y), width: r.width * scaleX, height: r.height * scaleY }))
  }
  return next
}

/** Same box AND same points / rects? */
export function sameGeometry(a, b) {
  if (!sameBounds(a, b)) return false
  const list = (g) => g.points ?? g.rects ?? []
  const listA = list(a)
  const listB = list(b)
  if (listA.length !== listB.length) return false
  return listA.every((item, i) => Object.keys(item).every((key) => Math.abs(item[key] - listB[i][key]) < 1e-9))
}

/**
 * Remove points that add no visible detail (Ramer-Douglas-Peucker), measured
 * in SCREEN PIXELS so "detail" means the same at every zoom. A freehand stroke
 * of 400 mouse points typically keeps 30-60, so the saved JSON stays small.
 *
 * @param {{x:number,y:number}[]} points - Normalized.
 * @param {{width:number,height:number}} pagePixels - Page size on screen.
 * @param {number} [tolerance=0.75] - Max deviation in pixels.
 */
export function simplifyPoints(points, pagePixels, tolerance = 0.75) {
  if (points.length <= 2) return points.slice()
  const px = points.map((p) => ({ x: p.x * pagePixels.width, y: p.y * pagePixels.height }))
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]

  while (stack.length) {
    const [first, last] = stack.pop()
    const a = px[first]
    const b = px[last]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    let maxDistance = 0
    let index = -1
    for (let i = first + 1; i < last; i++) {
      const p = px[i]
      // Distance from p to the line a-b (or to a, when a and b coincide).
      const distance = length === 0 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / length
      if (distance > maxDistance) {
        maxDistance = distance
        index = i
      }
    }
    if (maxDistance > tolerance && index > 0) {
      keep[index] = 1
      stack.push([first, index], [index, last])
    }
  }
  return points.filter((_, i) => keep[i])
}

/**
 * A smooth SVG path through the points: straight lines would look jagged, so
 * each corner is replaced by a quadratic curve through the midpoints.
 * @param {{x:number,y:number}[]} points
 * @returns {string} The `d` attribute.
 */
export function smoothPath(points) {
  if (!points.length) return ''
  if (points.length < 3) return `M${points.map((p) => `${p.x} ${p.y}`).join(' L')}`
  let d = `M${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    const next = points[i + 1]
    d += ` Q${p.x} ${p.y} ${(p.x + next.x) / 2} ${(p.y + next.y) / 2}`
  }
  const last = points[points.length - 1]
  return `${d} L${last.x} ${last.y}`
}