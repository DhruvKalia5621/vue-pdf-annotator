// Going through the open comments, and the review summary: the order, the next open comment,
// the rows, CSV / text / HTML, and the instance methods (no PDF: Node). The buttons, keys and
// the summary window are checked in the browser (suite review).
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createAnnotation } from '../../src/annotations/annotationModel.js'
import {
  byPlace, stepOpenComment, reviewSummary, summaryLine, summaryToCsv, summaryToText, summaryToHtml, summaryFileName, titleFromSrc,
} from '../../src/core/review.js'
import { createPdfAnnotator } from '../../src/core.js'

const ANA = { id: '7', name: 'Ana' }
const BEN = { id: '8', name: 'Ben' }
const SAM = { id: '9', name: 'Sam' }
const at = (day, hour = 9) => `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:15:00.000Z`
const reply = (id, author, text, day, hour) => ({ id, author, text, createdAt: at(day, hour), updatedAt: at(day, hour) })
const done = (by, day) => ({ by, at: at(day, 16) })
const rects = (x, y) => [{ x, y, width: 0.1, height: 0.02 }]

/** A made-up review: 6 conversations (4 open, 2 resolved), 3 text changes, and marks with nothing to say. */
function review() {
  return [
    { id: 'c-title', type: 'comment', pageNumber: 1, geometry: { x: 0.6, y: 0.1 }, content: { text: 'Can the title say what a mark is?' }, author: BEN, createdAt: at(21), replies: [reply('r1', ANA, "Good idea. I'll add a line under it.", 21, 11)] },
    { id: 'h-time', type: 'highlight', pageNumber: 2, geometry: { rects: rects(0.2, 0.2) }, content: { quote: 'Thursday at 10:30' }, author: BEN, createdAt: at(21, 10), replies: [reply('r2', BEN, 'Is the time still right?', 21, 10), reply('r3', ANA, 'Yes, I checked it.', 22, 8)], resolved: done(ANA, 22) },
    { id: 'r-recieve', type: 'replace', pageNumber: 2, geometry: { rects: rects(0.3, 0.4) }, content: { quote: 'recieve', text: 'receive' }, author: BEN, createdAt: at(21, 10) },
    { id: 's-days', type: 'strikeout', pageNumber: 2, geometry: { rects: rects(0.5, 0.4) }, content: { quote: 'days' }, author: BEN, createdAt: at(21, 10) },
    { id: 'i-the', type: 'insert', pageNumber: 2, geometry: { x: 0.4, y: 0.5, height: 0.02 }, content: { text: 'the', before: 'back before', after: 'end of March.' }, author: SAM, createdAt: at(22, 14) },
    { id: 'u-only', type: 'underline', pageNumber: 2, geometry: { rects: rects(0.1, 0.7) }, content: { quote: 'both people' }, author: BEN, createdAt: at(22, 9) },
    { id: 'b-box', type: 'rectangle', pageNumber: 3, geometry: { x: 0.1, y: 0.3, width: 0.3, height: 0.1 }, author: SAM, createdAt: at(21, 12), replies: [reply('r4', BEN, 'This box is too small to draw in.', 21, 12)] },
    { id: 'lone', type: 'ellipse', pageNumber: 3, geometry: { x: 0.5, y: 0.6, width: 0.2, height: 0.1 }, author: BEN, createdAt: at(21, 13) },
    { id: 'e-ways', type: 'ellipse', pageNumber: 4, geometry: { x: 0.1, y: 0.1, width: 0.5, height: 0.1 }, author: SAM, createdAt: at(22, 15), replies: [reply('r5', SAM, 'Could the four ways be a picture?', 22, 15)] },
    { id: 'c-vue', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.2 }, content: { text: 'Show the npm install line first.' }, author: BEN, createdAt: at(23), replies: [reply('r6', SAM, 'Yes, people copy this part.', 23, 13)] },
    { id: 'c-json', type: 'comment', pageNumber: 6, geometry: { x: 0.7, y: 0.3 }, content: { text: 'Show the whole JSON?' }, author: SAM, createdAt: at(23, 10), replies: [reply('r7', ANA, "No, it's too long.", 23, 15)], resolved: done(SAM, 23) },
  ].map((input) => createAnnotation(input))
}
const ids = (list) => list.map((a) => a.id)

