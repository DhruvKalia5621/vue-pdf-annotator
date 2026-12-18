// One valid input per annotation type, for the tests in this folder.

export const BOX = { x: 0.1, y: 0.2, width: 0.3, height: 0.1 }

const RECTS = [
  { x: 0.1, y: 0.1, width: 0.4, height: 0.02 },
  { x: 0.1, y: 0.13, width: 0.2, height: 0.02 },
]
const GEOMETRY = {
  rectangle: BOX,
  ellipse: BOX,
  text: BOX,
  arrow: { points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.3 }] },
  freehand: { points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.3 }, { x: 0.4, y: 0.2 }] },
  highlight: { rects: RECTS },
  underline: { rects: RECTS },
  strikeout: { rects: RECTS },
  replace: { rects: RECTS },
  insert: { x: 0.3, y: 0.4, width: 0, height: 0.02 },
  comment: { x: 0.5, y: 0.5 },
}

/** A fresh input: sample('arrow', { readOnly: true }). */
export const sample = (type = 'rectangle', more = {}) =>
  structuredClone({ schemaVersion: 1, type, pageNumber: 1, geometry: GEOMETRY[type], ...more })
