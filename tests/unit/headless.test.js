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

test('page comments: added from code, saved, with no place on screen', async (t) => {
  const p = make(t, { user: { id: '7', name: 'Ana' } })
  const made = await p.addAnnotation({ type: 'page-comment', pageNumber: 2, content: { text: 'Check the dates' } })
  assert.deepEqual([made.type, made.pageNumber, made.geometry, made.content.text], ['page-comment', 2, null, 'Check the dates'])
  assert.equal(p.exportAnnotations()[0].geometry, null)
  assert.equal(p.getAnnotationRect(made.id), null, 'nothing renders it')
  await p.addReply(made.id, 'Done')
  await p.resolve(made.id)
  assert.deepEqual([p.getAnnotation(made.id).replies.length, Boolean(p.getAnnotation(made.id).resolved)], [1, true])
  p.undo()
  p.undo()
  p.undo()
  assert.deepEqual(ids(p), [], 'every step can be undone')
})

test('page comments from the interface: the text is needed, read-only refuses, hooks apply', async (t) => {
  const { INTERNAL } = await import('../../src/core/createPdfAnnotator.js')
  const refused = []
  const p = make(t, { user: { id: '7', name: 'Ana' }, hooks: { beforeCreate: (a) => (a.content?.text === 'no' ? false : undefined) } })
  const internal = p[INTERNAL]
  assert.equal(internal.createPageComment(1, '   '), undefined, 'empty text')
  const made = await internal.createPageComment(1, '  Looks good  ')
  assert.deepEqual([made.content.text, made.author.name], ['Looks good', 'Ana'])
  assert.equal(await internal.createPageComment(1, 'no'), null, 'a hook refused it')
  p.setReadOnly(true)
  refused.push(internal.createPageComment(1, 'Later'))
  assert.deepEqual(refused, [undefined])
  p.setReadOnly(false)
  // Its author changes or deletes its text on the card.
  await internal.userUpdatePageComment(made.id, 'Looks great')
  assert.equal(p.getAnnotation(made.id).content.text, 'Looks great')
  await internal.userDeletePageComment(made.id)
  assert.equal(p.getAnnotation(made.id), null)
})

test('page comments: only their author may change or delete them in the interface', async (t) => {
  const { INTERNAL } = await import('../../src/core/createPdfAnnotator.js')
  const p = make(t, { user: { id: '8', name: 'Ben' } })
  await p.addAnnotation({ id: 'pc', type: 'page-comment', pageNumber: 1, content: { text: 'Mine' }, author: { id: '7', name: 'Ana' } })
  const internal = p[INTERNAL]
  assert.equal(internal.canEditPageComment(p.getAnnotation('pc')), false)
  assert.equal(internal.userUpdatePageComment('pc', 'Yours'), undefined)
  assert.equal(internal.userDeletePageComment('pc'), undefined)
  assert.equal(p.getAnnotation('pc').content.text, 'Mine')
})
