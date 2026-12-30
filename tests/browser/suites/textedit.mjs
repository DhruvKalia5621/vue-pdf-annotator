// Replace text and Insert text: from the menu, from code, editing, two pages, slots.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1100 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
// This suite checks the annotation list too: switch on its tab (not shown by default), and open it.
await page.evaluate(() => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith('Annotations tab')).click())
await new Promise((r) => setTimeout(r, 300))
await page.click('[data-panel-tab="annotations"]')
await new Promise((r) => setTimeout(r, 200))
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
await wait(900)
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
let P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn, arg) => page.evaluate(`(${fn})(${P}, ${JSON.stringify(arg) ?? 'undefined'})`)
const list = () => run((p) => p.getState().annotations)
const undoCount = () => run(() => window.__ev.filter((e) => e.n === 'history-change').at(-1)?.payload.undoCount ?? 0)
const dom = () => page.evaluate(() => ({
  heading: document.querySelector('.pdfpv-note__heading')?.textContent ?? null,
  editor: !!document.querySelector('.pdfpv-note'),
  focus: document.activeElement?.hasAttribute('data-note-field') ?? false,
  value: document.querySelector('[data-note-field]')?.value,
  actions: [...document.querySelectorAll('[data-text-action]')].map((b) => b.dataset.textAction),
  menu: document.querySelector('.pdfpv-selmenu')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
  tags: [...document.querySelectorAll('.pdfpv-edit__tag')].map((e) => e.textContent),
  drafts: document.querySelectorAll('.pdfpv-edit.is-draft').length,
  carets: document.querySelectorAll('.pdfpv-edit__caret').length,
  pending: document.querySelectorAll('.pdfpv-text-pending rect').length,
}))
// The screen box of characters [from, to) of the n-th text run on a page.
const chars = (pageNumber, n, from, to) => page.evaluate((pageNumber, n, from, to) => {
  const e = [...document.querySelectorAll(`.pdfpv-page[data-page-number="${pageNumber}"] .pdfpv-text-layer span`)].filter((x) => x.firstChild?.nodeType === 3 && x.textContent.trim())[n]
  const r = document.createRange(); r.setStart(e.firstChild, from); r.setEnd(e.firstChild, to ?? e.textContent.length)
  const b = r.getBoundingClientRect()
  return { text: e.textContent, x: b.x, y: b.y, w: b.width, h: b.height, right: b.right }
}, pageNumber, n, from, to)
const drag = async (b) => { await page.mouse.move(b.x + 1, b.y + b.h / 2); await page.mouse.down(); await page.mouse.move(b.right - 1, b.y + b.h / 2, { steps: 10 }); await page.mouse.up(); await wait(300) }
const useTool = async (t) => { await run((p, t) => p.setTool(t), t); await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span'); await wait(200) }

await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select'); p.setLayoutMode('continuous'); p.goToPage(1)
  window.__ev = []; p.on('*', (n, payload, m) => window.__ev.push({ n, payload, source: m.source }))
})
await useTool('text-select')
const runs = await page.$$eval('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span', (els) => els.filter((e) => e.firstChild?.nodeType === 3 && e.textContent.trim()).map((e) => e.textContent))
console.log('runs:', JSON.stringify(runs.slice(0, 8)))
const n = runs.findIndex((t) => t.split(' ').length >= 5) // a sentence
const sentence = runs[n]
const words = []; for (const m of sentence.matchAll(/\S+/g)) words.push({ text: m[0], from: m.index, to: m.index + m[0].length })
const W = (i) => chars(1, n, words[i].from, words[i].to)