describe('the order (the Comments panel’s)', () => {
  test('by page, then from the top, then from the left, then the oldest first; a page comment comes first on its page', () => {
    const list = [
      createAnnotation({ id: 'low', type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: 0.8 }, content: { text: 'a' }, createdAt: at(1) }),
      createAnnotation({ id: 'p2', type: 'comment', pageNumber: 2, geometry: { x: 0.1, y: 0.1 }, content: { text: 'a' }, createdAt: at(1) }),
      createAnnotation({ id: 'right', type: 'comment', pageNumber: 1, geometry: { x: 0.9, y: 0.2 }, content: { text: 'a' }, createdAt: at(1) }),
      createAnnotation({ id: 'left', type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: 0.2 }, content: { text: 'a' }, createdAt: at(1) }),
      createAnnotation({ id: 'newer', type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: 0.2 }, content: { text: 'a' }, createdAt: at(2) }),
      createAnnotation({ id: 'page', type: 'page-comment', pageNumber: 1, content: { text: 'About this page' }, createdAt: at(3) }),
    ]
    assert.deepEqual(ids([...list].sort(byPlace)), ['page', 'left', 'newer', 'right', 'low', 'p2'])
  })
})

describe('the next open comment', () => {
  const list = review()
  const step = (from, direction = 1) => stepOpenComment(list, from, direction)?.id ?? null

  test('nothing selected: the first open one on or after the page being read', () => {
    assert.equal(step({ selectedId: null, currentPage: 1 }), 'c-title')
    assert.equal(step({ selectedId: null, currentPage: 2 }), 'b-box') // page 2 has only a resolved one
    assert.equal(step({ selectedId: null, currentPage: 6 }), 'c-title') // after the last: the first
  })

  test('nothing selected, previous: the last open one before the page being read', () => {
    assert.equal(step({ selectedId: null, currentPage: 4 }, -1), 'b-box')
    assert.equal(step({ selectedId: null, currentPage: 1 }, -1), 'c-vue') // before the first: the last
  })

  test('from the selected comment: the next and the previous open one, round the end', () => {
    assert.equal(step({ selectedId: 'c-title', currentPage: 1 }), 'b-box')
    assert.equal(step({ selectedId: 'b-box', currentPage: 3 }), 'e-ways')
    assert.equal(step({ selectedId: 'c-vue', currentPage: 5 }), 'c-title')
    assert.equal(step({ selectedId: 'b-box', currentPage: 3 }, -1), 'c-title')
    assert.equal(step({ selectedId: 'c-title', currentPage: 1 }, -1), 'c-vue')
  })

  test('from a resolved comment, or a mark with no comment: from its place', () => {
    assert.equal(step({ selectedId: 'h-time', currentPage: 2 }), 'b-box')
    assert.equal(step({ selectedId: 'h-time', currentPage: 2 }, -1), 'c-title')
    assert.equal(step({ selectedId: 'lone', currentPage: 1 }), 'e-ways') // below the box on page 3
    assert.equal(step({ selectedId: 'lone', currentPage: 1 }, -1), 'b-box')
  })

  test('the selected one is the only open one: it again', () => {
    const one = list.map((a) => (['c-title', 'e-ways', 'c-vue'].includes(a.id) ? { ...a, resolved: done(ANA, 24) } : a))
    assert.equal(stepOpenComment(one, { selectedId: 'b-box', currentPage: 3 }, 1)?.id, 'b-box')
    assert.equal(stepOpenComment(one, { selectedId: 'b-box', currentPage: 3 }, -1)?.id, 'b-box')
  })

  test('none open: null. A mark whose Reply box is open but has no reply yet is not a comment', () => {
    const none = list.map((a) => ({ ...a, resolved: a.resolved ?? done(ANA, 24) }))
    assert.equal(stepOpenComment(none, { selectedId: null, currentPage: 1 }, 1), null)
    assert.equal(stepOpenComment([], { selectedId: null, currentPage: 1 }, -1), null)
    assert.equal(stepOpenComment(list.filter((a) => a.id === 'lone'), { selectedId: null, currentPage: 1 }, 1), null)
  })
})

