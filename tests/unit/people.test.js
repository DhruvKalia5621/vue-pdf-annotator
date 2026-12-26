// Filter by person: who started comments (the People menu), the next open comment of one person,
// and nextOpenComment({ author }) (no PDF: Node). The button, the list and the strip are checked
// in the browser (suite people).
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createAnnotation } from '../../src/annotations/annotationModel.js'
import { commentPeople, personKey, starterOf, stepOpenComment } from '../../src/core/review.js'
import { createPdfAnnotator, INTERNAL } from '../../src/core/createPdfAnnotator.js'

const ANA = { id: '7', name: 'Ana' }
const BEN = { id: '8', name: 'Ben' }
const SAM = { id: '9', name: 'Sam' }
const at = (day, hour = 9) => `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:15:00.000Z`
const reply = (id, author, text, day, hour) => ({ id, author, text, createdAt: at(day, hour), updatedAt: at(day, hour) })
const done = (by, day) => ({ by, at: at(day, 16) })
const rects = (x, y) => [{ x, y, width: 0.1, height: 0.02 }]

/**
 * A made-up review: 7 conversations. Started by Ben: 4 (3 open), by Sam: 2 (1 open), by Ana: 1
 * (open). The box on page 3 was drawn by Sam, but Ben wrote its comment: it is Ben's.
 */
function review() {
  return [
    { id: 'c-title', type: 'comment', pageNumber: 1, geometry: { x: 0.6, y: 0.1 }, content: { text: 'Can the title say what a mark is?' }, author: BEN, createdAt: at(21), replies: [reply('r1', ANA, "Good idea. I'll add a line under it.", 21, 11)] },
    { id: 'h-time', type: 'highlight', pageNumber: 2, geometry: { rects: rects(0.2, 0.2) }, content: { quote: 'Thursday at 10:30' }, author: BEN, createdAt: at(21, 10), replies: [reply('r2', BEN, 'Is the time still right?', 21, 10), reply('r3', ANA, 'Yes, I checked it.', 22, 8)], resolved: done(ANA, 22) },
    { id: 'r-recieve', type: 'replace', pageNumber: 2, geometry: { rects: rects(0.3, 0.4) }, content: { quote: 'recieve', text: 'receive' }, author: SAM, createdAt: at(21, 10) },
    { id: 'p-ana', type: 'page-comment', pageNumber: 3, content: { text: 'The pictures on this page are too small.' }, author: ANA, createdAt: at(22) },
    { id: 'b-box', type: 'rectangle', pageNumber: 3, geometry: { x: 0.1, y: 0.3, width: 0.3, height: 0.1 }, author: SAM, createdAt: at(21, 12), replies: [reply('r4', BEN, 'This box is too small to draw in.', 21, 12)] },
    { id: 'lone', type: 'ellipse', pageNumber: 3, geometry: { x: 0.5, y: 0.6, width: 0.2, height: 0.1 }, author: SAM, createdAt: at(21, 13) },
    { id: 'e-ways', type: 'ellipse', pageNumber: 4, geometry: { x: 0.1, y: 0.1, width: 0.5, height: 0.1 }, author: SAM, createdAt: at(22, 15), replies: [reply('r5', SAM, 'Could the four ways be a picture?', 22, 15)] },
    { id: 'c-vue', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.2 }, content: { text: 'Show the npm install line first.' }, author: BEN, createdAt: at(23), replies: [reply('r6', SAM, 'Yes, people copy this part.', 23, 13)] },
    { id: 'c-json', type: 'comment', pageNumber: 6, geometry: { x: 0.7, y: 0.3 }, content: { text: 'Show the whole JSON?' }, author: SAM, createdAt: at(23, 10), replies: [reply('r7', ANA, "No, it's too long.", 23, 15)], resolved: done(SAM, 23) },
  ].map((input) => createAnnotation(input))
}
const find = (list, id) => list.find((a) => a.id === id)

describe('who started a comment', () => {
  const list = review()
  test('a pin or a page comment: its author; any other mark: who wrote its first reply (not who drew it)', () => {
    assert.equal(starterOf(find(list, 'c-title')).name, 'Ben')
    assert.equal(starterOf(find(list, 'p-ana')).name, 'Ana')
    assert.equal(starterOf(find(list, 'b-box')).name, 'Ben') // drawn by Sam
    assert.equal(starterOf(find(list, 'e-ways')).name, 'Sam')
  })

  test("a person's key is their id; nobody, or an author without an id: ''", () => {
    assert.equal(personKey(BEN), '8')
    assert.equal(personKey(null), '')
    assert.equal(personKey({ id: '', name: 'Guest' }), '')
  })
})

