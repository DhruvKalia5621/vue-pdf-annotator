// Going through the open comments (arrows next to the Open / Resolved / All tabs, N and Shift+N)
// and the review summary (a Summary button in the Comments panel: a window with every comment
// and text change; Copy, Print, Save as CSV). The full viewer, <PdfComments>, <PdfReviewSummary>
// and headless (nextOpenComment(), getReviewSummary()).
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
await browser.defaultBrowserContext().overridePermissions(BASE, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write'])
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

async function open(path) {
  const page = await browser.newPage()
  page.problems = []
  page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) page.problems.push(m.text()) })
  page.on('pageerror', (e) => page.problems.push(`[pageerror] ${e.message}`))
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle0' })
  await wait(600)
  return page
}

// ----- The made-up review on sample.pdf (5 pages): 6 comments (4 open), 2 text changes -----
const REVIEW = `(() => {
  const ANA = { id: '7', name: 'Ana' }, BEN = { id: '8', name: 'Ben' }, SAM = { id: '9', name: 'Sam' }
  const at = (d, h = 9) => '2026-12-' + String(d).padStart(2, '0') + 'T' + String(h).padStart(2, '0') + ':15:00.000Z'
  const reply = (id, author, text, d, h) => ({ id, author, text, createdAt: at(d, h), updatedAt: at(d, h) })
  const rects = (x, y) => [{ x, y, width: 0.12, height: 0.02 }]
  return [
    { id: 'c1', type: 'comment', pageNumber: 1, geometry: { x: 0.6, y: 0.15 }, content: { text: 'Can the title say what a mark is?' }, author: BEN, createdAt: at(21), replies: [reply('a1', ANA, "Good idea. I'll add a line under it.", 21, 11)] },
    { id: 'h1', type: 'highlight', pageNumber: 2, geometry: { rects: rects(0.2, 0.2) }, content: { quote: 'Thursday at 10:30' }, author: BEN, createdAt: at(21, 10), replies: [reply('a2', BEN, 'Is the time still right?', 21, 10), reply('a3', ANA, 'Yes, I checked it.', 22, 8)], resolved: { by: ANA, at: at(22, 16) } },
    { id: 'r1', type: 'replace', pageNumber: 2, geometry: { rects: rects(0.3, 0.4) }, content: { quote: 'recieve', text: 'receive' }, author: BEN, createdAt: at(21, 10) },
    { id: 's1', type: 'strikeout', pageNumber: 2, geometry: { rects: rects(0.5, 0.45) }, content: { quote: 'days' }, author: BEN, createdAt: at(21, 10) },
    { id: 'b1', type: 'rectangle', pageNumber: 3, geometry: { x: 0.1, y: 0.3, width: 0.3, height: 0.1 }, author: SAM, createdAt: at(21, 12), replies: [reply('a4', BEN, 'This box is too small to draw in.', 21, 12)] },
    { id: 'lone', type: 'ellipse', pageNumber: 3, geometry: { x: 0.5, y: 0.6, width: 0.2, height: 0.1 }, author: BEN, createdAt: at(21, 13) },
    { id: 'e1', type: 'ellipse', pageNumber: 4, geometry: { x: 0.1, y: 0.1, width: 0.5, height: 0.1 }, author: SAM, createdAt: at(22, 15), replies: [reply('a5', SAM, 'Could the four ways be a picture?', 22, 15)] },
    { id: 'c5', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.2 }, content: { text: 'Show the npm install line first.' }, author: BEN, createdAt: at(23), replies: [reply('a6', SAM, 'Yes, people copy this part.', 23, 13)] },
    { id: 'c6', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.6 }, content: { text: 'Show the whole JSON?' }, author: SAM, createdAt: at(23, 10), replies: [reply('a7', ANA, "No, it's too long.", 23, 15)], resolved: { by: SAM, at: at(23, 16) } },
  ]
})()`