describe('the summary', () => {
  test('one row each for the comments and the text changes, by page; the counts', () => {
    const s = reviewSummary(review(), { title: 'Sample Proof', pageCount: 6 })
    assert.equal(s.title, 'Sample Proof')
    assert.equal(s.pageCount, 6)
    assert.deepEqual(s.counts, { comments: 6, open: 4, resolved: 2, textChanges: 3 })
    assert.deepEqual(ids(s.rows), ['c-title', 'h-time', 'r-recieve', 's-days', 'i-the', 'b-box', 'e-ways', 'c-vue', 'c-json'])
    assert.equal(summaryLine(s), '6 comments: 4 open, 2 resolved. 3 text changes.')
  })

  test('what a row says', () => {
    const rows = Object.fromEntries(reviewSummary(review()).rows.map((r) => [r.id, r]))
    assert.deepEqual(rows['c-title'], {
      id: 'c-title', type: 'comment', pageNumber: 1, mark: 'Comment', author: BEN, createdAt: at(21),
      comment: 'Can the title say what a mark is?', answers: [{ author: ANA, text: "Good idea. I'll add a line under it.", createdAt: at(21, 11) }],
      state: 'open', resolvedBy: null, resolvedAt: null,
    })
    // On a mark, the conversation starts with its first reply: who wrote that, not who drew the mark.
    assert.deepEqual([rows['b-box'].mark, rows['b-box'].author, rows['b-box'].comment, rows['b-box'].answers], ['Rectangle', BEN, 'This box is too small to draw in.', []])
    assert.deepEqual([rows['h-time'].mark, rows['h-time'].state, rows['h-time'].resolvedBy, rows['h-time'].resolvedAt], ['Highlight “Thursday at 10:30”', 'resolved', ANA, at(22, 16)])
    assert.equal(rows['r-recieve'].mark, 'Replacement “recieve” → “receive”')
    assert.equal(rows['s-days'].mark, 'Strikeout “days”')
    assert.equal(rows['i-the'].mark, 'Insertion “the” before “end”')
    // A text change with no conversation: no comment, no state
    assert.deepEqual([rows['r-recieve'].comment, rows['r-recieve'].answers, rows['r-recieve'].state, rows['r-recieve'].author], [null, [], null, BEN])
  })

  test('textChanges: false: only the comments (as the Comments panel)', () => {
    const s = reviewSummary(review(), { textChanges: false })
    assert.deepEqual(ids(s.rows), ['c-title', 'h-time', 'b-box', 'e-ways', 'c-vue', 'c-json'])
    assert.equal(s.counts.textChanges, 0)
    assert.equal(summaryLine(s), '6 comments: 4 open, 2 resolved.')
  })

  test('a text change with a conversation is a comment, listed once; marks with nothing to say are left out', () => {
    const list = review().map((a) => (a.id === 'r-recieve' ? { ...a, replies: [reply('r9', SAM, 'Also on page 4', 24)] } : a))
    const s = reviewSummary(list)
    assert.equal(s.rows.filter((r) => r.id === 'r-recieve').length, 1)
    assert.deepEqual([s.counts.comments, s.counts.open, s.counts.textChanges], [7, 5, 2])
    assert.ok(!ids(s.rows).includes('u-only') && !ids(s.rows).includes('lone'))
  })

  test('the words of a mark: on one line; an insertion at the end of a line names the word before', () => {
    const list = [
      createAnnotation({ id: 'a', type: 'replace', pageNumber: 1, geometry: { rects: rects(0.1, 0.1) }, content: { quote: 'two\nlines', text: 'one  line' } }),
      createAnnotation({ id: 'b', type: 'insert', pageNumber: 1, geometry: { x: 0.4, y: 0.5, height: 0.02 }, content: { text: 'yes', before: 'it is', after: '' } }),
      createAnnotation({ id: 'c', type: 'insert', pageNumber: 1, geometry: { x: 0.4, y: 0.6, height: 0.02 }, content: { text: 'alone', before: '', after: '' } }),
    ]
    assert.deepEqual(reviewSummary(list).rows.map((r) => r.mark), ['Replacement “two lines” → “one line”', 'Insertion “yes” after “is”', 'Insertion “alone”'])
  })

  test('the line of counts in other cases', () => {
    assert.equal(summaryLine(reviewSummary([])), 'No comments.')
    const one = [createAnnotation({ type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: 0.1 }, content: { text: 'Hi' } })]
    assert.equal(summaryLine(reviewSummary(one)), '1 comment: 1 open, 0 resolved.')
    const change = [createAnnotation({ type: 'strikeout', pageNumber: 1, geometry: { rects: rects(0.1, 0.1) }, content: { quote: 'x' } })]
    assert.equal(summaryLine(reviewSummary(change)), 'No comments. 1 text change.')
  })

  test('the rows are copies: changing one changes nothing else', () => {
    const list = review()
    const s = reviewSummary(list)
    s.rows[0].author.name = 'Changed'
    s.rows[0].answers[0].author.name = 'Changed'
    assert.equal(list[0].author.name, 'Ben')
    assert.equal(list[0].replies[0].author.name, 'Ana')
  })
})