describe('the people of the People menu', () => {
  test('everyone who started a comment, with how many; you first, then by name', () => {
    assert.deepEqual(commentPeople(review(), '7'), [
      { id: '7', name: 'Ana', count: 1, you: true },
      { id: '8', name: 'Ben', count: 4, you: false },
      { id: '9', name: 'Sam', count: 2, you: false },
    ])
    assert.deepEqual(commentPeople(review(), '9').map((p) => p.name), ['Sam', 'Ana', 'Ben'])
    assert.deepEqual(commentPeople(review(), null).map((p) => [p.name, p.you]), [['Ana', false], ['Ben', false], ['Sam', false]])
    assert.deepEqual(commentPeople(review(), 42).map((p) => p.you), [false, false, false]) // nobody with that id
  })

  test('only who started them: answering, drawing a mark or a text change does not count', () => {
    const list = review().filter((a) => a.id !== 'p-ana') // Ana only answered
    assert.deepEqual(commentPeople(list, '7').map((p) => p.name), ['Ben', 'Sam'])
  })

  test('no author: "Anonymous", last; an author without a name: "Someone"; a newer name wins', () => {
    const list = [
      ...review(),
      createAnnotation({ id: 'x1', type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: 0.9 }, content: { text: 'Who wrote this?' }, author: null, createdAt: at(24) }),
      createAnnotation({ id: 'x2', type: 'comment', pageNumber: 2, geometry: { x: 0.1, y: 0.9 }, content: { text: 'A guest' }, author: { id: '12' }, createdAt: at(24) }),
      createAnnotation({ id: 'x3', type: 'comment', pageNumber: 4, geometry: { x: 0.1, y: 0.9 }, content: { text: 'Renamed' }, author: { id: '8', name: 'Ben Ross' }, createdAt: at(25) }),
    ]
    assert.deepEqual(commentPeople(list, '7').map((p) => [p.id, p.name, p.count]), [['7', 'Ana', 1], ['8', 'Ben Ross', 5], ['9', 'Sam', 2], ['12', 'Someone', 1], ['', 'Anonymous', 1]])
  })

  test('nothing to list: []', () => {
    assert.deepEqual(commentPeople([], '7'), [])
    const marks = review().filter((a) => !a.replies.length && a.type !== 'comment' && a.type !== 'page-comment')
    assert.deepEqual(commentPeople(marks, '7'), [])
  })
})

describe("the next open comment of one person (author: their id)", () => {
  const list = review()
  const step = (from, direction = 1) => stepOpenComment(list, from, direction)?.id ?? null

  test("Ben's open ones only, round the end", () => {
    assert.equal(step({ currentPage: 1, author: '8' }), 'c-title')
    assert.equal(step({ selectedId: 'c-title', author: '8' }), 'b-box')
    assert.equal(step({ selectedId: 'b-box', author: '8' }), 'c-vue')
    assert.equal(step({ selectedId: 'c-vue', author: '8' }), 'c-title')
    assert.equal(step({ selectedId: 'c-title', author: '8' }, -1), 'c-vue')
  })

  test("from someone else's comment or a page: from its place", () => {
    assert.equal(step({ selectedId: 'e-ways', author: '8' }), 'c-vue')
    assert.equal(step({ selectedId: 'e-ways', author: '8' }, -1), 'b-box')
    assert.equal(step({ currentPage: 4, author: '8' }), 'c-vue')
    assert.equal(step({ currentPage: 4, author: '8' }, -1), 'b-box')
  })

  test('one open: it again; none open: null; null: everyone', () => {
    assert.equal(step({ selectedId: 'e-ways', author: '9' }), 'e-ways')
    assert.equal(step({ selectedId: 'c-title', author: '9' }), 'e-ways')
    assert.equal(step({ currentPage: 1, author: '7' }), 'p-ana')
    assert.equal(step({ currentPage: 1, author: '42' }), null)
    assert.equal(step({ selectedId: 'c-title', author: null }), 'p-ana') // everyone: Ana's page comment comes first on page 3
  })
})

describe('the instance', () => {
  function make(t) {
    const annotator = createPdfAnnotator({ annotations: review() })
    t.after(() => annotator.destroy())
    return annotator
  }
  async function warnings(fn) {
    const said = []
    const original = console.warn
    console.warn = (...args) => said.push(args.join(' '))
    try { await fn() } finally { console.warn = original }
    return said
  }

  test("nextOpenComment({ author }): that person's open comments; a number is taken as the id", async (t) => {
    const p = make(t)
    const got = []
    for (let i = 0; i < 4; i++) got.push((await p.nextOpenComment({ author: '8' })).id)
    assert.deepEqual(got, ['c-title', 'b-box', 'c-vue', 'c-title'])
    assert.equal((await p.previousOpenComment({ author: 8 })).id, 'c-vue')
    assert.equal((await p.nextOpenComment({ author: 9 })).id, 'e-ways')
  })

  test('nobody with open comments: null, and nothing changes; author null or left out: everyone', async (t) => {
    const p = make(t)
    p.selectAnnotation('h-time')
    assert.equal(await p.nextOpenComment({ author: '42' }), null)
    assert.equal(p.state.selectedId, 'h-time')
    assert.equal((await p.nextOpenComment({ author: null })).id, 'p-ana')
    assert.equal((await p.nextOpenComment({})).id, 'b-box')
  })

  test('a wrong author or options warn, and every open comment counts', async (t) => {
    const p = make(t)
    let first, second
    const said = await warnings(async () => {
      first = await p.nextOpenComment({ author: { id: '8' } })
      second = await p.previousOpenComment('8')
    })
    assert.equal(first.id, 'c-title')
    assert.equal(second.id, 'c-vue') // before the first open one: the last (c-json is resolved)
    assert.deepEqual(said, [
      `[vue-pdf-annotator] nextOpenComment(): author must be a person's id, like '8', but got {"id":"8"}. Every open comment counts.`,
      `[vue-pdf-annotator] previousOpenComment(): give the person as { author: '8' }, but got "8". Every open comment counts.`,
    ])
  })

  test("the person chosen in a Comments panel: the arrows and N go through that person's only, and say how many", async (t) => {
    const p = make(t)
    const internal = p[INTERNAL]
    const steps = []
    internal.onCommentStep((step) => steps.push(step))
    assert.equal(internal.commentAuthor.value, null)
    internal.commentAuthor.value = '8'
    await internal.userStepComment(1)
    await internal.userStepComment(1)
    assert.deepEqual(steps.map(({ id, number, total }) => [id, number, total]), [['c-title', 1, 3], ['b-box', 2, 3]])
    // The methods do not follow the panel: without author, everyone
    assert.equal((await p.nextOpenComment()).id, 'e-ways')
    internal.commentAuthor.value = null
    await internal.userStepComment(1)
    assert.equal(steps.at(-1).total, 5)
  })
})
