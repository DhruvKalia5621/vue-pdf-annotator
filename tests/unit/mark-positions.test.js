// getMarkPositions(): where each mark is in the whole PDF, for a strip next to a scrollbar.
// Here without a PDF (Node); the places themselves are checked in the browser (suite scrollmarks).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPdfAnnotator } from '../../src/core.js'
import { sample } from './samples.js'

function make(t, options) {
  const annotator = createPdfAnnotator(options)
  t.after(() => annotator.destroy())
  return annotator
}

/** console.warn while fn runs: the messages. */
function warnings(fn) {
  const said = []
  const original = console.warn
  console.warn = (...args) => said.push(args.join(' '))
  try {
    fn()
  } finally {
    console.warn = original
  }
  return said
}

test('no PDF open yet: no places (the pages are not known)', (t) => {
  const p = make(t, { annotations: [sample('rectangle', { id: 'a' }), sample('comment', { id: 'b', content: { text: 'Hi' } })] })
  assert.deepEqual(p.getMarkPositions(), [])
  assert.deepEqual(p.getMarkPositions({ only: 'comments' }), [])
})

test("a wrong `only` warns once and counts every mark", (t) => {
  const p = make(t)
  const said = warnings(() => assert.deepEqual(p.getMarkPositions({ only: 'comment' }), []))
  assert.equal(said.length, 1)
  assert.match(said[0], /getMarkPositions\(\)/)
  assert.match(said[0], /'all' or 'comments'/)
  assert.deepEqual(warnings(() => p.getMarkPositions()), [], 'no options: no warning')
  assert.deepEqual(warnings(() => p.getMarkPositions({ only: 'all' })), [])
})

test('after destroy(): no places, no error', () => {
  const p = createPdfAnnotator({ annotations: [sample('rectangle', { id: 'a' })] })
  p.destroy()
  assert.deepEqual(p.getMarkPositions(), [])
})
