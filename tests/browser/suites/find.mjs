// Find in the PDF: a Find button and Ctrl+F open a bar; the words found are marked on the
// pages (the current one with a ring) and on the strip next to the scrollbar; a click on a
// found word offers the text menu. The full viewer has it; <PdfFindBar> for building blocks;
// find() and friends for everyone (mountPages() and renderPage() draw the found words).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASE, FILES, LOCKED_PDF, ROOT, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

async function open(path, viewport) {
  const page = await browser.newPage()
  if (viewport) await page.setViewport(viewport)
  page.problems = []
  // (PDF.js remarks on the hand-made PDFs below start with "Warning:".)
  page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404') && !m.text().startsWith('Warning: ')) page.problems.push(m.text()) })
  page.on('pageerror', (e) => page.problems.push(`[pageerror] ${e.message}`))
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle0' })
  await wait(600)
  return page
}

// ----- Hand-made PDFs (one Letter page, Helvetica) -----
const pdfWith = (stream) => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj\n4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`, 'latin1')
const SIDEWAYS = pdfWith('BT /F1 14 Tf 0 1 -1 0 300 200 Tm (Placeholder text so you can read sideways) Tj ET')
const NO_TEXT = pdfWith('0.2 0.4 0.8 rg 100 100 300 400 re f')
const MANY = pdfWith(`BT /F1 9 Tf 10 TL 30 770 Td\n${Array.from({ length: 75 }, () => `(${'ab '.repeat(40)}) '`).join('\n')}\nET`) // 3,000 times "ab"
const SAMPLE = readFileSync(join(ROOT, 'public', 'sample.pdf'), 'latin1')
const turned = (degrees) => Buffer.from(SAMPLE.replace(/\/Type\s*\/Page(?!s)/g, (m) => `${m} /Rotate ${degrees}`), 'latin1')
/** In the page: bytes from base64 (a PDF made here). */
const BYTES = (buffer) => `Uint8Array.from(atob('${buffer.toString('base64')}'), (c) => c.charCodeAt(0))`

// ----- What is on screen (run in the page) -----
/** The find bar in `root`: what it shows. */
const BAR = `(root) => {
  const bar = (root ? document.querySelector(root) : document).querySelector('.pdfpv-findbar')
  if (!bar) return null
  const q = (sel) => bar.querySelector(sel)
  const b = bar.getBoundingClientRect()
  return {
    value: q('.pdfpv-findbar__input')?.value, count: q('.pdfpv-findbar__count')?.textContent.trim(),
    none: Boolean(q('.pdfpv-findbar__count.is-none')), note: q('.pdfpv-findbar__note')?.textContent.replace(/\\s+/g, ' ').trim() ?? null,
    prevOff: q('[data-find="previous"]')?.disabled, nextOff: q('[data-find="next"]')?.disabled,
    focused: document.activeElement === q('.pdfpv-findbar__input'),
    selected: document.activeElement === q('.pdfpv-findbar__input') ? [q('.pdfpv-findbar__input').selectionStart, q('.pdfpv-findbar__input').selectionEnd] : null,
    matchCase: q('[data-find="match-case"]')?.checked, wholeWords: q('[data-find="whole-words"]')?.checked,
    box: { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom },
  }
}`
/** The found words drawn in `root`, one entry per box. */
const HITS = `(root) => [...(root ? document.querySelector(root) : document).querySelectorAll('.pdfpv-find-hit')].map((e) => {
  const b = e.getBoundingClientRect()
  const area = e.closest('.pdfpv-scroll, .pdfpv-single, .pdfpv-root')?.getBoundingClientRect()
  const layer = e.closest('.pdfpv-page').getBoundingClientRect()
  const style = getComputedStyle(e)
  return {
    index: Number(e.dataset.findIndex), page: Number(e.closest('.pdfpv-page').dataset.pageNumber), current: e.classList.contains('is-current'),
    box: { x: b.x, y: b.y, w: b.width, h: b.height }, part: { x: (b.x - layer.x) / layer.width, y: (b.y - layer.y) / layer.height, w: b.width / layer.width, h: b.height / layer.height },
    visible: !area || (b.top >= area.top - 1 && b.bottom <= area.bottom + 1 && b.left >= area.left - 1 && b.right <= area.right + 1),
    color: style.getPropertyValue('--pdfpv-find-color').trim(), shadow: style.boxShadow, bg: style.backgroundColor, events: style.pointerEvents,
  }
})`
/** The text layer's box of the nth `word` on page n (only while a text tool is on). */
const WORD_BOX = `(n, word, nth = 0) => {
  const layer = document.querySelector('.pdfpv-page[data-page-number="' + n + '"] .pdfpv-text-layer')
  if (!layer) return null
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
  let k = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (let at = node.data.indexOf(word); at >= 0; at = node.data.indexOf(word, at + 1)) {
      if (k++ !== nth) continue
      const r = document.createRange(); r.setStart(node, at); r.setEnd(node, at + word.length)
      const b = r.getBoundingClientRect()
      return { x: b.x, y: b.y, w: b.width, h: b.height }
    }
  }
  return null
}`
/** The strip in `root`: is it showing found words, its found lines, and how visible the mark lines are. */
const STRIP = `(root) => {
  const strip = (root ? document.querySelector(root) : document).querySelector('.pdfpv-scrollmarks')
  if (!strip) return null
  const box = strip.getBoundingClientRect()
  return {
    finding: strip.classList.contains('is-finding'), h: box.height,
    found: [...strip.querySelectorAll('.pdfpv-scrollmarks__found')].map((t) => { const r = t.getBoundingClientRect(); return { index: Number(t.dataset.findIndex), y: (r.top + r.height / 2 - box.top) / box.height, current: t.classList.contains('is-current'), tab: t.tabIndex, x: r.x + r.width / 2, sy: r.y + r.height / 2 } }),
    marks: [...strip.querySelectorAll('.pdfpv-scrollmarks__mark')].map((m) => Number(getComputedStyle(m).opacity)),
  }
}`
/** Where a found word is in its scrolling pages (0 to 1 of the scroll height). */
const HIT_PLACE = `(index, root) => {
  const e = (root ? document.querySelector(root) : document).querySelector('.pdfpv-find-hit[data-find-index="' + index + '"]')
  const area = e.closest('.pdfpv-scroll'); const a = area.getBoundingClientRect(), b = e.getBoundingClientRect()
  return (b.top + b.height / 2 - a.top + area.scrollTop) / area.scrollHeight
}`
/** Press Ctrl+F on an element (a synthetic key): was it taken (default prevented)? */
const CTRL_F = `(selector) => {
  const target = document.querySelector(selector) ?? document.body
  target.focus?.()
  const event = new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event.defaultPrevented
}`
const near = (a, b, tolerance = 1.5) => Boolean(a && b) && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= tolerance)
const ctrl = async (page, key) => { await page.keyboard.down('Control'); await page.keyboard.press(key); await page.keyboard.up('Control') }

// ===================== The full viewer =====================
{
  const page = await open('/')
  const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
  const run = (fn, ...args) => page.evaluate(`(${fn})(${P}, ...${JSON.stringify(args)})`)
  const bar = () => page.evaluate(`(${BAR})()`)
  const hits = () => page.evaluate(`(${HITS})()`)
  const strip = () => page.evaluate(`(${STRIP})()`)
  const current = async () => (await hits()).find((h) => h.current)
  const done = async () => { await wait(350); await page.waitForFunction(`!(${P}).state.find.searching`, { timeout: 30000 }); await wait(300) }
  /** Type into the open bar (replacing what is there), then wait for the search. */
  const search = async (word) => {
    await page.focus('.pdfpv-findbar__input')
    await ctrl(page, 'a')
    if (word) await page.keyboard.type(word)
    else await page.keyboard.press('Backspace')
    await done()
  }
  await run(async (p) => {
    window.__findLog = []
    p.on('find-change', (info, meta) => window.__findLog.push({ ...info, result: info.result && { index: info.result.index, pageNumber: info.result.pageNumber }, source: meta.source }))
    await p.clearAnnotations(); p.clearHistory(); p.setTool('select'); p.setZoom('fit-width')
    await p.addAnnotation({ id: 'r1', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.6, width: 0.3, height: 0.1 } })
    await p.addAnnotation({ id: 'hl5', type: 'highlight', pageNumber: 5, geometry: { rects: [{ x: 0.1, y: 0.5, width: 0.4, height: 0.02 }] } })
    p.clearHistory(); p.selectAnnotation(null); p.goToPage(1)
  })
  await wait(700)
  const findLog = () => page.evaluate(() => window.__findLog)

  // ----- The button -----
  s = await page.evaluate(() => {
    const b = document.querySelector('.pdfpv-toolbar [data-action="find"]')
    const layout = document.querySelector('.pdfpv-toolbar__layout')
    return b && { title: b.title, label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'), end: Boolean(b.closest('.pdfpv-toolbar__area--end')), beforeLayout: Boolean(b.compareDocumentPosition(layout) & Node.DOCUMENT_POSITION_FOLLOWING) }
  })
  check('a Find button on the right of the toolbar, before the page layout; its name tells the key', s?.end && s.beforeLayout && s.label === 'Find' && /Ctrl\+F/.test(s.title) && s.pressed === 'false', s)
  check('no find bar until it is opened', !(await page.$('.pdfpv-findbar')))

  await page.click('[data-action="find"]'); await wait(300)
  s = await bar()
  check('the button opens the bar, ready to type, with nothing counted yet', s?.focused && s.value === '' && s.count === '' && s.matchCase === false && s.wholeWords === false, s)
  check('… and shows it is pressed', (await page.$eval('[data-action="find"]', (b) => b.getAttribute('aria-pressed'))) === 'true')
  s = await page.evaluate(() => ({ bar: document.querySelector('.pdfpv-findbar').getBoundingClientRect().toJSON(), strip: document.querySelector('.pdfpv-scrollmarks').getBoundingClientRect().left, center: document.querySelector('.pdfpv__center').getBoundingClientRect().toJSON() }))
  check('the bar floats at the top right of the pages, just left of the strip', s.bar.right <= s.strip - 4 && s.bar.right >= s.strip - 40 && s.bar.top - s.center.top < 24 && s.bar.left > s.center.left, s)

  // ----- Typing finds -----
  await page.keyboard.type('chapter'); await done()
  s = { bar: await bar(), state: await run((p) => ({ ...p.state.find })), cur: await current() }
  check('typing finds: "1 of 2" for Chapter 1 and Chapter 2 (upper and lower case alike)', s.bar.count === '1 of 2' && s.state.total === 2 && s.state.current === 0 && s.state.query === 'chapter' && !s.bar.none, s)
  check('… the first is on page 2, and the pages scrolled to it', s.cur?.page === 2 && s.cur.visible, s.cur)
  s = await hits()
  check('every found word is marked on its page; only the current one has the ring', s.length === 2 && s.filter((h) => h.current).length === 1 && /rgb\(18, 105, 95\)/.test(s.find((h) => h.current).shadow) && s.find((h) => !h.current).shadow === 'none', s)
  check('… in the theme colour (teal), and clicks pass through them', s.every((h) => h.color === '#12695f' && h.bg !== 'rgba(0, 0, 0, 0)' && h.events === 'none'), s)

  await page.keyboard.press('Enter'); await wait(700)
  s = { bar: await bar(), cur: await current(), page: await run((p) => p.state.currentPage) }
  check('Enter: the next one, "2 of 2", on page 4 (shown)', s.bar.count === '2 of 2' && s.cur?.page === 4 && s.cur.visible && s.page === 4, s)
  await page.keyboard.press('Enter'); await wait(700)
  check('… after the last comes the first again', (await bar()).count === '1 of 2' && (await current())?.page === 2)
  await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift'); await wait(700)
  check('Shift+Enter: the one before (round to the last)', (await bar()).count === '2 of 2' && (await current())?.page === 4)
  await page.click('[data-find="next"]'); await wait(700)
  s = (await bar()).count
  await page.click('[data-find="previous"]'); await wait(700)
  check('the arrows do the same', s === '1 of 2' && (await bar()).count === '2 of 2', s)
  s = (await findLog()).at(-1)
  check('find-change tells the count, the current one and its page; the source is "user"', s?.query === 'chapter' && s.total === 2 && s.current === 1 && s.result?.pageNumber === 4 && s.source === 'user' && s.open === true, s)

  // ----- Exactly on the words -----
  await run((p) => p.setTool('text-select')); await wait(900)
  s = { hit: (await current())?.box, word: await page.evaluate(`(${WORD_BOX})(4, 'Chapter')`), during: (await hits()).length }
  check('a found word is marked exactly where the text layer has it (within 1.5 px)', near(s.hit, s.word), s)
  check('… and the marks stay while the Select text tool is on', s.during === 2, s)
  await run((p) => p.setTool('select')); await wait(300)

  // ----- Scrolling only when needed; the first from the page being read -----
  await search('zoom')
  s = { state: await run((p) => ({ ...p.state.find, page: p.state.currentPage })), cur: await current() }
  check('a new search starts at the page being read (page 4), not at page 1', s.state.total === 50 && s.state.current === 30 && s.cur?.page === 4 && s.cur.visible, s)
  const top = await page.$eval('.pdfpv-scroll', (e) => e.scrollTop)
  await page.keyboard.press('Enter'); await wait(600)
  s = { top, after: await page.$eval('.pdfpv-scroll', (e) => e.scrollTop), cur: await current() }
  check('the next match is already in view: the pages do not move', s.top === s.after && s.cur.index === 31 && s.cur.visible, s)

  // ----- Options and special searches -----
  await search('chapter')
  const counted = (await bar()).count // (from the page being read: 1 or 2 of 2)
  await page.click('[data-find="match-case"]'); await done()
  s = await bar()
  check('Match case: "chapter" is not "Chapter": "No matches" in red, the arrows off', s.count === 'No matches' && s.none && s.prevOff && s.nextOff && s.matchCase && (await hits()).length === 0, s)
  await page.click('[data-find="match-case"]'); await done()
  check('… off again: found again, from the same page', / of 2$/.test(counted) && (await bar()).count === counted, { counted, now: (await bar()).count })
  await search('Basic')
  s = (await bar()).count
  await page.click('[data-find="whole-words"]'); await done()
  check('Whole words: "Basic" is inside "Basics", so not found as a word', s === '1 of 1' && (await bar()).count === 'No matches', { s, now: await bar() })
  await page.click('[data-find="whole-words"]'); await done()
  await search('scroll. Placeholder')
  s = await hits()
  const byIndex = Object.groupBy(s, (h) => h.index)
  check('a search over a line break: found (9 per page), marked on both lines', (await bar()).count.endsWith('of 45') && Object.values(byIndex).some((boxes) => boxes.length === 2 && Math.abs(boxes[0].box.y - boxes[1].box.y) > 5), (await bar()).count)
  await search('1.1:')
  check('a dot or a colon is just that character', (await bar()).count === '1 of 1' && (await current())?.page === 3)
  await run((p) => p.find('Appendix')); await done()
  s = await bar()
  check('find() from your code while the bar is open: the bar shows those words and counts them', s.value === 'Appendix' && s.count === '1 of 1', s)

  // ----- The strip -----
  await search('Chapter')
  s = { strip: await strip(), places: [await page.evaluate(`(${HIT_PLACE})(0)`), await page.evaluate(`(${HIT_PLACE})(1)`)] }
  check('the strip shows a line for each found word, at its place (within 3 px)', s.strip.finding && s.strip.found.length === 2 && s.strip.found.every((f, i) => Math.abs(f.y - s.places[i]) * s.strip.h < 3), s)
  check('… the current one with a ring; out of the Tab order', s.strip.found.filter((f) => f.current).length === 1 && s.strip.found.every((f) => f.tab === -1), s.strip.found)
  check('… and the mark lines fade meanwhile', s.strip.marks.length === 2 && s.strip.marks.every((o) => o < 0.5), s.strip.marks)
  const other = s.strip.found.find((f) => !f.current)
  await page.mouse.move(other.x, other.sy); await wait(300)
  s = await page.evaluate(() => document.querySelector('.pdfpv-scrollmarks__tip')?.textContent.replace(/\s+/g, ' ').trim() ?? null)
  check('pointing at a found line: its page and the words around it', /Page [24]/.test(s ?? '') && /Chapter [12]:/.test(s ?? ''), s)
  await page.mouse.click(other.x, other.sy); await wait(800)
  s = { state: await run((p) => p.state.find.current), cur: await current() }
  check('a click on a found line goes to that word', s.state === other.index && s.cur?.index === other.index && s.cur.visible, s)
  await page.mouse.move(5, 5)

  // ----- A click on a found word -----
  await search('Details')
  let hit = await current()
  await page.mouse.click(hit.box.x + hit.box.w / 2, hit.box.y + hit.box.h / 2); await wait(400)
  check('a click on a found word (Select tool) opens the usual text menu', Boolean(await page.$('.pdfpv-selmenu [data-text-action="highlight"]')))
  await page.click('.pdfpv-selmenu [data-text-action="highlight"]'); await wait(400)
  s = await run((p) => p.state.annotations.filter((a) => a.type === 'highlight' && a.pageNumber === 3).map((a) => ({ quote: a.content.quote, rect: { ...a.geometry.rects[0] } })))
  check('… Highlight marks exactly that word', s.length === 1 && s[0].quote === 'Details' && Math.abs(s[0].rect.x - hit.part.x) < 0.003 && Math.abs(s[0].rect.width - hit.part.w) < 0.003, { s, hit: hit.part })
  await run((p) => p.undo())
  await run((p, part) => p.addAnnotation({ id: 'cover', type: 'rectangle', pageNumber: 3, geometry: { x: part.x - 0.02, y: part.y - 0.02, width: part.w + 0.04, height: part.h + 0.04 } }), hit.part); await wait(300)
  await page.mouse.click(hit.box.x + hit.box.w / 2, hit.box.y + hit.box.h / 2); await wait(400)
  s = { selected: await run((p) => p.state.selectedId), menu: Boolean(await page.$('.pdfpv-selmenu [data-text-action="highlight"]')) }
  check('… where a mark lies on the found word, the click selects the mark, as before', s.selected === 'cover' && !s.menu, s)
  await run((p) => { p.deleteAnnotation('cover'); p.clearHistory() })
  await search('zoom')
  await run((p) => p.setReadOnly(true)); await wait(200)
  hit = (await hits()).find((h) => !h.current && h.visible)
  await page.mouse.click(hit.box.x + hit.box.w / 2, hit.box.y + hit.box.h / 2); await wait(400)
  s = { current: await run((p) => p.state.find.current), menu: Boolean(await page.$('.pdfpv-selmenu [data-text-action]')) }
  check('read-only: a click on a found word makes it the current one, without a menu', s.current === hit.index && !s.menu, s)
  await run((p) => { p.setReadOnly(false); p.setTool('rectangle') }); await wait(200)
  hit = await current()
  await page.mouse.move(hit.box.x - 10, hit.box.y - 10); await page.mouse.down(); await page.mouse.move(hit.box.x + hit.box.w + 10, hit.box.y + hit.box.h + 10, { steps: 6 }); await page.mouse.up(); await wait(400)
  s = await run((p) => p.state.annotations.filter((a) => a.type === 'rectangle').length)
  check('a drawing tool draws over found words as usual', s === 2, s)
  await run((p) => { p.undo(); p.setTool('select') }); await wait(200)

  // ----- Zoom, layouts, theme -----
  const before = (await current()).part
  await run((p) => p.setZoom(2)); await wait(900)
  s = { before, after: (await current())?.part }
  check('zoom: the marks stay on their words', s.after && Math.abs(s.before.x - s.after.x) < 0.002 && Math.abs(s.before.y - s.after.y) < 0.002 && Math.abs(s.before.w - s.after.w) < 0.002, s)
  await run((p) => { p.setZoom('fit-width'); p.setLayoutMode('single'); p.goToPage(1) }); await wait(900)
  await search('Chapter')
  s = { page: await run((p) => p.state.currentPage), cur: await current() }
  await page.keyboard.press('Enter'); await wait(900)
  s.next = { page: await run((p) => p.state.currentPage), cur: await current() }
  check('one page at a time: the page changes to show the next match', s.page === 2 && s.cur?.visible && s.next.page === 4 && s.next.cur?.page === 4 && s.next.cur.visible, s)
  await run((p) => p.setLayoutMode('continuous-facing')); await wait(900)
  check('two pages side by side: marked too', (await hits()).length === 2)
  await run((p) => p.setLayoutMode('continuous')); await wait(700)
  await page.evaluate(() => (document.querySelector('.pdfpv[data-theme]').dataset.theme = 'dark')); await wait(200)
  s = await current()
  check('dark theme: the marks take its colour', s?.color === '#5cbfb1' && /rgb\(92, 191, 177\)/.test(s.shadow), s)
  await page.evaluate(() => (document.querySelector('.pdfpv[data-theme]').dataset.theme = 'light'))

  // ----- Keys -----
  await run((p) => p.selectAnnotation('r1'))
  await page.focus('.pdfpv-findbar__input')
  await page.keyboard.press('Delete'); await page.keyboard.press('Backspace'); await done()
  s = { r1: await run((p) => Boolean(p.getAnnotation('r1'))), value: (await bar()).value }
  check('Delete and Backspace in the bar edit the words, never the selected mark', s.r1 && s.value === 'Chapte', s)
  s = await page.evaluate(`(() => { const p = ${P}; const before = p.state.find.current; document.querySelector('.pdfpv-findbar__input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })); return { before, after: p.state.find.current } })()`)
  check('Enter while an input method is still composing (Japanese, Chinese…) is left to it', s.before >= 0 && s.before === s.after, s)
  await page.keyboard.press('Escape'); await wait(400)
  s = { bar: await bar(), hits: (await hits()).length, state: await run((p) => ({ ...p.state.find, selected: p.state.selectedId })), pressed: await page.$eval('[data-action="find"]', (b) => b.getAttribute('aria-pressed')), strip: await strip() }
  check('Esc closes the bar: the marks go, the strip shows the marks again', !s.bar && s.hits === 0 && s.state.open === false && s.state.query === '' && s.pressed === 'false' && !s.strip.finding && s.strip.marks.every((o) => o === 1), s)
  check('… and the selected mark stays selected', s.state.selected === 'r1', s.state)
  s = await page.evaluate(`(${CTRL_F})('.pdfpv-scroll')`); await done()
  s = { taken: s, bar: await bar() }
  check('Ctrl+F in the viewer opens the bar again, with the last words, selected and searched', s.taken && s.bar?.value === 'Chapte' && s.bar.focused && JSON.stringify(s.bar.selected) === '[0,6]' && / of 2$/.test(s.bar.count), s)
  await page.focus('.pdfpv-scroll')
  s = await page.evaluate(`(${CTRL_F})('.pdfpv-scroll')`)
  check('Ctrl+F with the bar open: back in the bar, the words selected', s && (await bar()).focused)
  s = await page.evaluate(`(${CTRL_F})('#nothing-here')`)
  check('Ctrl+F outside the viewer is left to the browser', s === false, s)
  await page.click('[data-find="close"]'); await wait(300)
  check('× closes it too', !(await bar()) && (await run((p) => p.state.find.open)) === false)

  // ----- Typing fast, another PDF -----
  await page.click('[data-action="find"]'); await wait(200)
  await ctrl(page, 'a'); await page.keyboard.type('Placeholder', { delay: 15 }); await done()
  s = { log: (await findLog()).map((e) => e.query), state: await run((p) => ({ ...p.state.find })) }
  const first = s.log.indexOf('Placeholder')
  check('typing fast: only the finished words are counted, old searches never show up later', s.state.total === 50 && first >= 0 && s.log.slice(first).every((q) => q === 'Placeholder'), s.log.slice(-12))
  await page.evaluate(`(${P}).load(${BYTES(SIDEWAYS)})`); await page.waitForSelector('.pdfpv-page[data-page-number="1"] canvas'); await done()
  s = { bar: await bar(), state: await run((p) => ({ ...p.state.find })) }
  check('another PDF opens while the bar is open: the same words are searched in it', s.state.total === 1 && s.bar?.count === '1 of 1' && s.state.query === 'Placeholder', s)

  // ----- PDFs of other kinds -----
  await page.evaluate(`(${P}).load(${BYTES(NO_TEXT)})`); await page.waitForSelector('.pdfpv-page[data-page-number="1"] canvas'); await done()
  s = { bar: await bar(), state: await run((p) => ({ ...p.state.find })) }
  check('a PDF without any text (a scan): the bar says so, not just "No matches"', s.state.hasText === false && /no text to search/i.test(s.bar?.note ?? '') && s.bar.count === '', s)
  await page.evaluate(`(${P}).load(${BYTES(MANY)})`); await page.waitForSelector('.pdfpv-page[data-page-number="1"] canvas'); await wait(300)
  s = await run(async (p) => { const t = performance.now(); const list = await p.find('ab'); return { n: list.length, ms: Math.round(performance.now() - t) } })
  await wait(500)
  s.drawn = (await hits()).length
  s.count = (await bar()).count
  check('3,000 matches on a page: found in under 2 seconds, all marked', s.n === 3000 && s.ms < 2000 && s.drawn === 3000 && /of 3000$/.test(s.count), s)

  await run((p) => p.closeFind())
  await page.evaluate(`void (${P}).load(${BYTES(readFileSync(LOCKED_PDF))})`); await wait(1200) // (load() resolves only after the password)
  s = await page.$eval('[data-action="find"]', (b) => b.disabled)
  await run((p) => p.submitPassword('secret')); await page.waitForSelector('.pdfpv-page[data-page-number="1"] canvas')
  s = { before: s, after: await page.$eval('[data-action="find"]', (b) => b.disabled), found: (await run((p) => p.find('password'))).length }
  check('a PDF with a password: Find waits for it; after the password, it finds', s.before === true && s.after === false && s.found === 2, s)

  await page.evaluate(() => (window.__findLog.length = 0))
  await page.evaluate((url) => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.load(url), `${FILES}/big.pdf`)
  await page.waitForSelector('.pdfpv-page[data-page-number="1"] canvas', { timeout: 30000 })
  await run((p) => p.openFind()); await wait(200)
  await search('Page')
  s = { state: await run((p) => ({ ...p.state.find })), log: (await findLog()).filter((e) => e.query === 'Page') }
  check('a long PDF (100 pages): found on every page, counting up while it reads', s.state.total === 100 && s.log.some((e) => e.searching && e.total > 0 && e.total < 100) && s.log.at(-1).searching === false, { total: s.state.total, log: s.log.map((e) => [e.searching, e.total]).slice(0, 8) })
  await search('Page 7')
  s = (await bar()).count
  await page.click('[data-find="whole-words"]'); await done()
  check('… "Page 7" is in 7 and 70 to 79; as whole words only in page 7', s === '1 of 11' && (await bar()).count === '1 of 1', { s, words: (await bar()).count })
  await page.click('[data-find="whole-words"]')
  await run((p) => p.closeFind())
  await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.load('/sample.pdf')); await wait(1500)

  page.problems = page.problems.filter((t) => !/password/i.test(t))
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== Turned pages and sideways text =====================
{
  const page = await open('/')
  const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
  for (const [name, bytes] of [['Rotate 90', turned(90)], ['Rotate 180', turned(180)], ['Rotate 270', turned(270)], ['sideways text', SIDEWAYS]]) {
    await page.evaluate(`(async () => { const p = ${P}; await p.load(${BYTES(bytes)}); p.setTool('text-select'); p.setZoom('fit-page'); p.goToPage(1) })()`)
    await wait(1300)
    await page.evaluate(`(${P}).find('Placeholder')`); await wait(900)
    s = await page.evaluate(`(() => { const h = [...document.querySelectorAll('.pdfpv-page[data-page-number="1"] .pdfpv-find-hit')].find((e) => e.dataset.findIndex === '0'); const b = h?.getBoundingClientRect(); return { hit: b && { x: b.x, y: b.y, w: b.width, h: b.height }, word: (${WORD_BOX})(1, 'Placeholder') } })()`)
    check(`${name}: the found word is marked where the text layer has it (within 2 px)`, near(s.hit, s.word, 2), s)
  }
  await page.evaluate(`(${P}).setTool('select')`)
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== The prop, the slot and the building blocks (Vue) =====================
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
    window.__viewer = (props, slots) => window.__mount({ render: () => window.vue.h(window.lib.PdfAnnotatorViewer, { ref: 'v', src: '/sample.pdf', ...props }, slots) })
    window.__blocks = (withBar) => window.__mount({
      setup() {
        const { h } = window.vue
        window.__a = window.lib.provideAnnotator(window.lib.createPdfAnnotator({ src: '/sample.pdf' }))
        return () => h('div', { style: 'display: flex; flex-direction: column; height: 800px' }, [h(window.lib.PdfToolbar), withBar ? h(window.lib.PdfFindBar) : null, h(window.lib.PdfPages, { style: 'flex: 1' })])
      },
    })
  })
  page.problems.length = 0
  const loaded = () => page.waitForSelector('#host .pdfpv-page[data-page-number="1"] canvas').then(() => wait(700))

  await page.evaluate(() => window.__viewer({ find: false })); await loaded()
  s = { button: Boolean(await page.$('[data-action="find"]')), taken: await page.evaluate(`(${CTRL_F})('#host .pdfpv-scroll')`) }
  check(':find="false": no Find button, and Ctrl+F is left to the browser', !s.button && !s.taken && !(await page.$('.pdfpv-findbar')), s)

  await page.evaluate(() => window.__viewer({}, { 'find-bar': ({ annotator, state }) => window.vue.h('div', { class: 'my-find' }, `Mine: ${state.find.open} ${typeof annotator.find}`) })); await loaded()
  await page.click('[data-action="find"]'); await wait(300)
  s = await page.evaluate(() => ({ mine: document.querySelector('.pdfpv__findbar .my-find')?.textContent, ours: Boolean(document.querySelector('.pdfpv-findbar')) }))
  check('the #find-bar slot: your own bar in its place, with the annotator and the state', s.mine === 'Mine: true function' && !s.ours, s)

  await page.evaluate(() => window.__blocks(false)); await loaded()
  s = { button: Boolean(await page.$('[data-action="find"]')), taken: await page.evaluate(`(${CTRL_F})('#host .pdfpv-scroll')`) }
  check('building blocks without <PdfFindBar>: no Find button, Ctrl+F left to the browser', !s.button && !s.taken, s)
  await page.evaluate(() => window.__blocks(true)); await loaded()
  check('… with <PdfFindBar>: the toolbar has the button; the bar is hidden until opened', Boolean(await page.$('[data-action="find"]')) && !(await page.$('.pdfpv-findbar')))
  await page.click('[data-action="find"]'); await wait(300)
  await page.keyboard.type('Chapter'); await wait(400); await page.waitForFunction('!window.__a.state.find.searching'); await wait(300)
  s = await page.evaluate(`(() => { const bar = document.querySelector('.pdfpv-findbar'); const pages = document.querySelector('.pdfpv-pages, .pdfpv-root .pdfpv-scroll'); return { count: bar?.querySelector('.pdfpv-findbar__count')?.textContent.trim(), placed: Boolean(bar && bar.compareDocumentPosition(document.querySelector('.pdfpv-scroll')) & Node.DOCUMENT_POSITION_FOLLOWING), floating: bar && getComputedStyle(bar.parentElement).position === 'absolute', hits: (${HITS})('#host').length } })()`)
  check('… opened: where you put it (not floating), and <PdfPages> marks the words', s.count === '1 of 2' && s.placed && !s.floating && s.hits === 2, s)
  s = await page.evaluate(`(${CTRL_F})('#host .pdfpv-scroll')`)
  check('… Ctrl+F in the pages works with a bar', s === true)
  await wait(100); await ctrl(page, 'a'); await page.keyboard.type('Basics')
  await page.click('[data-action="find"]'); await wait(600)
  s = await page.evaluate(() => ({ open: window.__a.state.find.open, query: window.__a.state.find.query, hits: document.querySelectorAll('.pdfpv-find-hit').length }))
  check('… closed with the toolbar button right after typing: those words are not searched afterwards', !s.open && s.query === '' && s.hits === 0, s)

  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== mountPages() and renderPage() =====================
{
  const page = await open('/mount.html')
  await page.evaluate(async () => {
    window.annotator.destroy()
    document.querySelector('#pages').remove()
    window.lib = await import(/* @vite-ignore */ `${window.__SRC}index.js`)
    window.mk = (options) => lib.createPdfAnnotator({ src: '/sample.pdf', user: { id: '7', name: 'Ana' }, ...options })
    window.makeBox = (id, width = 460, height = 560) => {
      document.getElementById(id)?.remove()
      const box = document.createElement('div')
      box.id = id
      box.style.cssText = `width: ${width}px; height: ${height}px; margin: 16px; border: 1px solid #999`
      document.body.append(box)
      return box
    }
  })
  page.problems.length = 0
  const loaded = (scope) => page.waitForSelector(`${scope} .pdfpv-page[data-page-number="1"] canvas`).then(() => wait(600))

  await page.evaluate(() => { window.a = mk(); lib.mountPages(a, { container: makeBox('one'), scrollMarks: true }) })
  await loaded('#one')
  s = await page.evaluate(`(${CTRL_F})('#one .pdfpv-scroll')`)
  check('mountPages(): no find bar, so Ctrl+F is left to the browser', s === false, s)
  s = await page.evaluate(async () => (await a.find('Chapter')).map((r) => Object.keys(r).sort().join(',')))
  check('find() gives each match: index, page, the words, the words around, its boxes, which way it runs, its place', s.length === 2 && s.every((k) => k === 'after,before,index,pageNumber,position,rects,rotation,text'), s)
  s = await page.evaluate(() => { const [r] = a.getFindResults(); const copy = JSON.parse(JSON.stringify(r)); r.rects[0].x = 9; r.text = 'x'; return { r: copy, again: a.getFindResults()[0] } })
  check('… page 2, "Chapter", "1: Basics" after it; copies you may change', s.r.pageNumber === 2 && s.r.text === 'Chapter' && s.r.before === '' && s.r.after.startsWith(' 1: Basics') && s.r.rotation === 0 && s.r.rects.length === 1 && s.again.text === 'Chapter' && s.again.rects[0].x !== 9 && s.r.position > 0.2 && s.r.position < 0.4, s)
  await wait(700)
  s = { hits: await page.evaluate(`(${HITS})('#one')`), strip: await page.evaluate(`(${STRIP})('#one')`) }
  check('the pages mark the found words (the first in view) and the strip shows them', s.hits.length === 2 && s.hits.find((h) => h.current)?.visible && s.strip?.found.length === 2, s)
  await page.evaluate(() => a.findNext()); await wait(900)
  s = (await page.evaluate(`(${HITS})('#one')`)).find((h) => h.current)
  check('findNext(): page 4, scrolled into view', s?.page === 4 && s.visible, s)

  // Two views: the API scrolls the last one made; a found line scrolls its own pages
  await page.evaluate(() => lib.mountPages(a, { container: makeBox('two'), scrollMarks: true })); await loaded('#two')
  await page.evaluate(() => { document.querySelector('#one .pdfpv-scroll').scrollTop = 0; document.querySelector('#two .pdfpv-scroll').scrollTop = 0 })
  await page.evaluate(() => a.goToFindResult(1)); await wait(900)
  s = { one: await page.$eval('#one .pdfpv-scroll', (e) => e.scrollTop), two: (await page.evaluate(`(${HITS})('#two')`)).find((h) => h.current) }
  check('two views: goToFindResult() scrolls the last one made', s.one === 0 && s.two?.page === 4 && s.two.visible, s)
  await page.evaluate(() => (document.querySelector('#two .pdfpv-scroll').scrollTop = 0))
  const line = (await page.evaluate(`(${STRIP})('#one')`)).found.find((f) => f.index === 1)
  await page.mouse.click(line.x, line.sy); await wait(900)
  s = { one: (await page.evaluate(`(${HITS})('#one')`)).find((h) => h.index === 1), two: await page.$eval('#two .pdfpv-scroll', (e) => e.scrollTop) }
  check('… a found line in the first view scrolls the first view', s.one?.visible && s.two === 0, s)
  await page.evaluate(() => a.destroy())

  // renderPage(): the page you choose; find-change tells where the next match is
  await page.evaluate(() => {
    window.b = mk()
    window.one = lib.renderPage(b, { container: makeBox('single', 420, 600), pageNumber: 2 })
    window.told = []
    b.on('find-change', (info) => { told.push(info.result?.pageNumber ?? null); if (info.result && info.result.pageNumber !== 2 && info.result.pageNumber !== window.shown) one.update({ pageNumber: (window.shown = info.result.pageNumber) }) })
  })
  await page.waitForSelector('#single .pdfpv-page[data-page-number="2"] canvas'); await wait(500)
  await page.evaluate(() => b.find('Chapter')); await wait(400)
  s = await page.evaluate(`(${HITS})('#single')`)
  check('renderPage(): the found word on its page is marked', s.length === 1 && s[0].page === 2 && s[0].current, s)
  await page.evaluate(() => b.findNext()); await page.waitForSelector('#single .pdfpv-page[data-page-number="4"] canvas'); await wait(500)
  s = { hits: await page.evaluate(`(${HITS})('#single')`), told: await page.evaluate(() => told) }
  check('… it shows the page you choose; find-change told page 4, and update() showed it', s.told.includes(4) && s.hits.length === 1 && s.hits[0].page === 4 && s.hits[0].current, s)

  // destroy() while a search is running
  s = await page.evaluate(async () => { const c = mk(); await new Promise((r) => c.once('document-loaded', r)); const running = c.find('Placeholder'); c.destroy(); return (await running).length })
  check('destroy() while it searches: the search ends with nothing, quietly', s === 0, s)
  await page.evaluate(() => b.destroy())

  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== A narrow screen =====================
{
  const page = await open('/', { width: 600, height: 900 })
  const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
  await page.evaluate(`(async () => { const p = ${P}; await p.clearAnnotations(); await p.addAnnotation({ id: 'r1', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.2, width: 0.3, height: 0.1 } }); p.selectAnnotation('r1'); p.openFind() })()`)
  await wait(600)
  s = await page.evaluate(() => {
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect().toJSON()
    return { bar: box('.pdfpv-findbar'), style: box('.pdfpv__floatbar .pdfpv-stylebar, .pdfpv__floatbar > *'), center: box('.pdfpv__center') }
  })
  const overlap = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  check('a narrow screen: the bar fits in the pages area', s.bar && s.bar.left >= s.center.left && s.bar.right <= s.center.right, s)
  check('… and does not cover the style bar', s.style && !overlap(s.bar, s.style), s)
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

await browser.close()
if (failures) {
  console.log(`\n${failures} check(s) failed`)
  process.exit(1)
}
