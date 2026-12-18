import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeRotation, toLineBox, fromLineBox, stripOf, startCorner } from '../../src/annotations/textDirection.js'

test('normalizeRotation: any angle becomes 0, 90, 180 or 270', () => {
  const cases = [
    [0, 0], [90, 90], [180, 180], [270, 270], [360, 0], [450, 90], [-90, 270], [-360, 0], [88, 90], [2, 0], ['90', 90],
    [undefined, 0], [null, 0], ['x', 0], [NaN, 0], [Infinity, 0],
  ]
  for (const [input, expected] of cases) assert.equal(normalizeRotation(input), expected, `input: ${input}`)
})

test('a box turned and turned back is the same box', () => {
  const box = { left: 10, top: 20, right: 110, bottom: 35 }
  for (const rotation of [0, 90, 180, 270]) assert.deepEqual(fromLineBox(toLineBox(box, rotation), rotation), box, `${rotation}`)
})

test('line boxes run along the text: width = reading length, height = the letters', () => {
  const sideways = { left: 10, top: 20, right: 25, bottom: 220 }
  for (const rotation of [90, 270]) {
    const line = toLineBox(sideways, rotation)
    assert.equal(line.right - line.left, 200)
    assert.equal(line.bottom - line.top, 15)
  }
})

test('an underline lies at the bottom of the letters, whichever way they are turned', () => {
  const underline = (rotation) => stripOf({ x: 0, y: 0, width: 1, height: 1 }, rotation, 0.75, 0.25)
  assert.deepEqual(underline(0), { x: 0, y: 0.75, width: 1, height: 0.25 })
  assert.deepEqual(underline(90), { x: 0, y: 0, width: 0.25, height: 1 })
  assert.deepEqual(underline(180), { x: 0, y: 0, width: 1, height: 0.25 })
  assert.deepEqual(underline(270), { x: 0.75, y: 0, width: 0.25, height: 1 })
})

test('startCorner: above the first letter', () => {
  const rect = { x: 1, y: 2, width: 10, height: 20 }
  assert.deepEqual(startCorner(rect, 0), { x: 1, y: 2 })
  assert.deepEqual(startCorner(rect, 90), { x: 11, y: 2 })
  assert.deepEqual(startCorner(rect, 180), { x: 11, y: 22 })
  assert.deepEqual(startCorner(rect, 270), { x: 1, y: 22 })
})
