// Comments with replies: the saved format (replies, resolved) and the instance methods.
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import * as model from '../../src/annotations/annotationModel.js'
import { createPdfAnnotator } from '../../src/core.js'
import { INTERNAL } from '../../src/core/createPdfAnnotator.js'
import { sample } from './samples.js'

const { createAnnotation, patchAnnotation, SCHEMA_VERSION } = model

const ANA = { id: '7', name: 'Ana' }
const BEN = { id: '8', name: 'Ben' }
const reply = (more = {}) => ({ id: 'r1', author: ANA, text: 'Looks good', createdAt: '2026-12-01T10:00:00.000Z', ...more })

/** An instance that is destroyed after the test, even when it fails. */
function make(t, options) {
  const annotator = createPdfAnnotator(options)
  t.after(() => annotator.destroy())
  return annotator
}

describe('the saved format', () => {
  test('every annotation has replies and resolved, empty by default', () => {
    for (const type of model.ANNOTATION_TYPES) {
      const a = createAnnotation(sample(type))
      assert.deepEqual([a.replies, a.resolved], [[], null], type)
    }
    assert.equal(SCHEMA_VERSION, 2)
  })

  test('version 1 data is upgraded: no replies, not resolved', () => {
    const a = createAnnotation(sample('comment', { schemaVersion: 1, content: { text: 'Hi' } }))
    assert.deepEqual([a.schemaVersion, a.replies, a.resolved, a.content.text], [2, [], null, 'Hi'])
    const flat = createAnnotation({ type: 'rectangle', pageNumber: 1, x: 0.1, y: 0.1, width: 0.2, height: 0.2 })
    assert.deepEqual([flat.schemaVersion, flat.replies, flat.resolved], [2, [], null])
  })

  test('data written without a version keeps its replies', () => {
    const { schemaVersion, ...input } = sample('rectangle', { replies: [reply()] })
    assert.equal(schemaVersion, 2)
    assert.deepEqual(createAnnotation(input).replies.map((r) => r.text), ['Looks good'])
  })

  test('replies are kept, and survive a save and load', () => {
    const a = createAnnotation(sample('comment', { schemaVersion: 2, replies: [reply()], resolved: { by: BEN, at: '2026-12-02T10:00:00.000Z' } }))
    assert.deepEqual(a.replies, [{ ...reply(), updatedAt: reply().createdAt }])
    assert.deepEqual(a.resolved, { by: BEN, at: '2026-12-02T10:00:00.000Z' })
    assert.deepEqual(createAnnotation(JSON.parse(JSON.stringify(a))), a)
  })

  test('broken replies are dropped; missing ids and dates are filled in', () => {
    const a = createAnnotation(sample('comment', {
      schemaVersion: 2,
      replies: [null, 'x', { text: 5 }, { text: '   ' }, reply(), reply({ text: 'same id' }), { text: 'No id', author: { id: 3 } }],
    }))
    assert.deepEqual(a.replies.map((r) => r.text), ['Looks good', 'No id'])
    const [, second] = a.replies
    assert.ok(second.id && second.id !== 'r1')
    assert.deepEqual(second.author, { id: '3', name: '' })
    assert.ok(!Number.isNaN(Date.parse(second.createdAt)))
    assert.equal(second.updatedAt, second.createdAt)
    for (const replies of [undefined, null, 'x', {}]) assert.deepEqual(createAnnotation(sample('comment', { replies })).replies, [])
  })

  test('resolved is { by, at } or null', () => {
    const resolvedOf = (resolved) => createAnnotation(sample('comment', { resolved })).resolved
    assert.equal(resolvedOf(undefined), null)
    assert.equal(resolvedOf(false), null)
    assert.deepEqual(resolvedOf({ by: null, at: '2026-12-02T10:00:00.000Z' }), { by: null, at: '2026-12-02T10:00:00.000Z' })
    const filled = resolvedOf(true)
    assert.equal(filled.by, null)
    assert.ok(!Number.isNaN(Date.parse(filled.at)))
  })

  test('a patch replaces replies and resolved, like custom', () => {
    const a = createAnnotation(sample('comment', { replies: [reply()] }))
    assert.deepEqual(patchAnnotation(a, { geometry: { x: 0.2 } }).replies, a.replies)
    assert.deepEqual(patchAnnotation(a, { replies: [] }).replies, [])
    assert.ok(patchAnnotation(a, { resolved: { by: ANA } }).resolved)
  })

  test('countReplies and isConversation', () => {
    const plain = createAnnotation(sample('rectangle'))
    const answered = createAnnotation(sample('rectangle', { replies: [reply()] }))
    assert.deepEqual([model.isConversation(plain), model.isConversation(answered)], [false, true])
    assert.equal(model.isConversation(createAnnotation(sample('comment'))), true, 'a pin always is one')
  })
})