describe('CSV, text and HTML', () => {
  const local = (iso) => {
    const d = new Date(iso)
    const two = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
  }

  test('CSV: a header, one line per row, quoted; starts with a BOM so Excel reads accents; Windows line ends', () => {
    const csv = summaryToCsv(reviewSummary(review(), { title: 'Sample Proof', pageCount: 6 }))
    assert.ok(csv.startsWith('\uFEFF'))
    const lines = csv.slice(1).split('\r\n')
    assert.equal(lines[0], '"Page","Who","Date","Mark","Comment","Answers","State","Resolved by"')
    assert.equal(lines.at(-1), '') // ends with a line end
    assert.equal(lines[1], `"1","Ben","${local(at(21))}","Comment","Can the title say what a mark is?","Ana (${local(at(21, 11))}): Good idea. I'll add a line under it.","Open",""`)
    assert.ok(lines.includes(`"2","Ben","${local(at(21, 10))}","Highlight “Thursday at 10:30”","Is the time still right?","Ana (${local(at(22, 8))}): Yes, I checked it.","Resolved","Ana"`))
    assert.ok(lines.includes(`"2","Ben","${local(at(21, 10))}","Replacement “recieve” → “receive”","","","",""`))
  })

  test('CSV: quotes, commas and line breaks stay in their cell; several answers are on lines of their own', () => {
    const list = [createAnnotation({
      type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: 0.1 }, content: { text: 'Say "hello", then\nwave' }, author: { id: '1', name: 'Kim, Lee' }, createdAt: at(1),
      replies: [reply('a', ANA, 'One', 2), reply('b', BEN, 'Two', 3)],
    })]
    const line = summaryToCsv(reviewSummary(list)).slice(1).split('\r\n').slice(1, -1).join('\r\n')
    assert.equal(line, `"1","Kim, Lee","${local(at(1))}","Comment","Say ""hello"", then\nwave","Ana (${local(at(2))}): One\nBen (${local(at(3))}): Two","Open",""`)
  })

  test('CSV: a cell that a spreadsheet would run as a formula gets a leading apostrophe', () => {
    const texts = ['=HYPERLINK("http://x")', '+1', '-2', '@SUM(A1)', '\tTab']
    const list = texts.map((text, i) => createAnnotation({ type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: i / 10 }, content: { text }, author: { id: 'x', name: '=Boss' } }))
    const cells = summaryToCsv(reviewSummary(list)).slice(1).split('\r\n').slice(1, -1).map((l) => l.split('","'))
    assert.deepEqual(cells.map((c) => c[4]), texts.map((t) => `'${t.replace(/"/g, '""')}`))
    assert.ok(cells.every((c) => c[1] === "'=Boss"))
  })

  test('text: for an email or a chat', () => {
    const text = summaryToText(reviewSummary(review().slice(0, 3), { title: 'Sample Proof', pageCount: 6 }))
    assert.equal(text, [
      'Review summary: Sample Proof',
      '2 comments: 1 open, 1 resolved. 1 text change.',
      '',
      'Page 1, Ben: Comment (open)',
      'Can the title say what a mark is?',
      "  Ana: Good idea. I'll add a line under it.",
      '',
      'Page 2, Ben: Highlight “Thursday at 10:30” (resolved)',
      'Is the time still right?',
      '  Ana: Yes, I checked it.',
      '',
      'Page 2, Ben: Replacement “recieve” → “receive”',
      '',
    ].join('\n'))
  })

  test('HTML: a whole page (title, counts, a table), with every text escaped', () => {
    const list = [createAnnotation({ type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: 0.1 }, content: { text: '<b>bold</b> & "quoted"' }, author: { id: '1', name: '<i>Kim</i>' } })]
    const html = summaryToHtml(reviewSummary(list, { title: 'A <draft>', pageCount: 2 }))
    assert.ok(html.startsWith('<!DOCTYPE html>'))
    assert.ok(html.includes('<title>A &lt;draft&gt; review</title>'))
    assert.ok(html.includes('<h1>Review summary</h1>'))
    assert.ok(html.includes('A &lt;draft&gt;, 2 pages. 1 comment: 1 open, 0 resolved.'))
    assert.ok(html.includes('&lt;b&gt;bold&lt;/b&gt; &amp; &quot;quoted&quot;'))
    assert.ok(html.includes('&lt;i&gt;Kim&lt;/i&gt;'))
    assert.ok(!html.includes('<b>bold'))
    assert.equal((html.match(/<tr>/g) ?? []).length, 2) // the header and one row
  })

  test('the file name: the title without .pdf, no characters a file name may not have', () => {
    assert.equal(summaryFileName('Sample Proof', 'csv'), 'Sample Proof review.csv')
    assert.equal(summaryFileName('quick-tour.pdf', 'csv'), 'quick-tour review.csv')
    assert.equal(summaryFileName('Q1: plans/budget?', 'csv'), 'Q1 plansbudget review.csv')
    assert.equal(summaryFileName('', 'csv'), 'review.csv')
    assert.equal(summaryFileName('  ', 'csv'), 'review.csv')
  })

  test('the title from the PDF’s address or file name', () => {
    assert.equal(titleFromSrc('https://example.com/files/My%20Report.pdf?v=3#page=2'), 'My Report.pdf')
    assert.equal(titleFromSrc('/sample.pdf'), 'sample.pdf')
    assert.equal(titleFromSrc('contract.pdf'), 'contract.pdf')
    assert.equal(titleFromSrc('(data, 245 KB)'), '')
    assert.equal(titleFromSrc(''), '')
    assert.equal(titleFromSrc(null), '')
  })
})

