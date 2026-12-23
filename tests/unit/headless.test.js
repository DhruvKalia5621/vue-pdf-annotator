// The real headless instance (vue-pdf-annotator/core), without a browser or a PDF.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPdfAnnotator } from '../../src/core.js'
import { sample } from './samples.js'

/** An instance that is destroyed after the test, even when it fails. */
function make(t, options) {
  const annotator = createPdfAnnotator(options)
  t.after(() => annotator.destroy())
  return annotator
}
const ids = (annotator) => annotator.exportAnnotations().map((a) => a.id)

test('undo and redo: create, change, delete', async (t) => {
  const p = make(t)
  await p.addAnnotation(sample('rectangle', { id: 'a' }))
  await p.updateAnnotation('a', { appearance: { strokeColor: 'blue' } })
  await p.deleteAnnotation('a')
  assert.deepEqual(ids(p), [])

  p.undo()
  assert.equal(p.getAnnotation('a').appearance.strokeColor, 'blue')
  p.undo()
  assert.notEqual(p.getAnnotation('a').appearance.strokeColor, 'blue')
  p.undo()
  assert.deepEqual(ids(p), [])
  assert.equal(p.undo(), false, 'nothing left to undo')

  p.redo()
  p.redo()
  assert.equal(p.getAnnotation('a').appearance.strokeColor, 'blue')
})

test('an undone delete comes back in the same place', async (t) => {
  const p = make(t, { annotations: ['a', 'b', 'c'].map((id) => sample('rectangle', { id })) })
  await p.deleteAnnotation('b')
  p.undo()
  assert.deepEqual(ids(p), ['a', 'b', 'c'])
})

test('clearing everything is one undo step', async (t) => {
  const p = make(t, { annotations: ['a', 'b', 'c'].map((id) => sample('rectangle', { id })) })
  await p.clearAnnotations()
  assert.deepEqual(ids(p), [])
  p.undo()
  assert.deepEqual(ids(p), ['a', 'b', 'c'])
})

test('events tell what happened and who did it', async (t) => {
  const p = make(t)
  const events = []
  p.on('annotation-created', (a, { source }) => events.push(['created', a.id, source]))
  p.on('annotation-deleted', (id, { source, cause }) => events.push(['deleted', id, source, cause]))
  await p.addAnnotation(sample('comment', { id: 'a' }))
  p.undo()
  assert.deepEqual(events, [['created', 'a', 'api'], ['deleted', 'a', 'api', 'undo']])
})

test('a before-create hook can change or cancel', async (t) => {
  const p = make(t, {
    hooks: {
      beforeCreate: async (a) => {
        if (a.type === 'text') return false
        a.custom.saved = true
      },
    },
  })
  await p.addAnnotation(sample('rectangle', { id: 'a' }))
  await p.addAnnotation(sample('text', { id: 'b' }))
  assert.deepEqual(ids(p), ['a'])
  assert.equal(p.getAnnotation('a').custom.saved, true)
})

test('exported annotations can be loaded into another instance', async (t) => {
  const first = make(t, { annotations: ['highlight', 'replace', 'insert', 'arrow'].map((type) => sample(type)) })
  const saved = JSON.parse(JSON.stringify(first.exportAnnotations()))
  assert.equal(saved.length, 4)
  assert.deepEqual(make(t, { annotations: saved }).exportAnnotations(), saved)
})

test('setTool(id, { keep: true }): the tool is kept until another tool', (t) => {
  const p = make(t)
  const events = []
  p.on('tool-change', (tool) => events.push(tool))
  assert.equal(p.state.toolKept, false)
  assert.equal(p.setTool('ellipse', { keep: true }), true)
  assert.deepEqual([p.state.toolKept, p.getState().toolKept], [true, true])
  p.setTool('rectangle')
  assert.equal(p.state.toolKept, false, 'a tool chosen without keep is not kept')
  p.setTool('arrow', { keep: true })
  p.setTool('select', { keep: true })
  assert.equal(p.state.toolKept, false, 'Select is never kept')
  assert.equal(p.setTool('laser', { keep: true }), false)
  assert.equal(p.state.toolKept, false)
  assert.deepEqual(events, ['ellipse', 'rectangle', 'arrow', 'select'])
})

test('taking a drawing back (required comment): gone, with nothing to redo', async (t) => {
  const { INTERNAL } = await import('../../src/core/createPdfAnnotator.js')
  const p = make(t)
  await p.addAnnotation(sample('ellipse', { id: 'before' }))
  await p[INTERNAL].act('user', () => p.addAnnotation(sample('rectangle', { id: 'drawn' })))
  p[INTERNAL].withdrawDrawing('drawn')
  assert.deepEqual(ids(p), ['before'])
  assert.deepEqual([p.state.canUndo, p.state.canRedo], [true, false])
  p.undo()
  assert.deepEqual(ids(p), [], 'the step before it is still there')
})