describe('the methods', () => {
  test('addReply, updateReply, deleteReply: the current user is the author', async (t) => {
    const p = make(t, { user: ANA, annotations: [sample('rectangle', { id: 'a' })] })
    const added = await p.addReply('a', '  First!  ')
    assert.deepEqual([added.text, added.author, typeof added.id], ['First!', ANA, 'string'])
    assert.deepEqual(p.getAnnotation('a').replies, [added])

    const changed = await p.updateReply('a', added.id, 'First, edited')
    assert.equal(changed.text, 'First, edited')
    assert.equal(changed.createdAt, added.createdAt)
    assert.ok(changed.updatedAt >= added.updatedAt)

    assert.equal(await p.deleteReply('a', added.id), true)
    assert.deepEqual(p.getAnnotation('a').replies, [])
  })

  test('refused: unknown ids and empty text', async (t) => {
    const p = make(t, { annotations: [sample('rectangle', { id: 'a', replies: [reply()] })] })
    assert.equal(await p.addReply('nope', 'Hi'), null)
    assert.equal(await p.addReply('a', '   '), null)
    assert.equal(await p.addReply('a', 5), null)
    assert.equal(await p.updateReply('a', 'nope', 'Hi'), null)
    assert.equal(await p.updateReply('a', 'r1', ''), null)
    assert.equal(await p.deleteReply('a', 'nope'), false)
    assert.equal(p.getAnnotation('a').replies.length, 1)
  })

  test('resolve and reopen', async (t) => {
    const p = make(t, { user: BEN, annotations: [sample('comment', { id: 'a' })] })
    const resolved = await p.resolve('a')
    assert.deepEqual(resolved.resolved.by, BEN)
    assert.ok(resolved.resolved.at)
    assert.equal(await p.resolve('a'), null, 'already resolved')
    assert.equal((await p.reopen('a')).resolved, null)
    assert.equal(await p.reopen('a'), null, 'already open')
  })

  test('events: the reply event and annotation-updated, with the source', async (t) => {
    const p = make(t, { annotations: [sample('comment', { id: 'a' })] })
    const events = []
    for (const name of ['reply-added', 'reply-updated', 'reply-deleted', 'annotation-resolved', 'annotation-reopened', 'annotation-updated']) {
      p.on(name, (payload, { source }) => events.push([name, payload.annotation?.id ?? payload.id, source]))
    }
    const r = await p.addReply('a', 'Hi')
    await p.updateReply('a', r.id, 'Hello')
    await p.resolve('a')
    await p.reopen('a')
    await p.deleteReply('a', r.id)
    assert.deepEqual(events.map(([name]) => name), [
      'annotation-updated', 'reply-added',
      'annotation-updated', 'reply-updated',
      'annotation-updated', 'annotation-resolved',
      'annotation-updated', 'annotation-reopened',
      'annotation-updated', 'reply-deleted',
    ])
    assert.ok(events.every(([, id, source]) => id === 'a' && source === 'api'))
  })

  test('reply events carry the reply (or its id)', async (t) => {
    const p = make(t, { annotations: [sample('comment', { id: 'a' })] })
    const seen = {}
    p.on('reply-added', (payload) => (seen.added = payload))
    p.on('reply-deleted', (payload) => (seen.deleted = payload))
    const r = await p.addReply('a', 'Hi')
    await p.deleteReply('a', r.id)
    assert.deepEqual(seen.added.reply, r)
    assert.equal(seen.deleted.replyId, r.id)
    assert.deepEqual(seen.deleted.annotation.replies, [])
  })

  test('each change is one undo step', async (t) => {
    const p = make(t, { annotations: [sample('comment', { id: 'a' })] })
    const r = await p.addReply('a', 'Hi')
    await p.resolve('a')
    p.undo()
    assert.equal(p.getAnnotation('a').resolved, null)
    p.undo()
    assert.deepEqual(p.getAnnotation('a').replies, [])
    p.redo()
    assert.deepEqual(p.getAnnotation('a').replies.map((x) => x.id), [r.id])
  })

  test('before-update hooks see the reply change, and can cancel it', async (t) => {
    const contexts = []
    const p = make(t, {
      annotations: [sample('comment', { id: 'a' })],
      hooks: {
        beforeUpdate: (annotation, context) => {
          contexts.push(context.reply)
          if (annotation.replies.some((r) => r.text.includes('spam'))) return false
        },
      },
    })
    assert.equal(await p.addReply('a', 'buy spam'), null)
    const r = await p.addReply('a', 'Fine')
    await p.resolve('a')
    assert.deepEqual(contexts.map((c) => c.action), ['add', 'add', 'resolve'])
    assert.equal(contexts[1].replyId, r.id)
    assert.deepEqual(p.getAnnotation('a').replies.map((x) => x.text), ['Fine'])
  })

  test('a hook can change the reply text', async (t) => {
    const p = make(t, {
      annotations: [sample('comment', { id: 'a' })],
      hooks: {
        beforeUpdate: (annotation, { reply }) => {
          if (reply?.action === 'add') annotation.replies.at(-1).text = 'Cleaned'
        },
      },
    })
    assert.equal((await p.addReply('a', 'Raw')).text, 'Cleaned')
  })
})