describe('the instance', () => {
  function make(t, options) {
    const annotator = createPdfAnnotator(options)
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

  test('state.openComments counts the open comments, and follows changes', async (t) => {
    const p = make(t, { annotations: review() })
    assert.equal(p.state.openComments, 4)
    assert.equal(p.getState().openComments, 4)
    await p.resolve('b-box')
    assert.equal(p.state.openComments, 3)
    await p.addAnnotation({ type: 'comment', pageNumber: 1, geometry: { x: 0.2, y: 0.9 }, content: { text: 'New' } })
    assert.equal(p.state.openComments, 4)
  })

  test('nextOpenComment() and previousOpenComment(): select it, resolve with a copy; source api', async (t) => {
    const p = make(t, { annotations: review() })
    const events = []
    p.on('annotation-selected', (a, meta) => events.push([a?.id, meta.source]))
    const first = await p.nextOpenComment()
    assert.equal(first.id, 'c-title')
    assert.equal(p.state.selectedId, 'c-title')
    first.content.text = 'changed'
    assert.equal(p.getAnnotation('c-title').content.text, 'Can the title say what a mark is?')
    assert.equal((await p.nextOpenComment()).id, 'b-box')
    assert.equal((await p.previousOpenComment()).id, 'c-title')
    assert.equal((await p.previousOpenComment()).id, 'c-vue')
    assert.deepEqual(events, [['c-title', 'api'], ['b-box', 'api'], ['c-title', 'api'], ['c-vue', 'api']])
  })

  test('none open: null, and nothing changes', async (t) => {
    const p = make(t, { annotations: review().filter((a) => a.resolved || !a.replies.length && a.type !== 'comment') })
    p.selectAnnotation('h-time')
    assert.equal(await p.nextOpenComment(), null)
    assert.equal(await p.previousOpenComment(), null)
    assert.equal(p.state.selectedId, 'h-time')
  })

  // (The file name of an opened PDF as the title: suite review, in the browser.)
  test('getReviewSummary(): the data; no PDF and no title given: no title', async (t) => {
    const p = make(t, { annotations: review() })
    const s = p.getReviewSummary()
    assert.equal(s.title, '')
    assert.equal(s.pageCount, 0)
    assert.equal(s.rows.length, 9)
    assert.deepEqual(s.counts, { comments: 6, open: 4, resolved: 2, textChanges: 3 })
    assert.equal(p.getReviewSummary({ title: 'Sample Proof' }).title, 'Sample Proof')
    assert.equal(p.getReviewSummary({ textChanges: false }).rows.length, 6)
    s.rows.length = 0
    assert.equal(p.getReviewSummary().rows.length, 9)
  })

  test("getReviewSummary({ format }): 'csv', 'text' or 'html' as a string; another format warns and gives the data", async (t) => {
    const p = make(t, { annotations: review() })
    assert.ok(p.getReviewSummary({ format: 'csv' }).startsWith('\uFEFF"Page"'))
    assert.ok(p.getReviewSummary({ format: 'text' }).startsWith('Review summary'))
    assert.ok(p.getReviewSummary({ format: 'html' }).startsWith('<!DOCTYPE html>'))
    let s
    const said = await warnings(() => (s = p.getReviewSummary({ format: 'pdf' })))
    assert.equal(s.rows.length, 9)
    assert.deepEqual(said, ["[vue-pdf-annotator] getReviewSummary(): format must be 'csv', 'text' or 'html', but got 'pdf'. The data is returned instead."])
  })

  test('after destroy(): no summary, nothing to go to', async () => {
    const p = createPdfAnnotator({ annotations: review() })
    p.destroy()
    const said = await warnings(async () => {
      assert.equal(await p.nextOpenComment(), undefined)
    })
    assert.equal(said.length, 1)
    assert.deepEqual(p.getReviewSummary().rows, [])
  })
})
