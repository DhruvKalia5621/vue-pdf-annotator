// The Activity list: every step of a review (a mark made, a reply, a resolve) in time order, the
// words each step is shown with, and getActivity() (no PDF: Node). The panel tab and
// <PdfActivity> are checked in the browser (suite activity).
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createAnnotation } from '../../src/annotations/annotationModel.js'
import { activitySteps, stepWords } from '../../src/core/activity.js'
import { createPdfAnnotator } from '../../src/core/createPdfAnnotator.js'
import { sample } from './samples.js'

const ANA = { id: '7', name: 'Ana' }
const BEN = { id: '8', name: 'Ben' }
const SAM = { id: '9', name: 'Sam' }
const at = (day, hour = 9, minute = 15) => `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`
const reply = (id, author, text, when) => ({ id, author, text, createdAt: when, updatedAt: when })
const rects = (x, y) => [{ x, y, width: 0.1, height: 0.02 }]

/**
 * A made-up review over three days: 8 marks, 15 steps. The highlight on page 2 and its first
 * comment were written by Ben at the same time; the ellipse on page 4 got Sam's comment 5 minutes
 * after Sam drew it. The box on page 3 was drawn by Sam, but Ben wrote its first comment.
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
const shortly = (steps) => steps.map((s) => [s.number, s.kind, s.annotationId, s.replyId])

describe('the steps of a review', () => {
  test('every mark made, reply and resolve, in time order, numbered from 1', () => {
    assert.deepEqual(shortly(activitySteps(review())), [
      [1, 'made', 'c-title', null],
      [2, 'made', 'h-time', 'r2'], // Ben's first comment, written with the highlight
      [3, 'made', 'r-recieve', null],
      [4, 'reply', 'c-title', 'r1'],
      [5, 'made', 'b-box', null],
      [6, 'reply', 'b-box', 'r4'], // written by Ben, not by Sam who drew it
      [7, 'reply', 'h-time', 'r3'],
      [8, 'made', 'p-ana', null],
      [9, 'made', 'e-ways', 'r5'],
      [10, 'resolve', 'h-time', null],
      [11, 'made', 'c-vue', null],
      [12, 'made', 'c-json', null],
      [13, 'reply', 'c-vue', 'r6'],
      [14, 'reply', 'c-json', 'r7'],
      [15, 'resolve', 'c-json', null],
    ])
  })

  test('each step: when, who, the mark (its type and page), and what was said', () => {
    const steps = activitySteps(review())
    assert.deepEqual(steps[0], { number: 1, kind: 'made', at: at(21), author: BEN, annotationId: 'c-title', replyId: null, type: 'comment', pageNumber: 1, text: 'Can the title say what a mark is?' })
    assert.deepEqual(steps[1], { number: 2, kind: 'made', at: at(21, 10), author: BEN, annotationId: 'h-time', replyId: 'r2', type: 'highlight', pageNumber: 2, text: 'Is the time still right?' })
    assert.deepEqual(steps[2], { number: 3, kind: 'made', at: at(21, 10), author: SAM, annotationId: 'r-recieve', replyId: null, type: 'replace', pageNumber: 2, text: null })
    assert.deepEqual(steps[3], { number: 4, kind: 'reply', at: at(21, 11), author: ANA, annotationId: 'c-title', replyId: 'r1', type: 'comment', pageNumber: 1, text: "Good idea. I'll add a line under it." })
    assert.deepEqual(steps[7], { number: 8, kind: 'made', at: at(22), author: ANA, annotationId: 'p-ana', replyId: null, type: 'page-comment', pageNumber: 3, text: 'The pictures on this page are too small.' })
    assert.deepEqual(steps[9], { number: 10, kind: 'resolve', at: at(22, 16), author: ANA, annotationId: 'h-time', replyId: null, type: 'highlight', pageNumber: 2, text: null })
  })

  test("a drawing and its first comment, by the same person within 10 minutes: one step, at the drawing's time", () => {
    const drawn = (minutes, author = SAM, more = []) => createAnnotation({
      id: 'x', type: 'ellipse', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 }, author: SAM, createdAt: at(21),
      replies: [reply('first', author, 'Is this right?', at(21, 9, 15 + minutes)), ...more],
    })
    const merged = activitySteps([drawn(10)])
    assert.deepEqual(shortly(merged), [[1, 'made', 'x', 'first']])
    assert.equal(merged[0].at, at(21))
    assert.equal(merged[0].text, 'Is this right?')
    assert.deepEqual(shortly(activitySteps([drawn(11)])), [[1, 'made', 'x', null], [2, 'reply', 'x', 'first']], 'after 11 minutes: an answer')
    assert.deepEqual(shortly(activitySteps([drawn(0, BEN)])), [[1, 'made', 'x', null], [2, 'reply', 'x', 'first']], 'someone else: an answer')
    // Only the first reply; a second one by the same person stays an answer
    const two = activitySteps([drawn(1, SAM, [reply('second', SAM, 'And this?', at(21, 9, 17))])])
    assert.deepEqual(shortly(two), [[1, 'made', 'x', 'first'], [2, 'reply', 'x', 'second']])
    // A comment pin says its words itself: its first reply is always an answer
    const pin = createAnnotation({ id: 'p', type: 'comment', pageNumber: 1, geometry: { x: 0.5, y: 0.5 }, content: { text: 'Hi' }, author: SAM, createdAt: at(21), replies: [reply('back', SAM, 'Me again', at(21))] })
    assert.deepEqual(shortly(activitySteps([pin])), [[1, 'made', 'p', null], [2, 'reply', 'p', 'back']])
    // No author on both: still the same (unknown) person
    const nobody = createAnnotation({ id: 'n', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 }, author: null, createdAt: at(21), replies: [reply('q', null, 'Why?', at(21, 9, 16))] })
    assert.deepEqual(shortly(activitySteps([nobody])), [[1, 'made', 'n', 'q']])
  })

  test('at the same time: on one mark, made, then its replies, then the resolve; on different marks, page order', () => {
    const when = at(21)
    const late = createAnnotation({ id: 'late', type: 'comment', pageNumber: 5, geometry: { x: 0.5, y: 0.1 }, content: { text: 'Page 5' }, author: BEN, createdAt: when, replies: [reply('a', ANA, 'One', when), reply('b', SAM, 'Two', when)], resolved: { by: BEN, at: when } })
    const early = createAnnotation({ id: 'early', type: 'comment', pageNumber: 1, geometry: { x: 0.5, y: 0.9 }, content: { text: 'Page 1, low' }, author: BEN, createdAt: when })
    const top = createAnnotation({ id: 'top', type: 'comment', pageNumber: 1, geometry: { x: 0.5, y: 0.2 }, content: { text: 'Page 1, high' }, author: BEN, createdAt: when })
    assert.deepEqual(shortly(activitySteps([late, early, top])), [
      [1, 'made', 'top', null],
      [2, 'made', 'early', null],
      [3, 'made', 'late', null],
      [4, 'reply', 'late', 'a'],
      [5, 'reply', 'late', 'b'],
      [6, 'resolve', 'late', null],
    ])
  })

  test('a reply or a resolve dated before its mark (broken data) comes right after the mark, with its own time', () => {
    const odd = createAnnotation({ id: 'odd', type: 'comment', pageNumber: 2, geometry: { x: 0.5, y: 0.5 }, content: { text: 'Late' }, author: BEN, createdAt: at(23), replies: [reply('old', ANA, 'Too early', at(21))], resolved: { by: ANA, at: at(20) } })
    const between = createAnnotation({ id: 'mid', type: 'comment', pageNumber: 1, geometry: { x: 0.5, y: 0.5 }, content: { text: 'Middle' }, author: SAM, createdAt: at(22) })
    const steps = activitySteps([odd, between])
    assert.deepEqual(shortly(steps), [[1, 'made', 'mid', null], [2, 'made', 'odd', null], [3, 'reply', 'odd', 'old'], [4, 'resolve', 'odd', null]])
    assert.deepEqual(steps.map((s) => s.at), [at(22), at(23), at(21), at(20)])
  })

  test('resolved by nobody known: a resolve step without an author', () => {
    const done = createAnnotation({ id: 'd', type: 'comment', pageNumber: 1, geometry: { x: 0.5, y: 0.5 }, content: { text: 'Done?' }, author: BEN, createdAt: at(21), resolved: { by: null, at: at(22) } })
    const steps = activitySteps([done])
    assert.deepEqual(shortly(steps), [[1, 'made', 'd', null], [2, 'resolve', 'd', null]])
    assert.equal(steps[1].author, null)
  })

  test('nothing: no steps; marks without replies: one step each', () => {
    assert.deepEqual(activitySteps([]), [])
    const marks = [createAnnotation(sample('rectangle', { id: 'a', createdAt: at(22) })), createAnnotation(sample('arrow', { id: 'b', createdAt: at(21) }))]
    assert.deepEqual(shortly(activitySteps(marks)), [[1, 'made', 'b', null], [2, 'made', 'a', null]])
  })
})

describe('the words of a step', () => {
  /** "Sam" and "drew an ellipse on page 1" for the first step of one mark. */
  const words = (input, userId = null) => {
    const annotation = createAnnotation({ author: SAM, createdAt: at(21), ...input })
    return stepWords(activitySteps([annotation])[0], annotation, userId)
  }

  test('a sentence for every kind of mark, with its page', () => {
    const got = (type, more = {}) => words(sample(type, { pageNumber: 3, ...more })).what
    assert.equal(got('rectangle'), 'drew a rectangle on page 3')
    assert.equal(got('ellipse'), 'drew an ellipse on page 3')
    assert.equal(got('arrow'), 'drew an arrow on page 3')
    assert.equal(got('freehand'), 'drew by hand on page 3')
    assert.equal(got('text', { content: { text: 'Sign here' } }), 'wrote “Sign here” on page 3')
    assert.equal(got('text', { content: { text: '' } }), 'added a text box on page 3')
    assert.equal(got('highlight', { content: { quote: 'Thursday at 10:30' } }), 'highlighted “Thursday at 10:30” on page 3')
    assert.equal(got('underline', { content: { quote: 'four ways' } }), 'underlined “four ways” on page 3')
    assert.equal(got('strikeout', { content: { quote: 'very' } }), 'struck out “very” on page 3')
    assert.equal(got('highlight', { content: { quote: '' } }), 'highlighted words on page 3')
    assert.equal(got('replace', { content: { quote: 'recieve', text: 'receive' } }), 'suggested “receive” for “recieve” on page 3')
    assert.equal(got('insert', { content: { text: 'the', before: 'add', after: 'line' } }), 'added “the” on page 3')
    assert.equal(got('comment', { content: { text: 'Hi' } }), 'placed a comment on page 3')
    assert.equal(words({ type: 'page-comment', pageNumber: 3, content: { text: 'Hi' } }).what, 'commented on page 3')
  })

  test('an answer and a resolve', () => {
    const list = review()
    const steps = activitySteps(list)
    const of = (n) => stepWords(steps[n - 1], list.find((a) => a.id === steps[n - 1].annotationId), null)
    assert.deepEqual(of(4), { who: 'Ana', what: 'answered on page 1', said: "Good idea. I'll add a line under it." })
    assert.deepEqual(of(10), { who: 'Ana', what: 'resolved a comment on page 2', said: null })
    assert.deepEqual(of(9), { who: 'Sam', what: 'drew an ellipse on page 4', said: 'Could the four ways be a picture?' })
  })

  test('who: "You" for the current user (an id as a number too), "Anonymous" for nobody, "Someone" for a person without a name', () => {
    const pin = { type: 'comment', pageNumber: 1, geometry: { x: 0.5, y: 0.5 }, content: { text: 'Hi' } }
    assert.equal(words({ ...pin, author: ANA }, '7').who, 'You')
    assert.equal(words({ ...pin, author: ANA }, 7).who, 'You')
    assert.equal(words({ ...pin, author: ANA }, '8').who, 'Ana')
    assert.equal(words({ ...pin, author: null }, null).who, 'Anonymous')
    assert.equal(words({ ...pin, author: null }, '').who, 'Anonymous')
    assert.equal(words({ ...pin, author: { id: '12' } }, null).who, 'Someone')
  })

  test('quoted words: on one line, and cut after 40 characters with "…"', () => {
    const long = 'The quick brown fox jumps over the lazy dog, twice over'
    assert.equal(words(sample('highlight', { content: { quote: long } })).what, `highlighted “${long.slice(0, 39).trimEnd()}…” on page 1`)
    assert.equal(words(sample('strikeout', { content: { quote: 'two\n  lines' } })).what, 'struck out “two lines” on page 1')
    // What was said is not cut: the panel shows it in full or clamps it
    const said = 'A comment that is a good deal longer than forty characters, really.'
    assert.equal(words({ type: 'comment', pageNumber: 1, geometry: { x: 0.5, y: 0.5 }, content: { text: said } }).said, said)
  })
})

