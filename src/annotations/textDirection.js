// src/annotations/textDirection.js
// ---------------------------------------------------------------------------
// Text that does not run left to right on the screen: pages stored rotated
// (scans, landscape drawings) and labels written sideways on a normal page.
//
// `rotation` is how far the text is turned CLOCKWISE: 0, 90, 180 or 270.
//   0    normal            90   runs down the page
//   180  upside down       270  runs up the page
//
// The code that groups words into lines thinks in "line boxes": the same boxes,
// turned back so the text runs left to right and the letters stand upright.
// ---------------------------------------------------------------------------

/** Any angle as 0, 90, 180 or 270 (the nearest; 0 when it is not a number). */
export function normalizeRotation(value) {
  const quarter = Math.round(Number(value) / 90)
  return Number.isFinite(quarter) ? (((quarter % 4) + 4) % 4) * 90 : 0
}

/** Screen box { left, top, right, bottom } -> line box. */
export function toLineBox({ left, top, right, bottom }, rotation) {
  switch (rotation) {
    case 90:
      return { left: top, right: bottom, top: -right, bottom: -left }
    case 180:
      return { left: -right, right: -left, top: -bottom, bottom: -top }
    case 270:
      return { left: -bottom, right: -top, top: left, bottom: right }
    default:
      return { left, top, right, bottom }
  }
}

/** Line box -> screen box (turning it the rest of the way round). */
export const fromLineBox = (box, rotation) => toLineBox(box, (360 - rotation) % 360)

/**
 * A strip of a text rect, along the text: for underlines and strikeouts.
 * @param {{x:number,y:number,width:number,height:number}} rect
 * @param {number} rotation
 * @param {number} from - Where it starts: 0 = top of the letters, 1 = their bottom.
 * @param {number} thickness - As a fraction of the line height.
 */
export function stripOf({ x, y, width, height }, rotation, from, thickness) {
  switch (rotation) {
    case 90:
      return { x: x + width * (1 - from - thickness), y, width: width * thickness, height }
    case 180:
      return { x, y: y + height * (1 - from - thickness), width, height: height * thickness }
    case 270:
      return { x: x + width * from, y, width: width * thickness, height }
    default:
      return { x, y: y + height * from, width, height: height * thickness }
  }
}

/** The corner of a text rect where its first letter starts, above the letter. */
export function startCorner({ x, y, width, height }, rotation) {
  switch (rotation) {
    case 90:
      return { x: x + width, y }
    case 180:
      return { x: x + width, y: y + height }
    case 270:
      return { x, y: y + height }
    default:
      return { x, y }
  }
}
