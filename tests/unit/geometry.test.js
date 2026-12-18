import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as g from '../../src/annotations/geometry.js'

const BOX = { x: 0.2, y: 0.2, width: 0.4, height: 0.2 }

/** Equal, apart from tiny floating-point differences. */
function near(actual, expected) {
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(Math.abs(actual[key] - value) < 1e-9, `${key}: ${actual[key]}, expected ${value}`)
  }
}

test('pointer position: a fraction of the page, kept on the page', () => {
  const pageAt = (left, top, width, height) => ({ getBoundingClientRect: () => ({ left, top, width, height }) })
  const page = pageAt(100, 50, 200, 400)
  assert.deepEqual(g.pointerToNormalized({ clientX: 150, clientY: 250 }, page), { x: 0.25, y: 0.5 })
  assert.deepEqual(g.pointerToNormalized({ clientX: 0, clientY: 9999 }, page), { x: 0, y: 1 })
  assert.deepEqual(g.pointerToNormalized({ clientX: 5, clientY: 5 }, pageAt(0, 0, 0, 0)), { x: 0, y: 0 })
})

test('a box drawn in either direction is the same box', () => {
  const [a, b] = [{ x: 0.25, y: 0.5 }, { x: 0.75, y: 0.625 }]
  assert.deepEqual(g.boundsFromPoints(a, b), { x: 0.25, y: 0.5, width: 0.5, height: 0.125 })
  assert.deepEqual(g.boundsFromPoints(b, a), g.boundsFromPoints(a, b))
})

test('isTooSmall measures in pixels', () => {
  const bounds = { width: 0.01, height: 0.5 }
  assert.equal(g.isTooSmall(bounds, { width: 300, height: 300 }), true)
  assert.equal(g.isTooSmall(bounds, { width: 600, height: 300 }), false)
})

test('moving stops at the page edges and keeps the size', () => {
  near(g.moveBounds(BOX, 0.1, 0.1), { x: 0.3, y: 0.3, width: 0.4, height: 0.2 })
  near(g.moveBounds(BOX, 9, 9), { x: 0.6, y: 0.8, width: 0.4, height: 0.2 })
  near(g.moveBounds(BOX, -9, -9), { x: 0, y: 0, width: 0.4, height: 0.2 })
})

test('resizing moves only the sides of the handle', () => {
  near(g.resizeBounds(BOX, 'se', { x: 0.9, y: 0.9 }), { x: 0.2, y: 0.2, width: 0.7, height: 0.7 })
  near(g.resizeBounds(BOX, 'nw', { x: 0.1, y: 0.1 }), { x: 0.1, y: 0.1, width: 0.5, height: 0.3 })
  near(g.resizeBounds(BOX, 'e', { x: 0.5, y: 0.9 }), { x: 0.2, y: 0.2, width: 0.3, height: 0.2 })
})

test('resizing never turns the box inside out or leaves the page', () => {
  for (const handle of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
    for (const pointer of [{ x: -5, y: -5 }, { x: 5, y: 5 }, { x: 0.4, y: 0.3 }]) {
      const box = g.resizeBounds(BOX, handle, pointer)
      const where = `${handle}: ${JSON.stringify(box)}`
      assert.ok(box.width >= 0.01 - 1e-9 && box.height >= 0.01 - 1e-9, where)
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1 + 1e-9 && box.y + box.height <= 1 + 1e-9, where)
    }
  }
})

test('fitGeometryToBounds scales the points; a flat arrow does not divide by zero', () => {
  const arrow = { x: 0, y: 0.5, width: 0.5, height: 0, points: [{ x: 0, y: 0.5 }, { x: 0.5, y: 0.5 }] }
  const next = g.fitGeometryToBounds(arrow, { x: 0.5, y: 0.25, width: 0.25, height: 0 })
  assert.deepEqual(next.points, [{ x: 0.5, y: 0.25 }, { x: 0.75, y: 0.25 }])
})

test('sameGeometry also compares the points', () => {
  const a = { ...BOX, points: [{ x: 0.2, y: 0.2 }, { x: 0.6, y: 0.4 }] }
  assert.equal(g.sameGeometry(a, structuredClone(a)), true)
  assert.equal(g.sameGeometry(a, { ...a, points: [...a.points].reverse() }), false)
  assert.equal(g.sameGeometry(a, { ...a, x: 0.21 }), false)
})

test('simplifyPoints drops points on a straight line and keeps corners', () => {
  const page = { width: 1000, height: 1000 }
  const line = Array.from({ length: 50 }, (_, i) => ({ x: i / 50, y: i / 50 }))
  assert.deepEqual(g.simplifyPoints(line, page), [line[0], line[49]])
  const corner = [{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 0.5, y: 0.5 }]
  assert.deepEqual(g.simplifyPoints(corner, page), corner)
})

test('smoothPath: nothing, a line, a curve', () => {
  assert.equal(g.smoothPath([]), '')
  assert.equal(g.smoothPath([{ x: 0, y: 0 }, { x: 1, y: 1 }]), 'M0 0 L1 1')
  assert.equal(g.smoothPath([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }]), 'M0 0 Q2 0 2 1 L2 2')
})
