// find() and friends without a PDF (Node). Searching real pages is checked in the browser (suite find).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPdfAnnotator, EVENTS } from '../../src/core.js'

function make(t, options) {
  const annotator = createPdfAnnotator(options)
  t.after(() => annotator.destroy())
  return annotator
}

/** console.warn while fn runs (awaited): the messages. */
async function warnings(fn) {
  const said = []
  const original = console.warn
  console.warn = (...args) => said.push(args.join(' '))
  try {
    await fn()
  } finally {
    console.warn = original
  }
  return said
}

const EMPTY = { open: false, query: '', matchCase: false, wholeWords: false, total: 0, current: -1, searching: false, hasText: true }

test('state.find before any search', (t) => {
  const p = make(t)
  assert.deepEqual({ ...p.state.find }, EMPTY)
  assert.deepEqual(p.getState().find, EMPTY)
  assert.deepEqual(p.getFindResults(), [])
  assert.ok(EVENTS.includes('find-change'))
})

test('no PDF open: a search finds nothing, at once', async (t) => {
  const p = make(t)
  const results = await p.find('Chapter', { matchCase: true })
  assert.deepEqual(results, [])
  assert.equal(p.state.find.query, 'Chapter')
  assert.equal(p.state.find.matchCase, true)
  assert.equal(p.state.find.searching, false)
  assert.equal(p.state.find.total, 0)
})

test('the options stay for the next search, until changed', async (t) => {
  const p = make(t)
  await p.find('a', { matchCase: true, wholeWords: true })
  await p.find('b')
  assert.equal(p.state.find.matchCase, true)
  assert.equal(p.state.find.wholeWords, true)
  await p.find('c', { wholeWords: false })
  assert.deepEqual([p.state.find.matchCase, p.state.find.wholeWords], [true, false])
})

test('words that are not a string: one warning, nothing found', async (t) => {
  const p = make(t)
  let results
  const said = await warnings(async () => (results = await p.find(42)))
  assert.deepEqual(results, [])
  assert.equal(said.length, 1)
  assert.match(said[0], /\[vue-pdf-annotator\] find\(\): the words to find must be a string, but got 42\. Nothing is found\./)
  assert.equal(p.state.find.query, '')
})

test('going through matches when there are none: null, no warning', async (t) => {
  const p = make(t)
  const said = await warnings(async () => {
    assert.equal(await p.findNext(), null)
    assert.equal(await p.findPrevious(), null)
    assert.equal(await p.goToFindResult(0), null)
  })
  assert.deepEqual(said, [])
})

test('goToFindResult() with something that is not a match number: one warning, null', async (t) => {
  const p = make(t)
  for (const bad of ['1', -1, 1.5, null]) {
    let result
    const said = await warnings(async () => (result = await p.goToFindResult(bad)))
    assert.equal(result, null)
    assert.equal(said.length, 1, JSON.stringify(bad))
    assert.match(said[0], /goToFindResult\(\): the match number must be a whole number from 0/)
  }
})

test('openFind() and closeFind(): the built-in bar opens and closes; closing clears the search', async (t) => {
  const p = make(t)
  const heard = []
  p.on('find-change', (info) => heard.push(info))
  p.openFind()
  assert.equal(p.state.find.open, true)
  await p.find('word')
  p.closeFind()
  assert.equal(p.state.find.open, false)
  assert.equal(p.state.find.query, '')
  assert.deepEqual(heard.at(-1), { open: false, query: '', total: 0, current: -1, searching: false, result: null })
})

test('clearFind(): no search, the bar stays as it is, find-change tells', async (t) => {
  const p = make(t)
  p.openFind()
  await p.find('word')
  let told = null
  p.on('find-change', (info, meta) => (told = { info, meta }))
  p.clearFind()
  assert.equal(p.state.find.query, '')
  assert.equal(p.state.find.open, true)
  assert.equal(told.info.query, '')
  assert.equal(told.meta.source, 'api')
})

test('after destroy(): no results, and the methods are refused', async (t) => {
  const p = createPdfAnnotator()
  p.destroy()
  assert.deepEqual(p.getFindResults(), [])
  const said = await warnings(async () => assert.equal(p.find('x'), undefined))
  assert.match(said[0], /destroyed/)
})