// ===== Replace, from the Select text menu =====
let w = await W(1)
await drag(w)
let s = await dom()
check('menu offers Highlight / Underline / Strikeout / Replace', JSON.stringify(s.actions) === '["highlight","underline","strikeout","replace"]', s)
const u0 = await undoCount()
await page.click('[data-text-action="replace"]'); await wait()
s = await dom()
check('Replace: box with the old word, focused, nothing created', s.editor && s.focus && s.heading === `Replace “${words[1].text}” with:` && (await list()).length === 0, s)
await page.keyboard.press('Escape'); await wait()
s = await dom()
check('Esc: nothing created, no leftovers', !s.editor && (await list()).length === 0 && (await page.$('.pdfpv-shape.is-draft')) === null, s)
await drag(w)
await page.click('[data-text-action="replace"]'); await wait()
await page.keyboard.type('colour'); await page.keyboard.press('Enter'); await wait(300)
let l = await list()
s = await dom()
let ev = await run(() => window.__ev.filter((e) => e.n === 'annotation-created').at(-1))
check('Enter: one replace { quote, text }, red, source user, author, one undo step', l.length === 1 && l[0].type === 'replace' && l[0].content.quote === words[1].text && l[0].content.text === 'colour' && l[0].appearance.strokeColor === '#e11d48' && l[0].author && ev.source === 'user' && (await undoCount()) === u0 + 1, { l, u: await undoCount() })
const g = await page.evaluate(() => { const t = document.querySelector('.pdfpv-edit__tag').getBoundingClientRect(); const b = document.querySelector('.pdfpv-shape--mark rect:not(.pdfpv-hit)').getBoundingClientRect(); return { t: t.toJSON(), b: b.toJSON() } })
check('tag sits on top of the word, the line goes through it', Math.abs(g.t.left - w.x) < 3 && Math.abs(g.t.bottom - w.y) < 3 && Math.abs(g.b.top + g.b.height / 2 - (w.y + w.h / 2)) < w.h * 0.2 && s.tags[0] === 'colour', { g, w })

// ===== Insert, from the Select text menu =====
const gapX = async (i) => { const a = await W(i); const b = await W(i + 1); return { x: (a.right + b.x) / 2, y: a.y + a.h / 2, a, b } }
let gap = await gapX(2)
await page.mouse.click(gap.x, gap.y); await wait(300)
s = await dom()
check('click between words: "Insert text" offered, a caret shown, nothing created', JSON.stringify(s.actions) === '["insert"]' && s.drafts === 1 && (await list()).length === 1, s)
await page.click('[data-text-action="insert"]'); await wait()
s = await dom()
check('Insert text: box names the words before it', s.editor && s.focus && s.heading?.includes(words[2].text) && s.drafts === 1, s)
await page.keyboard.type('very'); await page.keyboard.press('Enter'); await wait(300)
l = await list()
let a = l.at(-1)
check('insert { text, before, after }, blue, zero width, line height', l.length === 2 && a.type === 'insert' && a.content.text === 'very' && a.content.before.endsWith(words[2].text) && a.content.after.startsWith(words[3].text) && a.geometry.width === 0 && a.geometry.height > 0 && a.appearance.strokeColor === '#2563eb', a)
const caret = await page.$eval('.pdfpv-edit__caret', (e) => e.getBoundingClientRect().toJSON())
const caretMid = caret.left + caret.width / 2
check('caret is between the two words', caretMid >= gap.a.right - 2 && caretMid <= gap.b.x + 2, { caretMid, r: gap.a.right, x: gap.b.x })

// Inside a word -> its nearest end
let word = await W(3)
await page.mouse.click(word.x + word.w * 0.25, word.y + word.h / 2); await wait(300)
let spot = await page.$eval('.pdfpv-edit.is-draft .pdfpv-edit__caret', (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2 })
check('click in the first half of a word: before it', Math.abs(spot - word.x) < gap.b.x - gap.a.right + 2, { spot, word })
await page.mouse.click(word.x + word.w * 0.8, word.y + word.h / 2); await wait(300)
spot = await page.$eval('.pdfpv-edit.is-draft .pdfpv-edit__caret', (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2 })
check('click in the second half: after it', Math.abs(spot - word.right) < 3, { spot, word })
await page.keyboard.press('Escape'); await wait()
s = await dom()
check('Esc: spot gone', s.drafts === 0 && s.actions.length === 0 && (await list()).length === 2, s)
const pb = await page.$eval('.pdfpv-page[data-page-number="1"]', (e) => e.getBoundingClientRect().toJSON())
await page.mouse.click(pb.x + pb.width * 0.93, pb.y + pb.height * 0.6); await wait()
s = await dom()
check('click on empty space: nothing', s.drafts === 0 && s.actions.length === 0 && !s.editor, s)
// Double click selects the word
await page.mouse.click(word.x + word.w / 2, word.y + word.h / 2, { count: 2 }); await wait(400)
s = await dom()
check('double click: the word is selected (4 buttons), no caret', s.actions.length === 4 && s.drafts === 0 && s.pending > 0, s)
await page.keyboard.press('Escape'); await wait()
// The same with a screen frame between the second press and its release, as on a busy computer: the first
// click must not be decided after the second press (it would take the word, and the release look like one click)
await useTool('text-select')
await page.mouse.move(word.x + word.w / 2, word.y + word.h / 2)
await page.mouse.down({ clickCount: 1 }); await page.mouse.up({ clickCount: 1 })
await page.mouse.down({ clickCount: 2 }); await wait(50); await page.mouse.up({ clickCount: 2 }); await wait(400)
s = await dom()
check('double click with a frame between the second press and release: still the word, no caret', s.actions.length === 4 && s.drafts === 0 && s.pending > 0, s)
await page.keyboard.press('Escape'); await wait()