describe('the instance', () => {
  function make(t, options = {}) {
    const annotator = createPdfAnnotator({ annotations: review(), ...options })
    t.after(() => annotator.destroy())
    return annotator
  }

  test('getActivity(): the steps, as plain copies', (t) => {
    const p = make(t)
    const steps = p.getActivity()
    assert.equal(steps.length, 15)
    assert.deepEqual(steps, JSON.parse(JSON.stringify(activitySteps(review()))))
    steps[0].author.name = 'Changed'
    steps.length = 0
    assert.equal(p.getActivity()[0].author.name, 'Ben')
    assert.equal(p.getAnnotation('c-title').author.name, 'Ben')
  })

  test('a new reply, a resolve or a new mark: a new step at the end', async (t) => {
    const p = make(t, { user: BEN })
    const added = await p.addReply('p-ana', 'They are bigger now.')
    await p.resolve('p-ana')
    const last = p.getActivity().slice(-2)
    assert.deepEqual(last.map((s) => [s.number, s.kind, s.annotationId, s.replyId, s.author?.name, s.text]), [
      [16, 'reply', 'p-ana', added.id, 'Ben', 'They are bigger now.'],
      [17, 'resolve', 'p-ana', null, 'Ben', null],
    ])
    await p.reopen('p-ana')
    assert.equal(p.getActivity().length, 16, 'reopened: the resolve has no step any more (no time is kept for it)')
  })

  test('destroyed: no steps', () => {
    const p = createPdfAnnotator({ annotations: review() })
    p.destroy()
    assert.deepEqual(p.getActivity(), [])
  })
})
