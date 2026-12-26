// Replay a review: the annotations as they were after each step (a copy: the data never changes),
// and the instance's replay: start, step, play, pause, speed, stop, view only while it is on
// (no PDF: Node, with fake timers). The button, the bar, the panel and the pages are checked in
// the browser (suite replay).
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createAnnotation } from '../../src/annotations/annotationModel.js'
import { activitySteps, listAt } from '../../src/core/activity.js'
import { createPdfAnnotator, INTERNAL } from '../../src/core/createPdfAnnotator.js'

const ANA = { id: '7', name: 'Ana' }
const BEN = { id: '8', name: 'Ben' }
const SAM = { id: '9', name: 'Sam' }
const at = (day, hour = 9, minute = 15) => `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`
const reply = (id, author, text, when) => ({ id, author, text, createdAt: when, updatedAt: when })
const rects = (x, y) => [{ x, y, width: 0.1, height: 0.02 }]

/**
 * The review of the Activity tests: 8 marks, 15 steps over three days.
 *   1 made c-title       5 made b-box          9 made e-ways (+ r5)  13 reply c-vue r6
 *   2 made h-time (+ r2) 6 reply b-box r4     10 resolve h-time      14 reply c-json r7
 *   3 made r-recieve     7 reply h-time r3    11 made c-vue          15 resolve c-json
 *   4 reply c-title r1   8 made p-ana         12 made c-json
 */
function review() {
  return [
    { id: 'c-title', type: 'comment', pageNumber: 1, geometry: { x: 0.6, y: 0.1 }, content: { text: 'Can the title say what a mark is?' }, author: BEN, createdAt: at(21), replies: [reply('r1', ANA, "Good idea. I'll add a line under it.", at(21, 11))] },
    { id: 'h-time', type: 'highlight', pageNumber: 2, geometry: { rects: rects(0.2, 0.2) }, content: { quote: 'Thursday at 10:30' }, author: BEN, createdAt: at(21, 10), replies: [reply('r2', BEN, 'Is the time still right?', at(21, 10)), reply('r3', ANA, 'Yes, I checked it.', at(22, 8))], resolved: { by: ANA, at: at(22, 16) } },
    { id: 'r-recieve', type: 'replace', pageNumber: 2, geometry: { rects: rects(0.3, 0.4) }, content: { quote: 'recieve', text: 'receive' }, author: SAM, createdAt: at(21, 10) },
    { id: 'p-ana', type: 'page-comment', pageNumber: 3, content: { text: 'The pictures on this page are too small.' }, author: ANA, createdAt: at(22) },
    { id: 'b-box', type: 'rectangle', pageNumber: 3, geometry: { x: 0.1, y: 0.3, width: 0.3, height: 0.1 }, author: SAM, createdAt: at(21, 12), replies: [reply('r4', BEN, 'This box is too small to draw in.', at(21, 12))] },
    { id: 'e-ways', type: 'ellipse', pageNumber: 4, geometry: { x: 0.1, y: 0.1, width: 0.5, height: 0.1 }, author: SAM, createdAt: at(22, 15), replies: [reply('r5', SAM, 'Could the four ways be a picture?', at(22, 15, 20))] },
    { id: 'c-vue', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.2 }, content: { text: 'Show the npm install line first.' }, author: BEN, createdAt: at(23), replies: [reply('r6', SAM, 'Yes, people copy this part.', at(23, 13))] },
    { id: 'c-json', type: 'comment', pageNumber: 6, geometry: { x: 0.7, y: 0.3 }, content: { text: 'Show the whole JSON?' }, author: SAM, createdAt: at(23, 10), replies: [reply('r7', ANA, "No, it's too long.", at(23, 15))], resolved: { by: SAM, at: at(23, 16) } },
  ].map((input) => createAnnotation(input))
}
/** What each annotation of a list has: 'h-time r2 r3 resolved'. */
const brief = (list) => list.map((a) => [a.id, ...a.replies.map((r) => r.id), ...(a.resolved ? ['resolved'] : [])].join(' '))