// ===== Code-only tools =====
await useTool('replace')
check('setTool(replace): style bar "New replacement"; no toolbar button', (await page.$eval('[data-style-title]', (e) => e.textContent.trim())) === 'New replacement' && !(await page.$('.pdfpv-tool[aria-label="Replace text"]')))
await drag(await W(4))
s = await dom()
check('replace tool: the box opens at once, no menu', s.editor && s.focus && !s.actions.length, s)
await page.keyboard.type('outside click saves')
await page.mouse.click(pb.x + pb.width * 0.93, pb.y + pb.height * 0.6); await wait(300)
l = await list()
check('click outside saves it', l.length === 3 && l[2].type === 'replace' && l[2].content.text === 'outside click saves', l[2])
await useTool('insert')
gap = await gapX(0)
await page.mouse.click(gap.x, gap.y); await wait(300)
s = await dom()
check('insert tool: the box opens at once', s.editor && s.focus && s.drafts === 1, s)
await page.keyboard.type('quite'); await page.click('[data-note-action="save"]'); await wait(300)
l = await list()
check('Save creates the insertion', l.length === 4 && l[3].content.text === 'quite' && l[3].content.before.endsWith(words[0].text), l[3])
s = await page.evaluate(() => [...document.querySelectorAll('.pdfpv-annotations li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()))
check('list: old → new, and where', s.some((t) => t.includes('Replacement') && t.includes('→ “colour”')) && s.some((t) => t.includes('Insertion') && t.includes('“very” after “')), s)

// ===== Select tool: menu, edit, color, not movable, delete, undo =====
await run((p) => p.setTool('select')); await wait(400)
const r0 = (await list())[0]
const tagBox = (text) => page.evaluate((t) => [...document.querySelectorAll('.pdfpv-edit__tag')].find((e) => e.textContent === t).getBoundingClientRect().toJSON(), text)
let t = await tagBox('colour')
await page.mouse.move(t.x + 5, t.y + t.height / 2); await page.mouse.down(); await page.mouse.move(t.x + 60, t.y + 60, { steps: 5 }); await page.mouse.up(); await wait(300)
s = await dom()
check('click on the tag selects it; dragging does not move it; menu shows old → new', (await run((p) => p.state.selectedId)) === r0.id && JSON.stringify((await list())[0].geometry) === JSON.stringify(r0.geometry) && s.menu?.includes(`“${words[1].text}” → “colour”`) && /Edit.*Color.*Delete/.test(s.menu), s)
await page.click('[data-menu-action="edit"]'); await wait()
s = await dom()
check('Edit: box with the current text', s.editor && s.value === 'colour' && s.heading?.startsWith('Replace'), s)
await page.keyboard.type('s'); await page.keyboard.press('Enter'); await wait(300)
check('edited: one step, quote kept', (await list())[0].content.text === 'colours' && (await list())[0].content.quote === words[1].text)
await run((p) => p.undo()); await wait()
check('undo brings the old text back', (await list())[0].content.text === 'colour')
t = await tagBox('very')
await page.mouse.click(t.x + 5, t.y + 5, { count: 2 }); await wait(300)
s = await dom()
check('double click on an insertion edits it', s.editor && s.value === 'very', s)
await page.keyboard.press('Escape'); await wait()
await page.click('.pdfpv-selmenu [data-style-control="color"]'); await wait()
await page.click('.pdfpv-selpanel [data-color="#facc15"]'); await wait()
s = await page.evaluate(() => { const e = [...document.querySelectorAll('.pdfpv-edit__tag')].find((e) => e.textContent === 'very'); const c = getComputedStyle(e); return [c.backgroundColor, c.color] })
check('Color: yellow tag gets dark text', s[0] === 'rgb(250, 204, 21)' && s[1] === 'rgb(31, 41, 55)', s)
await page.keyboard.press('Escape'); await wait()
t = await tagBox('very'); await page.mouse.click(t.x + 5, t.y + 5); await wait()
await page.keyboard.press('Delete'); await wait()
check('Delete removes it', (await list()).length === 3)

// ===== Read-only =====
await run((p) => p.setReadOnly(true)); await wait()
t = await tagBox('colour'); await page.mouse.click(t.x + 5, t.y + 5); await wait(300)
s = await dom()
check('read-only: the words can be read, not edited', s.menu?.includes('→ “colour”') && !/Edit|Delete/.test(s.menu) && (await run((p) => [p.setTool('replace'), p.setTool('insert')])).every((x) => x === false), s)
await run((p) => p.setReadOnly(false)); await run((p) => p.selectAnnotation(null))

// ===== Zoom: follows the text =====
await run((p) => p.setZoom(2)); await wait(900)
s = await page.evaluate(() => { const t = [...document.querySelectorAll('.pdfpv-edit__tag')].find((e) => e.textContent === 'colour').getBoundingClientRect(); const b = document.querySelector('.pdfpv-shape--mark .pdfpv-hit').getBoundingClientRect(); return { tagH: t.height, lineH: b.height, dx: t.left - b.left, dy: t.bottom - b.top } })
check('zoom 200%: tag grows with the line and stays on it', s.tagH > s.lineH * 0.7 && Math.abs(s.dx) < 2 && Math.abs(s.dy) < 2, s)
await run((p) => p.setZoom('fit-width')); await wait(700)

// ===== Across two pages =====
await run(async (p) => { await p.clearAnnotations(); p.clearHistory(); p.goToPage(1) }); await useTool('replace')
await page.evaluate(() => {
  const inPage = (n) => [...document.querySelectorAll(`.pdfpv-page[data-page-number="${n}"] .pdfpv-text-layer span`)].filter((x) => x.firstChild?.nodeType === 3 && x.textContent.trim())
  const from = inPage(1).at(-1); const to = inPage(2)[0]
  const sel = document.getSelection(); const range = document.createRange(); range.setStart(from.firstChild, 0); range.setEnd(to.firstChild, Math.min(5, to.firstChild.length)); sel.removeAllRanges()
  window.__range = range
})
word = await W(2); await page.mouse.move(word.x + 2, word.y + word.h / 2); await page.mouse.down()
await page.evaluate(() => { const sel = document.getSelection(); sel.removeAllRanges(); sel.addRange(window.__range) })
await page.mouse.up(); await wait(400)
s = await page.evaluate(() => document.querySelectorAll('.pdfpv-shape.is-draft').length)
check('across pages: both pages show the struck draft', s === 2, s)
// The words may be off screen: the box shows when its page part is visible.
await run((p) => p.goToPage(2)); await page.evaluate(() => { document.querySelector('.pdfpv-scroll').scrollTop -= 300 }); await wait(400)
s = await dom()
check('its box is at the first page part', s.editor, s)
if (s.editor) { await page.focus('[data-note-field]'); await page.keyboard.type('joined'); await page.keyboard.press('Enter'); await wait(300) }
l = await list()
check('replace on the first page, strikeout (same color) on the second', l.length === 2 && l[0].type === 'replace' && l[0].pageNumber === 1 && l[1].type === 'strikeout' && l[1].pageNumber === 2 && l[1].appearance.strokeColor === l[0].appearance.strokeColor, l.map((x) => [x.type, x.pageNumber]))

// ===== API: JSON in and out, bad input, hooks =====
s = await run(async (p) => {
  p.setTool('select'); await p.clearAnnotations()
  const r = await p.addAnnotation({ type: 'replace', pageNumber: 1, geometry: { rects: [{ x: 0.1, y: 0.1, width: 0.2, height: 0.02 }] }, content: { quote: 'a', text: 'b' } })
  const i = await p.addAnnotation({ type: 'insert', pageNumber: 1, geometry: { x: 0.9, y: 0.3 }, content: { text: 'near the right edge of the page', junk: 1 } })
  const bad = [await p.addAnnotation({ type: 'insert', pageNumber: 1, geometry: { x: 'q', y: 1 } }), await p.addAnnotation({ type: 'replace', pageNumber: 1, geometry: { rects: [] } })]
  const up = await p.updateAnnotation(i.id, { content: { text: 'changed but still a long text here' } })
  const saved = p.getState().annotations; p.setAnnotations(JSON.parse(JSON.stringify(saved)))
  return { r, i, bad, up, same: JSON.stringify(p.getState().annotations) === JSON.stringify(saved), rect: p.getAnnotationRect(i.id) }
})
check('API: valid input works, bad input gives null, save + load is identical', s.r && s.i && s.bad.every((x) => x === null) && s.same && !('junk' in s.i.content) && s.i.geometry.height === 0.015 && s.rect?.width === 0, s)
await wait(200)
s = await page.evaluate(() => { const t = [...document.querySelectorAll('.pdfpv-edit__tag')].at(-1).getBoundingClientRect(); const b = document.querySelector('.pdfpv-page[data-page-number="1"]').getBoundingClientRect(); return { r: t.right, pr: b.right } })
check('near the right edge the tag stays on the page', s.r <= s.pr, s)

// ===== Slots =====
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h, ref } = await import(vueUrl)
  const { PdfAnnotatorViewer } = await import(`${window.__SRC}index.js`)
  const host = document.createElement('div'); host.style.height = '1000px'; document.body.append(host)
  const viewer = ref(null); window.__viewer = viewer; window.__withInsert = ref(false)
  createApp({
    render: () => h(PdfAnnotatorViewer, { ref: viewer, src: '/sample.pdf', user: { id: '1', name: 'Ana' } }, {
      'text-selection-menu': (m) => [
        h('button', { class: 'my-now', onClick: () => m.replace('now').then((made) => (window.__made = made.map((a) => a?.content.text))) }, 'now'),
        h('button', { class: 'my-ask', onClick: () => m.replace().then((made) => (window.__asked = made.length)) }, 'ask'),
      ],
      ...(window.__withInsert.value ? { 'text-insert-menu': (m) => [h('button', { class: 'my-comma', onClick: () => m.insert(',') }, `${m.before}|${m.after}`)] } : {}),
    }),
  }).mount(host)
})
P = 'window.__viewer.value.instance'
await page.waitForFunction(() => window.__viewer.value?.instance?.state.totalPages > 0); await wait(700)
await useTool('text-select')
await drag(await W(1)); await page.click('.my-now'); await wait(300)
check('slot replace("now"): created without a box', JSON.stringify(await page.evaluate(() => window.__made)) === '["now"]' && !(await dom()).editor)
await drag(await W(2)); await page.click('.my-ask'); await wait(300)
s = await dom(); await page.keyboard.press('Escape'); await wait()
check('slot replace(): asks; cancelled = []', s.editor && (await page.evaluate(() => window.__asked)) === 0, s)
gap = await gapX(2); await page.mouse.click(gap.x, gap.y); await wait(300)
check('own selection menu without #text-insert-menu: a click offers nothing', !(await dom()).menu && (await dom()).drafts === 0)
await page.evaluate(() => (window.__withInsert.value = true)); await wait()
await page.mouse.click(gap.x, gap.y); await wait(300)
s = await page.$eval('.my-comma', (e) => e.textContent).catch(() => null)
if (s) await page.click('.my-comma'); await wait(300)
check('#text-insert-menu: before / after, insert(",")', s?.includes(`${words[2].text}|${words[3].text}`) && (await list()).at(-1).content.text === ',', { s })

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
