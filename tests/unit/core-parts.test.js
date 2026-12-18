import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { ref, nextTick } from 'vue'
import { createHistory } from '../../src/core/history.js'
import { createHookRegistry, runHooks, CANCEL } from '../../src/core/hooks.js'
import { createEmitter } from '../../src/core/emitter.js'
import { usePagination } from '../../src/composables/usePagination.js'
import { useAnnotationStore } from '../../src/annotations/annotationStore.js'
import { sample } from './samples.js'

describe('history (the undo and redo stacks)', () => {
  test('undo, redo, and a new step forgets the redo steps', () => {
    const h = createHistory()
    h.push('a')
    h.push('b')
    assert.equal(h.peek('undo'), 'b')
    h.move('undo')
    assert.deepEqual([h.peek('undo'), h.peek('redo'), h.canUndo.value, h.canRedo.value], ['a', 'b', true, true])
    h.push('c')
    assert.deepEqual(h.info(), { canUndo: true, canRedo: false, undoCount: 2, redoCount: 0 })
  })

  test('over the limit, the oldest step is forgotten', () => {
    const h = createHistory({ limit: 2 })
    for (const step of ['a', 'b', 'c']) h.push(step)
    h.discard('undo')
    assert.equal(h.peek('undo'), 'b')
    h.discard('undo')
    assert.equal(h.peek('undo'), null)
  })

  test('empty stacks are harmless; clear() says whether there was anything', () => {
    const h = createHistory()
    h.move('undo')
    h.discard('redo')
    assert.equal(h.clear(), false)
    h.push('a')
    assert.equal(h.clear(), true)
  })
})

describe('hooks', () => {
  test('a hook can change, replace or cancel', () => {
    assert.deepEqual(runHooks([(v) => void (v.a = 2)], { a: 1 }), { a: 2 })
    assert.deepEqual(runHooks([() => ({ b: 1 }), (v) => ({ ...v, c: 1 })], { a: 1 }), { b: 1, c: 1 })
    let reached = false
    assert.equal(runHooks([() => false, () => void (reached = true)], {}), CANCEL)
    assert.equal(reached, false, 'hooks after a cancel do not run')
  })

  test('async hooks wait for each other', async () => {
    const result = runHooks([async (v) => ({ n: v.n + 1 }), (v) => ({ n: v.n * 10 })], { n: 1 })
    assert.ok(result instanceof Promise)
    assert.deepEqual(await result, { n: 20 })
    assert.equal(await runHooks([async () => false], {}), CANCEL)
  })

  test('removing one of two equal hooks keeps the other; unknown names are refused', () => {
    const registry = createHookRegistry()
    const fn = () => {}
    const remove = registry.add('before-create', fn)
    registry.add('before-create', fn)
    remove()
    remove()
    assert.equal(registry.list('before-create').length, 1)
    assert.throws(() => registry.add('after-create', fn), TypeError)
    assert.throws(() => registry.add('before-create', 'x'), TypeError)
  })
})

describe('events', () => {
  test('on, once, stopping, and *', () => {
    const emitter = createEmitter(['x'])
    const calls = []
    const stop = emitter.on('x', (v) => calls.push(['on', v]))
    emitter.once('x', (v) => calls.push(['once', v]))
    emitter.on('*', (name, v) => calls.push([name, v]))
    emitter.emit('x', 1)
    stop()
    emitter.emit('x', 2)
    assert.deepEqual(calls, [['on', 1], ['once', 1], ['x', 1], ['x', 2]])
  })

  test('a listener that throws does not stop the others', (t) => {
    const log = t.mock.method(console, 'error', () => {})
    const emitter = createEmitter(['x'])
    let reached = false
    emitter.on('x', () => {
      throw new Error('boom')
    })
    emitter.on('x', () => void (reached = true))
    emitter.emit('x')
    assert.equal(reached, true)
    assert.equal(log.mock.callCount(), 1)
  })

  test('a misspelled event name logs a warning', (t) => {
    const warn = t.mock.method(console, 'warn', () => {})
    createEmitter(['x']).on('y', () => {})
    assert.equal(warn.mock.callCount(), 1)
  })
})

describe('page numbers', () => {
  test('one page per row: never below 1 or above the last', () => {
    const p = usePagination(ref(3))
    p.prevPage()
    assert.deepEqual([p.currentPage.value, p.canGoPrev.value, p.canGoNext.value], [1, false, true])
    p.goToPage(99)
    assert.deepEqual([p.currentPage.value, p.canGoNext.value], [3, false])
  })

  test('two pages per row: next and previous move a whole row', () => {
    const p = usePagination(ref(5), 1, ref(2))
    p.goToPage(2)
    p.nextPage()
    assert.equal(p.currentPage.value, 3)
    p.goToPage(4)
    p.prevPage()
    assert.equal(p.currentPage.value, 1)
  })

  test('a new document opens at the page asked for, or its last page', async () => {
    const total = ref(0)
    const p = usePagination(total, 7)
    total.value = 10
    await nextTick()
    assert.equal(p.currentPage.value, 7)
    total.value = 4
    await nextTick()
    assert.equal(p.currentPage.value, 4)
  })
})

describe('annotation store', () => {
  const make = () =>
    useAnnotationStore([
      sample('rectangle', { id: 'a' }),
      sample('rectangle', { id: 'b' }),
      sample('rectangle', { id: 'c', pageNumber: 2 }),
    ])
  const ids = (store) => store.annotations.value.map((a) => a.id)

  test('a change makes a new list and leaves the old one alone', () => {
    const store = make()
    const before = store.annotations.value
    store.deleteAnnotation('b')
    assert.equal(before.length, 3)
    assert.deepEqual(ids(store), ['a', 'c'])
  })

  test('add refuses an id that exists; insert puts one back in its place', () => {
    const store = make()
    assert.equal(store.addAnnotation(sample('text', { id: 'a' })), null)
    store.deleteAnnotation('b')
    store.insertAnnotation(sample('rectangle', { id: 'b' }), 1)
    assert.deepEqual(ids(store), ['a', 'b', 'c'])
    store.insertAnnotation(sample('rectangle', { id: 'd' }), 99)
    assert.deepEqual(ids(store), ['a', 'b', 'c', 'd'])
  })

  test('annotations are grouped by page', () => {
    const map = make().annotationsByPage.value
    assert.deepEqual([map.get(1).length, map.get(2).length, map.get(3)], [2, 1, undefined])
  })

  test('exported data is a copy', () => {
    const store = make()
    store.exportAnnotations()[0].geometry.x = 0.9
    assert.equal(store.annotations.value[0].geometry.x, 0.1)
  })

  test('unknown ids and tools are refused', () => {
    const store = make()
    assert.equal(store.selectAnnotation('zz'), false)
    assert.equal(store.updateAnnotation('zz', {}), null)
    assert.equal(store.deleteAnnotation('zz'), false)
    assert.equal(store.setTool('stamp'), false)
    assert.equal(store.activeTool.value, 'select')
  })

  test('a drawing tool clears the selection', () => {
    const store = make()
    store.selectAnnotation('a')
    store.setTool('rectangle')
    assert.equal(store.selectedId.value, null)
  })
})
