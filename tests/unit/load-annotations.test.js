// load(src, { annotations }): what can be tested without a PDF: refusing, failing and closing.
// (Opening a PDF is tested in a browser: tests/browser/suites/loadlist.mjs.)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPdfAnnotator } from '../../src/core.js'
import { sample } from './samples.js'

const BAD_SRC = 42 // fails at once, without a browser
const box = (id, more) => sample('rectangle', { id, ...more })
const ids = (annotator) => annotator.exportAnnotations().map((a) => a.id)

/** An instance with one saved mark ('old'), and every event it fires. */
function make(t, options) {
  const annotator = createPdfAnnotator({ annotations: [box('old')], ...options })
  t.after(() => annotator.destroy())
  const events = []
  annotator.on('*', (name, payload, meta) => events.push({ name, payload, meta }))
  const named = (name) => events.filter((event) => event.name === name)
  return { annotator, events, named }
}
/** Refused lists are also logged: keep the test output clean, and count them. */
const muteErrors = (t) => t.mock.method(console, 'error', () => {}).mock

test('load(src) without annotations: the list stays, the undo history is cleared', async (t) => {
  const { annotator: p, named } = make(t)
  await p.addAnnotation(box('mine'))
  for (const src of ['', BAD_SRC]) {
    assert.equal(await p.load(src), false)
    assert.equal(await p.load(src, {}), false)
    assert.equal(await p.load(src, { password: 'x' }), false)
  }
  assert.deepEqual(ids(p), ['old', 'mine'])
  assert.equal(p.state.canUndo, false)
  assert.equal(named('annotations-change').length, 1, 'only for addAnnotation()')
})

const REFUSED = {
  undefined: undefined,
  null: null,
  'an error object': { error: 'not allowed' },
  text: '[]',
  'a list of which nothing can be read': [{ type: 'triangle' }, {}],
}
for (const [label, annotations] of Object.entries(REFUSED)) {
  test(`annotations: ${label} is refused, and nothing changes`, async (t) => {
    const errors = muteErrors(t)
    const { annotator: p, events } = make(t)
    await p.addAnnotation(box('mine'))
    p.selectAnnotation('mine')
    const before = p.getState()
    events.length = 0

    for (const src of ['/other.pdf', '', BAD_SRC]) {
      assert.equal(await p.load(src, { annotations }), false)
      assert.deepEqual(p.getState(), before, 'list, selection, undo, src and errorMessage are the same')
    }
    assert.deepEqual(events.map((e) => [e.name, e.payload.code, e.meta.source]), Array(3).fill(['error', 'invalid-options', 'api']))
    assert.match(events[0].payload.message, /nothing changed.*annotations/)
    assert.equal(events[0].payload.error.code, 'invalid-options')
    assert.equal(errors.callCount(), 3, 'also in the console')
    assert.equal(p.undo(), true, 'undo still works')
  })
}

test('a PDF that can not open: the old list stays', async (t) => {
  const { annotator: p, named } = make(t)
  await p.addAnnotation(box('unsaved'))
  p.selectAnnotation('unsaved')
  assert.equal(await p.load(BAD_SRC, { annotations: [box('new')] }), false)
  assert.notEqual(p.state.errorMessage, '')
  assert.deepEqual(ids(p), ['old', 'unsaved'])
  assert.equal(p.state.selectedId, 'unsaved')
  assert.equal(named('annotations-change').length, 1, 'only for addAnnotation()')
})

test("closing with load('', { annotations: [] }) empties the list, without annotations-change", async (t) => {
  const { annotator: p, named, events } = make(t)
  p.selectAnnotation('old')
  events.length = 0
  assert.equal(await p.load('', { annotations: [] }), false, 'false: no PDF is open')
  assert.deepEqual(ids(p), [])
  assert.equal(p.state.errorMessage, '')
  assert.deepEqual(events.map((e) => [e.name, e.payload, e.meta.source]), [['annotation-selected', null, 'api']])
  assert.equal(named('document-loaded').length, 0)
})

test('closing can also bring another list; unreadable items are skipped, and the list is a copy', async (t) => {
  const { annotator: p } = make(t)
  const list = [box('a'), { type: 'triangle' }, box('b')]
  const closing = p.load(null, { annotations: list })
  list.length = 0 // too late: it was copied
  await closing
  assert.deepEqual(ids(p), ['a', 'b'])
})

test('a mark that is in both lists stays selected', async (t) => {
  const { annotator: p, named } = make(t)
  p.selectAnnotation('old')
  await p.load('', { annotations: [box('old'), box('new')] })
  assert.equal(p.state.selectedId, 'old')
  assert.equal(named('annotation-selected').length, 1, 'only for selectAnnotation()')
})

test('undo never brings back marks from before the swap', async (t) => {
  const { annotator: p } = make(t)
  await p.deleteAnnotation('old')
  const closing = p.load('', { annotations: [box('new')] })
  await p.addAnnotation(box('late')) // before the swap: still the old list
  await closing
  assert.equal(p.state.canUndo, false)
  assert.equal(p.state.canRedo, false)
  assert.equal(p.undo(), false)
  assert.deepEqual(ids(p), ['new'])
})

test('changes waiting for a slow hook are dropped by the swap', async (t) => {
  const go = []
  const slow = () => new Promise((resolve) => go.push(resolve))
  const { annotator: p, named } = make(t, { hooks: { beforeCreate: slow, beforeUpdate: slow, beforeDelete: slow } })
  const waiting = [
    p.addAnnotation(box('late')),
    p.updateAnnotation('old', { geometry: { x: 0.5 } }),
    p.deleteAnnotation('old'),
    p.clearAnnotations(),
  ]
  await p.load('', { annotations: [box('old'), box('new')] }) // the same id is in the new list
  go.forEach((resolve) => resolve())
  assert.deepEqual(await Promise.all(waiting), [null, null, false, 0])
  assert.deepEqual(ids(p), ['old', 'new'])
  assert.equal(p.getAnnotation('old').geometry.x, 0.1)
  assert.equal(p.state.canUndo, false)
  assert.equal(named('annotations-change').length, 0)
})

test('without annotations, a change waiting for a slow hook still arrives (as before)', async (t) => {
  let go
  const { annotator: p } = make(t, { hooks: { beforeCreate: () => new Promise((resolve) => (go = resolve)) } })
  const adding = p.addAnnotation(box('late'))
  await p.load('')
  go()
  await adding
  assert.deepEqual(ids(p), ['old', 'late'])
})

test('a newer load() wins: the list of the older one is never used', async (t) => {
  const { annotator: p } = make(t)
  const first = p.load('', { annotations: [box('first')] })
  await Promise.all([first, p.load('', { annotations: [box('second')] })])
  assert.deepEqual(ids(p), ['second'])
  await Promise.all([p.load('', { annotations: [] }), p.load('')])
  assert.deepEqual(ids(p), ['second'], 'the last load() had no list: nothing is replaced')
})

test('a refused load() does not stop the one before it', async (t) => {
  muteErrors(t)
  const { annotator: p } = make(t)
  await Promise.all([p.load('', { annotations: [box('new')] }), p.load('', { annotations: null })])
  assert.deepEqual(ids(p), ['new'])
})

test('destroy() while closing is safe', async (t) => {
  const { annotator: p, events } = make(t)
  const closing = p.load('', { annotations: [] })
  p.destroy()
  await closing
  assert.deepEqual(events, [])
})