describe('what the user may do in the interface', () => {
  const userApi = (p) => p[INTERNAL]

  test('replies by the user; only the author may edit or delete; anyone may resolve', async (t) => {
    const p = make(t, { user: BEN, annotations: [sample('comment', { id: 'a', replies: [reply()] })] })
    const u = userApi(p)
    const mine = await u.userAddReply('a', 'Mine')
    assert.deepEqual(mine.author, BEN)
    assert.equal(u.canEditReply(p.getAnnotation('a').replies[0]), false)
    assert.equal(u.userUpdateReply('a', 'r1', 'Changed'), undefined, "not Ben's reply")
    assert.equal(u.userDeleteReply('a', 'r1'), undefined)
    assert.equal((await u.userUpdateReply('a', mine.id, 'Mine, edited')).text, 'Mine, edited')
    assert.ok((await u.userResolve('a')).resolved)
    assert.equal((await u.userReopen('a')).resolved, null)
    assert.equal(await u.userDeleteReply('a', mine.id), true)
  })

  test('events from the interface have the source "user"', async (t) => {
    const p = make(t, { annotations: [sample('comment', { id: 'a' })] })
    let source
    p.on('reply-added', (_, meta) => (source = meta.source))
    await userApi(p).userAddReply('a', 'Hi')
    assert.equal(source, 'user')
  })

  test('without a user, replies without an author can be edited by anyone', async (t) => {
    const p = make(t, { annotations: [sample('comment', { id: 'a', replies: [reply({ author: null })] })] })
    assert.equal(userApi(p).canEditReply(p.getAnnotation('a').replies[0]), true)
  })

  test('read-only viewer or locked annotation: no replies, no resolving', async (t) => {
    const p = make(t, { readOnly: true, annotations: [sample('comment', { id: 'a' })] })
    const u = userApi(p)
    assert.equal(u.userAddReply('a', 'Hi'), undefined)
    assert.equal(u.userResolve('a'), undefined)
    const q = make(t, { annotations: [sample('comment', { id: 'a', readOnly: true })] })
    assert.equal(userApi(q).userAddReply('a', 'Hi'), undefined)
    assert.ok(await q.addReply('a', 'Code can'), 'code is not stopped by locks')
  })
})