describe('the annotations as they were after a step', () => {
  const list = review()
  const steps = activitySteps(list)

  test('only what was made by then, with the replies and the resolve of that time', () => {
    assert.deepEqual(brief(listAt(list, steps, 0)), [])
    assert.deepEqual(brief(listAt(list, steps, 1)), ['c-title'])
    assert.deepEqual(brief(listAt(list, steps, 2)), ['c-title', 'h-time r2']) // its first comment came with it
    assert.deepEqual(brief(listAt(list, steps, 4)), ['c-title r1', 'h-time r2', 'r-recieve'])
    assert.deepEqual(brief(listAt(list, steps, 9)), ['c-title r1', 'h-time r2 r3', 'r-recieve', 'p-ana', 'b-box r4', 'e-ways r5'])
    assert.deepEqual(brief(listAt(list, steps, 10)), ['c-title r1', 'h-time r2 r3 resolved', 'r-recieve', 'p-ana', 'b-box r4', 'e-ways r5'])
  })

  test("in the list's own order, not the order of the steps", () => {
    assert.deepEqual(listAt(list, steps, 6).map((a) => a.id), ['c-title', 'h-time', 'r-recieve', 'b-box'])
  })

  test('after the last step: the list as it is; a mark with nothing cut is the same object', () => {
    const all = listAt(list, steps, 15)
    assert.equal(all.length, list.length)
    assert.ok(all.every((a, i) => a === list[i]))
    assert.ok(listAt(list, steps, 99).every((a, i) => a === list[i]))
    const early = listAt(list, steps, 4)
    assert.equal(early.find((a) => a.id === 'r-recieve'), list[2], 'nothing to cut: the same object')
    assert.notEqual(early.find((a) => a.id === 'h-time'), list[1], 'a reply cut: a copy')
  })

  test('the annotations themselves do not change', () => {
    const before = JSON.stringify(list)
    listAt(list, steps, 3)
    assert.equal(JSON.stringify(list), before)
  })
})