// ----- What is on screen (run in the page; `root` narrows it to one part of the page) -----
const PANEL = `(root) => {
  const c = (root ? document.querySelector(root) : document).querySelector('.pdfpv-comments')
  const step = (d) => c?.querySelector('[data-comment-step="' + d + '"]')
  const list = document.querySelector('.pdfpv-comments .pdfpv-annotations__body')
  const selected = c?.querySelector('.pdfpv-thread.is-selected')
  const shown = (el) => { if (!el || !el.offsetParent || !list) return false; const a = el.getBoundingClientRect(), b = list.getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1 }
  return {
    arrows: [step('previous'), step('next')].map((b) => b && { title: b.title, label: b.getAttribute('aria-label'), off: b.disabled, inRow: Boolean(b.closest('.pdfpv-comments__filters')) }),
    filter: c?.querySelector('[data-filter][aria-pressed="true"]')?.dataset.filter ?? null,
    open: c?.querySelector('[data-filter="open"] span')?.textContent ?? null,
    selectedCard: selected?.dataset.conversationId ?? null,
    cardShown: shown(selected),
    said: c?.querySelector('.pdfpv-sr-only[aria-live="polite"]')?.textContent.trim() ?? null,
    summary: (() => { const b = c?.querySelector('.pdfpv-annotations__header [data-action="summary"]'); return b && { text: b.textContent.trim(), off: b.disabled } })(),
    visible: Boolean(c && c.offsetParent),
  }
}`
const DIALOG = `() => {
  const d = document.querySelector('dialog.pdfpv-summary')
  if (!d || !d.open) return null
  const text = (el) => el?.textContent.replace(/\\s+/g, ' ').trim() ?? null
  return {
    title: text(d.querySelector('.pdfpv-summary__title')), sub: text(d.querySelector('.pdfpv-summary__sub')),
    head: [...d.querySelectorAll('thead th')].map(text),
    rows: [...d.querySelectorAll('tbody tr[data-row-id]')].map((tr) => ({
      id: tr.dataset.rowId, page: text(tr.querySelector('.pdfpv-summary__page')), who: text(tr.querySelector('.pdfpv-summary__who strong')),
      date: text(tr.querySelector('.pdfpv-summary__who small')), mark: text(tr.querySelector('.pdfpv-summary__mark')),
      comment: text(tr.querySelector('.pdfpv-summary__comment > p, .pdfpv-summary__comment > .pdfpv-summary__none')),
      answers: [...tr.querySelectorAll('.pdfpv-summary__answer')].map(text), state: text(tr.querySelector('.pdfpv-summary__state')),
      goes: Boolean(tr.querySelector('.pdfpv-summary__mark button')),
    })),
    buttons: [...d.querySelectorAll('[data-summary]')].map((b) => b.dataset.summary + ':' + text(b)),
    focusInside: d.contains(document.activeElement),
    background: getComputedStyle(d).backgroundColor,
  }
}`
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const focusPages = (page, root = '') => page.evaluate((r) => document.querySelector(`${r} .pdfpv-scroll`).focus(), root)