describe('the replay of an instance', () => {
  function make(t, options = {}) {
    const annotator = createPdfAnnotator({ annotations: review(), ...options })
    t.after(() => annotator.destroy())
    return annotator
  }
  /** Fake setTimeout; tick(ms) moves the clock and lets the steps that follow happen. */
  function clock(t) {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const settle = () => new Promise((resolve) => setImmediate(resolve))
    return async (ms) => {
      t.mock.timers.tick(ms)
      for (let i = 0; i < 4; i++) await settle()
    }
  }
  function listen(p, name = 'replay-change') {
    const heard = []
    p.on(name, (payload, meta) => heard.push({ ...payload, source: meta.source }))
    return heard
  }
  async function warnings(fn) {
    const said = []
    const original = console.warn
    console.warn = (...args) => said.push(args.join(' '))
    try { await fn() } finally { console.warn = original }
    return said
  }
  const shown = (p) => p[INTERNAL].shownAnnotations.value.map((a) => a.id)
  const replay = (p) => ({ ...p.state.replay })

  test('off at the start: the number of steps there are, and the speed', (t) => {
    const p = make(t)
    assert.deepEqual(replay(p), { on: false, step: 0, total: 15, playing: false, speed: 1 })
    assert.deepEqual(p.getState().replay, { on: false, step: 0, total: 15, playing: false, speed: 1 })
    assert.equal(shown(p).length, 8)
  })

  test('startReplay(): step 1, paused; the pages show what was there then; replay-change', async (t) => {
    const p = make(t)
    const heard = listen(p)
    assert.equal(await p.startReplay(), true)
    assert.deepEqual(replay(p), { on: true, step: 1, total: 15, playing: false, speed: 1 })
    assert.deepEqual(shown(p), ['c-title'])
    assert.deepEqual([...p[INTERNAL].annotationsByPage.value.keys()], [1])
    assert.equal(p[INTERNAL].replayMark.value, 'c-title', 'the mark of the step shown')
    assert.deepEqual(heard, [{ on: true, step: 1, total: 15, playing: false, speed: 1, source: 'api' }])
    assert.equal(await p.startReplay(), true, 'already on: nothing changes')
    assert.equal(heard.length, 1)
  })

  test('replayTo(n): that step, kept between 1 and the last; when off, it starts there', async (t) => {
    const p = make(t)
    assert.equal(await p.replayTo(9), true)
    assert.deepEqual(replay(p), { on: true, step: 9, total: 15, playing: false, speed: 1 })
    assert.equal(p[INTERNAL].replayMark.value, 'e-ways')
    assert.deepEqual(brief(p[INTERNAL].shownAnnotations.value), ['c-title r1', 'h-time r2 r3', 'r-recieve', 'p-ana', 'b-box r4', 'e-ways r5'])
    await p.replayTo(0)
    assert.equal(p.state.replay.step, 1)
    await p.replayTo(99)
    assert.equal(p.state.replay.step, 15)
    await p.replayTo(3.6)
    assert.equal(p.state.replay.step, 4, 'rounded')
    assert.deepEqual(shown(p), ['c-title', 'h-time', 'r-recieve'])
  })

  test('replayTo() with something else than a number warns, and nothing changes', async (t) => {
    const p = make(t)
    await p.replayTo(5)
    let result
    const said = await warnings(async () => (result = await p.replayTo('7')))
    assert.equal(result, false)
    assert.equal(p.state.replay.step, 5)
    assert.deepEqual(said, ['[vue-pdf-annotator] replayTo(): give a step number, like 3, but got "7". Nothing changes.'])
  })

  test('playReplay(): about one step a second; at the last step it stops playing', async (t) => {
    const tick = clock(t)
    const p = make(t)
    const heard = listen(p)
    assert.equal(await p.playReplay(), true)
    assert.deepEqual(replay(p), { on: true, step: 1, total: 15, playing: true, speed: 1 })
    await tick(999)
    assert.equal(p.state.replay.step, 1)
    await tick(1)
    assert.equal(p.state.replay.step, 2)
    await tick(1000)
    assert.equal(p.state.replay.step, 3)
    await p.replayTo(13)
    await tick(1000)
    assert.deepEqual(replay(p), { on: true, step: 14, total: 15, playing: true, speed: 1 })
    await tick(1000)
    assert.deepEqual(replay(p), { on: true, step: 15, total: 15, playing: false, speed: 1 })
    await tick(5000)
    assert.equal(p.state.replay.step, 15)
    assert.deepEqual(heard.map((h) => `${h.step}${h.playing ? '>' : ''}`), ['1>', '2>', '3>', '13>', '14>', '15'])
  })

  test('at the last step, playReplay() starts again from step 1', async (t) => {
    const tick = clock(t)
    const p = make(t)
    await p.replayTo(15)
    await p.playReplay()
    assert.deepEqual(replay(p), { on: true, step: 1, total: 15, playing: true, speed: 1 })
    await tick(1000)
    assert.equal(p.state.replay.step, 2)
  })

  test('pauseReplay(): it stays on that step; playing again goes on from there', async (t) => {
    const tick = clock(t)
    const p = make(t)
    await p.playReplay()
    await tick(1000)
    assert.equal(p.pauseReplay(), true)
    assert.equal(p.pauseReplay(), false, 'not playing')
    await tick(3000)
    assert.deepEqual(replay(p), { on: true, step: 2, total: 15, playing: false, speed: 1 })
    await p.playReplay()
    await tick(1000)
    assert.equal(p.state.replay.step, 3)
  })

  test('speed: 2× and 4× go faster; the speed is kept for the next replay', async (t) => {
    const tick = clock(t)
    const p = make(t)
    await p.playReplay({ speed: 2 })
    await tick(500)
    assert.deepEqual(replay(p), { on: true, step: 2, total: 15, playing: true, speed: 2 })
    assert.equal(p.setReplaySpeed(4), true)
    await tick(250)
    assert.equal(p.state.replay.step, 3)
    p.stopReplay()
    assert.equal(p.state.replay.speed, 4)
    assert.equal(p.setReplaySpeed(1), true, 'also while off')
    assert.equal(p.state.replay.speed, 1)
  })

  test('a wrong speed warns and stays as it was; playReplay() still plays', async (t) => {
    const p = make(t)
    let set, played
    const said = await warnings(async () => {
      set = p.setReplaySpeed(3)
      played = await p.playReplay({ speed: 'fast' })
    })
    assert.equal(set, false)
    assert.equal(played, true)
    assert.deepEqual(replay(p), { on: true, step: 1, total: 15, playing: true, speed: 1 })
    assert.deepEqual(said, [
      '[vue-pdf-annotator] setReplaySpeed(): speed must be 1, 2 or 4, but got 3. It stays 1.',
      '[vue-pdf-annotator] playReplay(): speed must be 1, 2 or 4, but got "fast". It stays 1.',
    ])
  })

  test('stopReplay(): off; the pages show everything as it is now', async (t) => {
    const tick = clock(t)
    const p = make(t)
    const heard = listen(p)
    await p.playReplay()
    assert.equal(p.stopReplay(), true)
    assert.equal(p.stopReplay(), false, 'already off')
    assert.deepEqual(replay(p), { on: false, step: 0, total: 15, playing: false, speed: 1 })
    assert.equal(shown(p).length, 8)
    assert.equal(p[INTERNAL].replayMark.value, null)
    await tick(5000)
    assert.deepEqual(heard.map((h) => [h.on, h.step, h.playing]), [[true, 1, true], [false, 0, false]])
  })

  test('the data never changes: no annotations-change, the undo steps stay', async (t) => {
    const p = make(t, { user: BEN })
    await p.addReply('p-ana', 'They are bigger now.')
    const list = p.state.annotations
    const changes = listen(p, 'annotations-change')
    const history = listen(p, 'history-change')
    await p.startReplay()
    await p.replayTo(3)
    p.stopReplay()
    assert.equal(p.state.annotations, list)
    assert.equal(changes.length + history.length, 0)
    assert.equal(p.state.canUndo, true)
    assert.equal(p.getActivity().length, 16)
  })

  test('while it is on, nothing can be changed or selected in the interface; tools are off', async (t) => {
    const p = make(t, { user: ANA })
    const internal = p[INTERNAL]
    p.setTool('ellipse')
    p.selectAnnotation('c-title')
    await p.startReplay()
    assert.equal(p.state.activeTool, 'select')
    assert.equal(p.state.selectedId, null, 'the selection goes')
    assert.equal(internal.viewOnly.value, true)
    assert.equal(p.state.readOnly, false, "the viewer's own setting does not change")
    assert.equal(p.setTool('rectangle'), false)
    assert.equal(p.selectAnnotation('c-title'), false)
    internal.userSelect('c-title')
    assert.equal(p.state.selectedId, null)
    assert.equal(internal.canReply(p.getAnnotation('c-title')), false)
    assert.equal(internal.userAddReply('c-title', 'Hi'), undefined)
    assert.equal(internal.userResolve('c-title'), undefined)
    assert.equal(internal.createPageComment(1, 'Hi'), undefined)
    assert.equal(internal.userUpdate('c-title', { content: { text: 'Changed' } }), undefined)
    assert.equal(p.getAnnotation('c-title').replies.length, 1)
    p.stopReplay()
    assert.equal(p.state.activeTool, 'ellipse', 'the tool comes back')
    assert.equal(internal.viewOnly.value, false)
    assert.equal(p.selectAnnotation('c-title'), true)
  })

  test('your code can still change the data: the steps are rebuilt, the step shown stays', async (t) => {
    const p = make(t)
    await p.replayTo(9) // Sam's ellipse
    await p.addAnnotation({ type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 }, author: ANA })
    assert.deepEqual(replay(p), { on: true, step: 9, total: 16, playing: false, speed: 1 })
    assert.equal(shown(p).length, 6, 'the new mark is not there yet: it is the last step')
    p.setAnnotations(review().filter((a) => a.id !== 'c-title')) // its two steps go
    assert.deepEqual(replay(p), { on: true, step: 7, total: 13, playing: false, speed: 1 })
    assert.equal(p[INTERNAL].replayMark.value, 'e-ways')
    p.setAnnotations(review().filter((a) => a.id === 'c-vue')) // the ellipse goes: the same number, at most the last
    assert.deepEqual(replay(p), { on: true, step: 2, total: 2, playing: false, speed: 1 })
    p.setAnnotations([])
    assert.deepEqual(replay(p), { on: false, step: 0, total: 0, playing: false, speed: 1 }, 'nothing left: it stops')
  })

  test('nothing to replay: it does not start', async (t) => {
    const p = make(t, { annotations: [] })
    const heard = listen(p)
    assert.equal(await p.startReplay(), false)
    assert.equal(await p.playReplay(), false)
    assert.equal(await p.replayTo(1), false)
    assert.equal(p.state.replay.on, false)
    assert.equal(heard.length, 0)
  })

  test('opening another PDF, or closing it, ends the replay', async (t) => {
    const p = make(t)
    await p.replayTo(4)
    await p.load('')
    assert.equal(p.state.replay.on, false)
  })

  test('the interface: the source is "user"; scrolling yourself pauses', async (t) => {
    const tick = clock(t)
    const p = make(t)
    const internal = p[INTERNAL]
    const heard = listen(p)
    await internal.userPlayReplay()
    await tick(1000)
    internal.userMovedDuringReplay()
    await tick(3000)
    assert.deepEqual(replay(p), { on: true, step: 2, total: 15, playing: false, speed: 1 })
    await internal.userReplayTo(5)
    internal.userSetReplaySpeed(2)
    internal.userStopReplay()
    assert.ok(heard.every((h) => h.source === 'user'), JSON.stringify(heard))
    assert.deepEqual(heard.map((h) => `${h.step}${h.playing ? '>' : ''}`), ['1>', '2>', '2', '5', '5', '0'])
  })

  test('destroyed: off, and nothing plays any more', async (t) => {
    const tick = clock(t)
    const p = createPdfAnnotator({ annotations: review() })
    const heard = listen(p)
    await p.playReplay()
    p.destroy()
    await tick(5000)
    assert.equal(heard.length, 1)
    assert.equal(p.state.replay.on, false)
    const said = await warnings(async () => assert.equal(await p.startReplay(), undefined))
    assert.deepEqual(said, ['[vue-pdf-annotator] This instance was destroyed; the call is ignored.'])
  })
})