// ===================== The full viewer (the playground) =====================
{
  const page = await open('/')
  const run = (fn) => page.evaluate(`(${fn})(${P})`)
  const panel = () => page.evaluate(`(${PANEL})()`)
  const dialog = () => page.evaluate(`(${DIALOG})()`)
  const selected = () => page.evaluate(`${P}.state.selectedId`)
  await run(`async (p) => { p.setReadOnly(false); p.setTool('select'); p.setLayoutMode('continuous'); p.setAnnotations(${REVIEW}); p.clearHistory(); p.selectAnnotation(null); p.goToPage(1) }`)
  await wait(700)

  // ----- The arrows -----
  s = await panel()
  check('two arrows at the end of the Open / Resolved / All row, named with their keys', s.arrows.every((a) => a?.inRow && !a.off) &&
    s.arrows[0].title === 'Previous open comment (Shift+N)' && s.arrows[1].title === 'Next open comment (N)' &&
    s.arrows[0].label === 'Previous open comment' && s.arrows[1].label === 'Next open comment', s.arrows)
  check('Open counts 4', s.open === '4', s.open)

  await page.click('[data-comment-step="next"]'); await wait(700)
  s = await panel()
  check('nothing selected on page 1, down: the first open comment, selected; its card shown', (await selected()) === 'c1' && s.selectedCard === 'c1' && s.cardShown, s)
  check('screen readers hear where it is', s.said === 'Open comment 1 of 4, page 1.', s.said)
  await page.click('[data-comment-step="next"]'); await wait(900)
  s = { ...(await panel()), page: await page.evaluate(`${P}.state.currentPage`), ring: await page.evaluate(() => Boolean(document.querySelector('.pdfpv-scrollmarks__mark.is-selected'))), rect: await page.evaluate(`(() => { const r = ${P}.getAnnotationRect('b1'); const a = document.querySelector('.pdfpv-scroll').getBoundingClientRect(); return r && r.top >= a.top && r.bottom <= a.bottom })()`) }
  check('down again: the next open one, on page 3 (the resolved one on page 2 is skipped); the pages show it, its line on the strip has a ring', (await selected()) === 'b1' && s.page === 3 && s.rect && s.ring && s.said === 'Open comment 2 of 4, page 3.', s)
  const ids = []
  for (let i = 0; i < 3; i++) { await page.click('[data-comment-step="next"]'); await wait(700); ids.push(await selected()) }
  check('down, down, down: page 4, page 5, then the first again', JSON.stringify(ids) === JSON.stringify(['e1', 'c5', 'c1']), ids)
  await page.click('[data-comment-step="previous"]'); await wait(700)
  check('up from the first: the last', (await selected()) === 'c5', await selected())

  // ----- The keys -----
  await focusPages(page); await page.keyboard.press('n'); await wait(700)
  check('N on the pages: the next open comment', (await selected()) === 'c1', await selected())
  await page.keyboard.down('Shift'); await page.keyboard.press('N'); await page.keyboard.up('Shift'); await wait(700)
  check('Shift+N: the one before', (await selected()) === 'c5', await selected())
  await page.focus('.pdfpv-thread.is-selected [data-reply-field]'); await page.keyboard.type('no'); await wait(300)
  s = { value: await page.$eval('.pdfpv-thread.is-selected [data-reply-field]', (e) => e.value), sel: await selected() }
  check('in a reply box, N types an N', s.value === 'no' && s.sel === 'c5', s)
  await page.$eval('.pdfpv-thread.is-selected [data-reply-field]', (e) => { e.value = ''; e.dispatchEvent(new Event('input')) })
  await focusPages(page); await page.keyboard.down('Control'); await page.keyboard.press('n'); await page.keyboard.up('Control'); await wait(400)
  check('Ctrl+N is not N', (await selected()) === 'c5', await selected())

  await run(`async (p) => { p.selectAnnotation(null); p.goToPage(3) }`); await wait(700)
  await focusPages(page); await page.keyboard.press('n'); await wait(700)
  check('nothing selected, reading page 3: N goes to the first open one on page 3', (await selected()) === 'b1', await selected())
  await run(`(p) => p.selectAnnotation('lone')`); await wait(300)
  await focusPages(page); await page.keyboard.press('n'); await wait(700)
  check('a box with no comment selected: N goes on from its place', (await selected()) === 'e1', await selected())
  await run(`(p) => p.selectAnnotation('lone')`); await wait(300)
  await focusPages(page); await page.keyboard.down('Shift'); await page.keyboard.press('N'); await page.keyboard.up('Shift'); await wait(700)
  check('... and Shift+N goes back from its place', (await selected()) === 'b1', await selected())

  // ----- After Resolve: it stays -----
  await page.click('.pdfpv-thread.is-selected [data-thread-action="resolve"]'); await wait(500)
  s = await panel()
  check('Resolve: the card stays selected, Open counts 3', (await selected()) === 'b1' && s.selectedCard === 'b1' && s.open === '3', s)
  await page.click('[data-comment-step="next"]'); await wait(700)
  check('down goes on from there', (await selected()) === 'e1' && (await panel()).said === 'Open comment 2 of 3, page 4.', await panel())

  await page.click('[data-filter="resolved"]'); await wait(300)
  await page.click('[data-comment-step="next"]'); await wait(700)
  s = await panel()
  check('the Resolved tab shown: the panel goes back to Open', (await selected()) === 'c5' && s.filter === 'open' && s.cardShown, s)

  await page.click('.pdfpv-header [aria-label^="Toggle comments panel"]'); await wait(400)
  check('(the panel is closed)', !(await panel()).visible)
  await focusPages(page); await page.keyboard.press('n'); await wait(900)
  s = await panel()
  check('panel closed: N opens it, with the card in view', s.visible && (await selected()) === 'c1' && s.cardShown, s)

  // ----- Nothing open -----
  await run(`async (p) => { for (const id of ['c1', 'e1', 'c5']) await p.resolve(id); p.selectAnnotation('h1') }`); await wait(400)
  s = await panel()
  check('all resolved: the arrows are off, and Open has no number', s.arrows.every((a) => a.off) && s.open === null, s)
  await focusPages(page); await page.keyboard.press('n'); await wait(400)
  check('... and N does nothing', (await selected()) === 'h1', await selected())

  await run(`async (p) => { await p.reopen('b1'); p.setReadOnly(true); p.selectAnnotation(null); p.goToPage(1) }`); await wait(500)
  await page.click('[data-comment-step="next"]'); await wait(700)
  check('read-only: the arrows still go to a comment', (await selected()) === 'b1' && !(await panel()).arrows[1].off)
  s = await panel()
  check('read-only: the summary still opens', s.summary && !s.summary.off, s.summary)
  await run(`async (p) => { p.setReadOnly(false); p.setAnnotations(${REVIEW}); p.selectAnnotation(null); p.goToPage(1) }`); await wait(600)

  // ----- The summary -----
  s = await panel()
  check('a Summary button in the Comments header', s.summary?.text === 'Summary' && !s.summary.off, s.summary)
  await page.click('.pdfpv-comments [data-action="summary"]'); await wait(400)
  s = await dialog()
  check('it opens the summary window, with the focus in it', s && s.focusInside, s)
  check('its title and the counts', s?.title === 'Review summary' && s.sub === 'Sample Proof, 5 pages. 6 comments: 4 open, 2 resolved. 2 text changes.', [s?.title, s?.sub])
  check('the columns', JSON.stringify(s?.head) === JSON.stringify(['Page', 'Who', 'Mark', 'Comment', 'State']), s?.head)
  check('one row for each comment and text change, by page (the box and the lone ellipse left out)', JSON.stringify(s?.rows.map((r) => r.id)) === JSON.stringify(['c1', 'h1', 'r1', 's1', 'b1', 'e1', 'c5', 'c6']), s?.rows.map((r) => r.id))
  const row = (id) => s.rows.find((r) => r.id === id)
  const day = await page.evaluate(() => new Date('2026-12-21T09:15:00.000Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))
  check('a comment pin: page, who, when, the comment, its answer, open', JSON.stringify(row('c1')) === JSON.stringify({ id: 'c1', page: '1', who: 'Ben', date: day, mark: 'Comment', comment: 'Can the title say what a mark is?', answers: ["Ana: Good idea. I'll add a line under it."], state: 'Open', goes: true }), row('c1'))
  check('a mark with a comment: named after who commented; resolved', row('b1').who === 'Ben' && row('b1').mark === 'Rectangle' && row('h1').mark === 'Highlight “Thursday at 10:30”' && row('h1').state === 'Resolved', [row('b1'), row('h1')])
  check('a text change: what to change, no comment, no state', row('r1').mark === 'Replacement “recieve” → “receive”' && row('r1').comment === 'No comment' && row('r1').state === '–' && row('s1').mark === 'Strikeout “days”', [row('r1'), row('s1')])
  check('Copy, Print, Save as CSV and a close button', ['close:', 'copy:Copy', 'print:Print', 'csv:Save as CSV'].every((b) => s.buttons.some((x) => x.startsWith(b))), s.buttons)

  // While it is open, nothing happens behind it
  await page.keyboard.press('Escape'); await wait(300)
  await run(`(p) => p.selectAnnotation('c1')`)
  await page.click('.pdfpv-comments [data-action="summary"]'); await wait(400)
  await page.keyboard.press('n'); await wait(300)
  await page.keyboard.press('Delete'); await wait(300)
  check('N and Delete in the window change nothing behind it', (await selected()) === 'c1' && (await run(`(p) => Boolean(p.getAnnotation('c1'))`)), await selected())
  await page.keyboard.press('Escape'); await wait(300)
  s = { dialog: await dialog(), sel: await selected(), focus: await page.evaluate(() => document.activeElement?.dataset.action ?? document.activeElement?.className) }
  check('Esc closes it; the selection stays; the focus is back on the Summary button', !s.dialog && s.sel === 'c1' && s.focus === 'summary', s)

  // It follows changes
  await page.click('.pdfpv-comments [data-action="summary"]'); await wait(400)
  await run(`(p) => p.resolve('c5')`); await wait(300)
  s = await dialog()
  check('it follows changes while open', s.sub.endsWith('6 comments: 3 open, 3 resolved. 2 text changes.') && s.rows.find((r) => r.id === 'c5').state === 'Resolved', s.sub)
  await run(`(p) => p.reopen('c5')`); await wait(200)

  // Copy
  await page.click('[data-summary="copy"]'); await wait(400)
  s = {
    button: await page.$eval('[data-summary="copy"]', (b) => b.textContent.trim()),
    // Windows' clipboard turns each \n into \r\n
    text: (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'),
    types: await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((item) => item.types)),
  }
  check('Copy: the button says "Copied"', s.button === 'Copied', s.button)
  check('... the text, for an email or a chat', s.text.startsWith('Review summary: Sample Proof\n6 comments: 4 open, 2 resolved. 2 text changes.') && s.text.includes('Page 2, Ben: Replacement “recieve” → “receive”'), s.text.slice(0, 200))
  check('... and a table, for an email, Word or Google Docs', s.types.includes('text/html') && s.types.includes('text/plain'), s.types)
  await page.evaluate(() => {
    navigator.clipboard.write = () => Promise.reject(new Error('Not allowed'))
    navigator.clipboard.writeText = () => Promise.reject(new Error('Not allowed'))
    document.execCommand = () => false
  })
  await wait(2200) // "Copied" goes away
  await page.click('[data-summary="copy"]'); await wait(400)
  check('copying not allowed: the button says so', (await page.$eval('[data-summary="copy"]', (b) => b.textContent.trim())) === "Couldn't copy")

  // Print: only the summary, in a hidden frame
  await page.evaluate(() => {
    window.__frames = []
    new MutationObserver((changes) => {
      for (const c of changes) for (const n of c.addedNodes) if (n.tagName === 'IFRAME') window.__frames.push({ title: n.contentDocument?.title, text: n.contentDocument?.body?.textContent.replace(/\s+/g, ' ') ?? '', hidden: getComputedStyle(n).visibility === 'hidden' || n.offsetWidth === 0 })
    }).observe(document.body, { childList: true })
  })
  await page.click('[data-summary="print"]'); await wait(1500)
  s = { frames: await page.evaluate(() => window.__frames), left: await page.$$eval('iframe.pdfpv-print-frame', (f) => f.length) }
  check('Print: a hidden frame with only the summary, named after the PDF', s.frames.length === 1 && s.frames[0].title === 'Sample Proof review' && s.frames[0].hidden &&
    s.frames[0].text.includes('Review summary') && s.frames[0].text.includes('This box is too small to draw in.'), s.frames)
  check('... removed afterwards', s.left === 0, s.left)

  // Save as CSV
  await page.evaluate(() => {
    window.__downloads = []
    const make = URL.createObjectURL
    URL.createObjectURL = (blob) => { window.__blob = blob; return make.call(URL, blob) }
    HTMLAnchorElement.prototype.click = function () { window.__downloads.push({ name: this.download, href: this.href }) }
  })
  await page.click('[data-summary="csv"]'); await wait(400)
  s = await page.evaluate(async () => ({ downloads: window.__downloads, type: window.__blob?.type, text: await window.__blob?.text(),
    // .text() drops the BOM (the 3 bytes that tell Excel it is UTF-8): read the bytes
    first: [...new Uint8Array((await window.__blob?.arrayBuffer()) ?? new ArrayBuffer(0)).slice(0, 3)] }))
  check('Save as CSV: "Sample Proof review.csv"', s.downloads.length === 1 && s.downloads[0].name === 'Sample Proof review.csv' && s.type === 'text/csv;charset=utf-8', s)
  check('... it starts with the BOM, so Excel reads it as UTF-8', s.first?.join() === '239,187,191', s.first)
  check('... with a header and a line per row', s.text?.startsWith('"Page","Who","Date","Mark","Comment","Answers","State","Resolved by"\r\n"1","Ben",') && s.text.split('\r\n').length === 10, s.text?.slice(0, 160))

  // A row goes to its mark
  await page.click('tr[data-row-id="r1"] .pdfpv-summary__mark button'); await wait(900)
  s = { dialog: await dialog(), sel: await selected(), page: await page.evaluate(`${P}.state.currentPage`) }
  check('a click on a row: the window closes, the pages go to that mark, selected', !s.dialog && s.sel === 'r1' && s.page === 2, s)

  await run(`async (p) => { await p.clearAnnotations(); p.selectAnnotation(null) }`); await wait(300)
  check('nothing to list: the Summary button is off', (await panel()).summary?.off === true, (await panel()).summary)
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== Props, building blocks, headless =====================
{
  const page = await open('/')
  await page.evaluate(async () => {
    document.querySelector('#app').__vue_app__.unmount()
    const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
    window.vue = await import(vueUrl)
    window.lib = await import(`${window.__SRC}index.js`)
    window.__mount = (component) => {
      if (window.__app) window.__app.unmount()
      document.querySelector('#host')?.remove()
      const host = document.createElement('div')
      host.id = 'host'
      host.style.cssText = 'height: 800px; display: flex; flex-direction: column'
      document.body.append(host)
      window.__app = window.vue.createApp(component)
      window.__app.mount(host)
    }
  })
  await page.evaluate(`window.__review = () => ${REVIEW}`)
  page.problems.length = 0
  const loaded = () => page.waitForSelector('#host .pdfpv-page[data-page-number="1"] canvas').then(() => wait(700))
  const panel = () => page.evaluate(`(${PANEL})('#host')`)
  const dialog = () => page.evaluate(`(${DIALOG})()`)
  const viewer = (props) => page.evaluate((props) => window.__mount({
    setup() {
      const v = window.vue.ref(null)
      window.__v = v
      return () => window.vue.h(window.lib.PdfAnnotatorViewer, { ref: v, src: '/sample.pdf', annotations: window.__review(), ...props })
    },
  }), props)
  const V = `window.__v.value.instance`

  await viewer({ commentArrows: false, summary: false }); await loaded()
  s = await panel()
  check(':comment-arrows="false" :summary="false": no arrows, no Summary button', s.arrows.every((a) => !a) && !s.summary, s)
  await focusPages(page, '#host'); await page.keyboard.press('n'); await wait(500)
  check('... and N does nothing', (await page.evaluate(`${V}.state.selectedId`)) === null)

  await viewer({ theme: 'dark' }); await loaded()
  await page.click('#host .pdfpv-comments [data-action="summary"]'); await wait(400)
  s = await dialog()
  check('no title prop: the summary is named after the file', s?.sub.startsWith('sample.pdf, 5 pages.'), s?.sub)
  const dark = s?.background.match(/\d+/g).slice(0, 3).map(Number) ?? [255, 255, 255]
  check('in the dark theme, the window is dark', dark.every((c) => c < 80), s?.background)
  await page.evaluate(() => {
    window.__downloads = []
    HTMLAnchorElement.prototype.click = function () { window.__downloads.push(this.download) }
  })
  await page.click('[data-summary="csv"]'); await wait(300)
  check('... and so is the file: "sample review.csv"', JSON.stringify(await page.evaluate(() => window.__downloads)) === '["sample review.csv"]', await page.evaluate(() => window.__downloads))
  await page.keyboard.press('Escape'); await wait(200)

  // Building blocks: <PdfComments> next to <PdfPages>
  const blocks = (commentsProps = {}) => page.evaluate((commentsProps) => window.__mount({
    setup() {
      const { h } = window.vue
      window.__a = window.lib.provideAnnotator(window.lib.createPdfAnnotator({ src: '/sample.pdf', annotations: window.__review() }))
      return () => h('div', { style: 'display: flex; height: 800px' }, [h(window.lib.PdfPages, { style: 'flex: 1' }), h(window.lib.PdfComments, { style: 'width: 320px', ...commentsProps })])
    },
  }), commentsProps)
  await blocks(); await loaded()
  s = await panel()
  check('<PdfComments>: the arrows and the Summary button too', s.arrows.every((a) => a && !a.off) && s.summary?.text === 'Summary', s)
  await page.click('#host [data-comment-step="next"]'); await wait(700)
  check('... the arrows go to the comment', (await page.evaluate('window.__a.state.selectedId')) === 'c1')
  await page.focus('#host [data-comment-step="next"]'); await page.keyboard.press('n'); await wait(800)
  s = { sel: await page.evaluate('window.__a.state.selectedId'), page: await page.evaluate('window.__a.state.currentPage') }
  check('... N inside the panel goes to the next one, and the pages follow', s.sel === 'b1' && s.page === 3, s)
  await focusPages(page, '#host'); await page.keyboard.press('n'); await wait(700)
  check('... N on the pages too', (await page.evaluate('window.__a.state.selectedId')) === 'e1')
  await page.focus('#host [data-comment-step="next"]'); await page.keyboard.press('Delete'); await wait(300)
  check('... Delete inside the panel deletes nothing', await page.evaluate("Boolean(window.__a.getAnnotation('e1'))"))
  await page.click('#host .pdfpv-comments [data-action="summary"]'); await wait(400)
  s = await dialog()
  check('... the summary opens, named after the file', s?.title === 'Review summary' && s.sub.startsWith('sample.pdf, 5 pages. 6 comments') && s.rows.length === 8, s?.sub)
  await page.keyboard.press('Escape'); await wait(200)

  await blocks({ commentArrows: false }); await loaded()
  s = await panel()
  check('<PdfComments :comment-arrows="false">: no arrows', s.arrows.every((a) => !a) && s.summary, s)
  await focusPages(page, '#host'); await page.keyboard.press('n'); await wait(500)
  check('... and N on the pages does nothing', (await page.evaluate('window.__a.state.selectedId')) === null)

  // <PdfReviewSummary> on its own, with v-model:open
  await page.evaluate(() => window.__mount({
    setup() {
      const { h, ref } = window.vue
      window.__a = window.lib.provideAnnotator(window.lib.createPdfAnnotator({ src: '/sample.pdf', annotations: window.__review() }))
      const open = ref(true)
      window.__open = open
      return () => h('div', { style: 'height: 800px; display: flex' }, [
        h(window.lib.PdfPages, { style: 'flex: 1' }),
        h(window.lib.PdfReviewSummary, { open: open.value, 'onUpdate:open': (v) => (open.value = v), title: 'My review' }),
      ])
    },
  })); await loaded()
  s = await dialog()
  check('<PdfReviewSummary :open>: the window, with its title', s?.sub.startsWith('My review, 5 pages.') && s.rows.length === 8, s?.sub)
  await page.click('[data-summary="close"]'); await wait(300)
  check('... × closes it and v-model:open follows', !(await dialog()) && (await page.evaluate('window.__open.value')) === false)
  await page.evaluate('window.__open.value = true'); await wait(300)
  check('... open again from code', Boolean(await dialog()))
  await page.click('tr[data-row-id="b1"]'); await wait(900)
  s = { dialog: await dialog(), sel: await page.evaluate('window.__a.state.selectedId'), page: await page.evaluate('window.__a.state.currentPage'), open: await page.evaluate('window.__open.value') }
  check('... a click anywhere on a row goes to the mark', !s.dialog && s.sel === 'b1' && s.page === 3 && s.open === false, s)

  // Headless: mountPages() and the methods
  await page.evaluate(() => {
    window.__app?.unmount(); window.__app = null
    document.querySelector('#host')?.remove()
    const host = document.createElement('div')
    host.id = 'host'
    host.style.cssText = 'height: 800px; overflow: auto'
    document.body.append(host)
    window.__a = window.lib.createPdfAnnotator({ src: '/sample.pdf', annotations: window.__review() })
    window.lib.mountPages(window.__a, { container: host })
  }); await loaded()
  await focusPages(page, '#host'); await page.keyboard.press('n'); await wait(500)
  check('headless, no Comments panel: N does nothing', (await page.evaluate('window.__a.state.selectedId')) === null)
  s = await page.evaluate(async () => {
    const a = window.__a
    const first = await a.nextOpenComment()
    const second = await a.nextOpenComment()
    await new Promise((r) => setTimeout(r, 500))
    const r = a.getAnnotationRect('b1')
    const box = document.querySelector('#host .pdfpv-scroll').getBoundingClientRect()
    return { first: first?.id, second: second?.id, page: a.state.currentPage, shown: Boolean(r && r.top >= box.top && r.bottom <= box.bottom), open: a.state.openComments, title: a.getReviewSummary().title }
  })
  check('nextOpenComment(): the next one, and the pages show it', s.first === 'c1' && s.second === 'b1' && s.page === 3 && s.shown, s)
  check('state.openComments; getReviewSummary() named after the file', s.open === 4 && s.title === 'sample.pdf', s)

  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

await browser.close()
process.exit(failures ? 1 : 0)
