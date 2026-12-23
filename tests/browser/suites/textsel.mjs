// Select text: Highlight / Underline / Strikeout, the menu, code-only tools, slots.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1100 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
// This suite tests the tools themselves: keep each tool on after drawing and ask for no comment
// (the viewer's defaults do both the other way; the drawflow suite tests them).
await page.evaluate(() => { for (const t of ['Keep tools', 'Comment after drawing']) [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith(t)).click() })
await new Promise((r) => setTimeout(r, 200))
// This suite checks the annotation list too: switch on its tab (not shown by default), and open it.
await page.evaluate(() => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith('Annotations tab')).click())
await new Promise((r) => setTimeout(r, 300))
await page.click('[data-panel-tab="annotations"]')
await new Promise((r) => setTimeout(r, 200))
await new Promise((r) => setTimeout(r, 900))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
let P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${P})`)
const list = () => run((p) => p.state.annotations.map((a) => ({ id: a.id, type: a.type, page: a.pageNumber, quote: a.content?.quote, rects: a.geometry.rects?.length, color: a.appearance.strokeColor ?? a.appearance.fillColor })))
const undoCount = () => run(() => window.__ev.filter((e) => e.n === 'history-change').at(-1)?.payload.undoCount ?? 0)
const menu = () => page.evaluate(() => {
  const anchor = document.querySelector('.pdfpv-selmenu-anchor')
  const box = document.querySelector('.pdfpv-selmenu')
  return {
    shown: Boolean(anchor && box && getComputedStyle(anchor).opacity !== '0'),
    placement: anchor?.dataset.placement,
    actions: [...(box?.querySelectorAll('[data-text-action]') ?? [])].map((b) => b.dataset.textAction),
    rect: anchor?.getBoundingClientRect().toJSON(),
    pending: document.querySelectorAll('.pdfpv-text-pending rect').length,
  }
})
const span = (pageNumber, index) => page.$$eval(`.pdfpv-page[data-page-number="${pageNumber}"] .pdfpv-text-layer span`, (els, i) => { const e = els.filter((x) => x.textContent.trim())[i]; const r = e.getBoundingClientRect(); return { text: e.textContent, x: r.x, y: r.y, w: r.width, h: r.height } }, index)
async function selectSpan(pageNumber, index) {
  const s = await span(pageNumber, index)
  await page.mouse.move(s.x + 1, s.y + s.h / 2)
  await page.mouse.down()
  await page.mouse.move(s.x + s.w - 1, s.y + s.h / 2, { steps: 10 })
  await page.mouse.up()
  await wait(250)
  return s
}

await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select'); p.setLayoutMode('continuous'); p.goToPage(1)
  window.__ev = []; p.on('*', (n, payload, m) => window.__ev.push({ n, payload, source: m.source }))
})
await wait(300)

// ----- Toolbar and tool -----
let s = await page.evaluate(() => [...document.querySelectorAll('.pdfpv-tool')].map((b) => b.getAttribute('aria-label')))
check('toolbar: "Select text" shown, "Highlight text" not', s.includes('Select text') && !s.includes('Highlight text'), s)
await page.click('.pdfpv-tool[aria-label="Select text"]')
await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span', { timeout: 5000 })
s = await page.evaluate(() => ({ cls: document.querySelector('.pdfpv-text-layer').classList.contains('is-text-select'), title: document.querySelector('[data-style-title]')?.textContent.trim(), pickers: [...document.querySelectorAll('.pdfpv-stylebar [data-style-control]')].map((e) => e.dataset.styleControl) }))
check('text layer in select mode; style bar: "New text marks" with 3 colors + reset', s.cls && s.title === 'New text marks' && ['highlight', 'underline', 'strikeout', 'reset'].every((k) => s.pickers.includes(k)), s)

// ----- Select words: menu above, nothing created -----
// (A line with room above it: the heading's top is under the floating style bar, see "Menu flips below".)
let sel = await selectSpan(1, 4)
s = await menu()
let l = await list()
check('selecting words: nothing created, selection kept as blue boxes', l.length === 0 && s.pending >= 1 && (await page.evaluate(() => document.getSelection().isCollapsed)), { l, pending: s.pending })
check('menu ABOVE the words with Highlight / Underline / Strikeout (no Copy)', s.shown && s.placement === 'above' && s.rect.bottom <= sel.y + 1 && JSON.stringify(s.actions) === '["highlight","underline","strikeout","replace"]', { s, sel })

let undo0 = await undoCount()
await page.click('[data-text-action="underline"]')
await wait(300)
l = await list()
s = await menu()
const src = await run(() => window.__ev.filter((e) => e.n === 'annotation-created').at(-1)?.source)
check('Underline: one underline with the quote, blue, source user, one undo step; menu + boxes gone', l.length === 1 && l[0].type === 'underline' && sel.text.includes(l[0].quote.slice(0, 5)) && l[0].quote.length > 3 && l[0].color === '#2563eb' && src === 'user' && (await undoCount()) === undo0 + 1 && !s.shown && s.pending === 0, { l, s, src })
const bar = await page.$eval('.pdfpv-shape--mark rect:not(.pdfpv-hit)', (e) => { const r = e.getBoundingClientRect(); return { top: r.top, h: r.height } })
check('underline bar sits at the bottom of the words', bar.top > sel.y + sel.h * 0.7 && bar.top < sel.y + sel.h + 2 && bar.h >= 0.5, { bar, sel })

sel = await selectSpan(1, 1)
await page.click('[data-text-action="strikeout"]'); await wait(300)
l = await list()
const bars = await page.$$eval('.pdfpv-shape--mark', (gs) => gs.map((g) => { const r = g.querySelector('rect:not(.pdfpv-hit)').getBoundingClientRect(); return { mid: r.top + r.height / 2 } }))
check('Strikeout: red line through the middle of the words', l[1]?.type === 'strikeout' && l[1].color === '#e11d48' && Math.abs(bars[1].mid - (sel.y + sel.h / 2)) < sel.h * 0.2, { l1: l[1], bars, sel })

sel = await selectSpan(1, 2)
await page.click('[data-text-action="highlight"]'); await wait(300)
l = await list()
check('Highlight: a normal highlight', l[2]?.type === 'highlight' && l[2].color === '#facc15' && l[2].quote.length > 3, l[2])

// ----- Cancel -----
await selectSpan(1, 3)
await page.keyboard.press('Escape'); await wait()
s = await menu()
check('Esc: menu and selection gone, nothing created', !s.shown && s.pending === 0 && (await list()).length === 3, s)
await selectSpan(1, 3)
const pageBox = await page.$eval('.pdfpv-page[data-page-number="1"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
await page.mouse.click(pageBox.x + pageBox.w * 0.9, pageBox.y + pageBox.h * 0.6); await wait()
s = await menu()
check('click elsewhere: closed, nothing created', !s.shown && s.pending === 0 && (await list()).length === 3, s)

// ----- Cross-page -----
const start = await page.$$eval('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span', (els) => { const e = els.filter((x) => x.textContent.startsWith('Placeholder')).at(-1); const r = e.getBoundingClientRect(); return { x: r.x + r.width * 0.5, y: r.y + r.height / 2 } })
await page.mouse.move(start.x, start.y); await page.mouse.down()
await page.evaluate(() => {
  const from = [...document.querySelectorAll('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span')].filter((x) => x.textContent.startsWith('Placeholder')).at(-1)
  const to = [...document.querySelectorAll('.pdfpv-page[data-page-number="2"] .pdfpv-text-layer span')].find((x) => x.textContent.trim())
  const range = document.createRange(); range.setStart(from.firstChild, 12); range.setEnd(to.firstChild, Math.min(7, to.firstChild.length))
  const sel = document.getSelection(); sel.removeAllRanges(); sel.addRange(range)
})
await page.mouse.up(); await wait(300)
undo0 = await undoCount()
await page.click('[data-text-action="strikeout"]'); await wait(300)
l = await list()
const cross = l.filter((a) => a.type === 'strikeout').slice(-2)
check('across two pages: one strikeout per page', cross.length === 2 && cross[0].page === 1 && cross[1].page === 2 && (await undoCount()) === undo0 + 2, cross)

// ----- Empty space: nothing (text only) -----
await run((p) => p.goToPage(1)); await wait(300)
const countBefore = (await list()).length
const pb = await page.$eval('.pdfpv-page[data-page-number="1"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
await page.mouse.move(pb.x + pb.w * 0.75, pb.y + pb.h * 0.45); await page.mouse.down()
await page.mouse.move(pb.x + pb.w * 0.92, pb.y + pb.h * 0.5, { steps: 8 })
const draftDuring = await page.evaluate(() => document.querySelectorAll('.pdfpv-shape.is-draft').length)
await page.mouse.up(); await wait(300)
s = await menu()
check('drag on empty space: no box drawn, no menu, nothing created', draftDuring === 0 && !s.shown && s.pending === 0 && (await list()).length === countBefore, { draftDuring, s })
s = await page.$eval('.pdfpv-page[data-page-number="1"] .pdfpv-annot-layer', (e) => getComputedStyle(e).cursor)
check('empty space shows a normal cursor (not the drawing crosshair)', s === 'default', s)

// ----- Menu flips below near the top -----
const s2 = await span(2, 0)
// Just under the top of the free area: under the floating style bar (shown for the Select text tool).
await page.evaluate((y) => {
  const sc = document.querySelector('.pdfpv-scroll')
  const bar = document.querySelector('.pdfpv__floatbar .pdfpv-stylebar')?.getBoundingClientRect()
  sc.scrollTop += y - (bar ? bar.bottom : sc.getBoundingClientRect().top) - 12
}, s2.y)
await wait(300)
await selectSpan(2, 0)
s = await menu()
const s2b = await span(2, 0)
const barBottom = await page.evaluate(() => document.querySelector('.pdfpv__floatbar .pdfpv-stylebar')?.getBoundingClientRect().bottom ?? 0)
check('no room above (the floating style bar is there): menu goes below the words', s.shown && s.placement === 'below' && s.rect.top >= s2b.y + s2b.h - 1 && barBottom > 0, { s, s2b, barBottom })
await page.keyboard.press('Escape'); await wait()

// ----- Tool change closes it -----
await run((p) => p.goToPage(1)); await wait(300)
await selectSpan(1, 5)
await run((p) => p.setTool('rectangle')); await wait()
check('another tool: menu and boxes gone', !(await menu()).shown && (await menu()).pending === 0)

// ----- Tool style from the style bar -----
await run((p) => p.setTool('text-select')); await wait(300)
await page.click('.pdfpv-stylebar [data-style-control="underline"]')
await page.click('.pdfpv-stylebar .pdfpv-color__panel [data-color="#16a34a"]'); await wait()
await selectSpan(1, 6)
await page.click('[data-text-action="underline"]'); await wait(300)
check('style bar Underline color -> new underlines are green', (await list()).at(-1).color === '#16a34a', (await list()).at(-1))
await run((p) => p.setToolStyle('underline', null))

// ----- Select tool on a mark -----
await run((p) => p.setTool('select')); await page.waitForFunction(() => !document.querySelector('.pdfpv-text-layer')); await wait(200)
const ul = (await list()).find((a) => a.type === 'underline')
const hit = await page.$eval(`[data-annotation-id="${ul.id}"] .pdfpv-hit`, (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.3 } })
await page.mouse.move(hit.x, hit.y); await page.mouse.down(); await page.mouse.move(hit.x + 40, hit.y + 30, { steps: 5 }); await page.mouse.up(); await wait(300)
s = await run(`(p) => ({ sel: p.state.selectedId, rect: p.getAnnotation('${ul.id}').geometry.rects[0] })`)
const menuText = await page.evaluate(() => document.querySelector('.pdfpv-selmenu')?.textContent.replace(/\s+/g, ' ').trim())
check('select tool: clicking on the words selects the underline; it does not move; menu Color/Delete', s.sel === ul.id && /Color/.test(menuText ?? '') && /Delete/.test(menuText), { s, menuText })
await page.click('.pdfpv-selmenu [data-style-control="color"]'); await wait()
s = await page.evaluate(() => [...document.querySelectorAll('.pdfpv-selpanel [data-style-control]')].map((e) => e.dataset.styleControl))
await page.click('.pdfpv-selpanel [data-color="#9333ea"]'); await wait()
check('its panel: colors + opacity; color changes the line', JSON.stringify(s) === '["opacity"]' && (await list()).find((a) => a.id === ul.id).color === '#9333ea', s)
s = await page.evaluate(() => [...document.querySelectorAll('.pdfpv-annotations li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()).filter((t) => /Underline|Strikeout/.test(t)).slice(0, 2))
check('annotation list: Underline / Strikeout with their quotes', s.length === 2 && s.every((t) => t.includes('“')), s)

// ----- The instant highlight tool still works from code -----
await run((p) => p.setTool('highlight')); await page.waitForSelector('.pdfpv-text-layer span'); await wait(200)
const before = (await list()).length
await selectSpan(1, 7)
l = await list()
check("setTool('highlight'): highlights at once, no menu", l.length === before + 1 && l.at(-1).type === 'highlight' && !(await menu()).shown, { n: l.length, before })

// ----- Read-only -----
s = await run((p) => { p.setTool('select'); p.setReadOnly(true); const ok = p.setTool('text-select'); p.setReadOnly(false); return ok })
check('read-only: Select text tool refused', s === false, s)

// ----- Code-only mark tools: setTool('underline' | 'strikeout' | 'highlight') -----
await run(async (p) => { await p.clearAnnotations(); p.clearHistory() })
for (const type of ['underline', 'strikeout', 'highlight']) {
  s = await page.evaluate(`(${(t) => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.setTool(t)})('${type}')`)
  check(`setTool('${type}') accepted`, s === true, s)
  await page.waitForSelector('.pdfpv-text-layer span'); await wait(150)
  check(`${type}: not shown in the toolbar`, !(await page.$$eval('.pdfpv-tool', (els) => els.map((e) => e.getAttribute('aria-label')))).some((l) => l.toLowerCase().startsWith(type)))
  const title = await page.$eval('[data-style-title]', (e) => e.textContent.trim()).catch(() => null)
  check(`${type}: style bar shows "New ${type}"`, title === `New ${type}`, title)
  const before = (await list()).length
  await selectSpan(1, 2)
  const all = await list()
  const made = all.at(-1)
  check(`${type}: dragging over words marks them at once`, all.length === before + 1 && made.type === type && made.quote.length > 2, made)
  check(`${type}: no menu`, !(await menu()).shown)
  const cls = await page.$eval('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer', (e) => e.classList.contains('is-text-select'))
  check(`${type}: selection preview is ${type === 'highlight' ? 'yellow' : 'blue'}`, cls === (type !== 'highlight'), cls)
  // Empty space: nothing (right margin of page 1, below the text)
  const b = await page.$eval('.pdfpv-page[data-page-number="1"]', (el) => el.getBoundingClientRect().toJSON())
  await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.9); await page.mouse.down()
  await page.mouse.move(b.x + b.width * 0.95, b.y + b.height * 0.95, { steps: 6 }); await page.mouse.up(); await wait(200)
  check(`${type}: drag on empty space makes nothing`, (await list()).length === before + 1)
}
s = await run((p) => p.state.annotations.filter((a) => a.type === 'underline')[0]?.appearance.strokeColor)
check('underline tool uses its tool style color', s === '#2563eb', s)
s = await run((p) => { p.setTool('select'); p.setReadOnly(true); const ok = [p.setTool('underline'), p.setTool('strikeout'), p.setTool('highlight')]; p.setReadOnly(false); return ok })
check('read-only: underline / strikeout / highlight tools refused', JSON.stringify(s) === '[false,false,false]', s)
await run(async (p) => { p.setTool('select'); await p.clearAnnotations(); p.clearHistory() })

// ----- Slot -----
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h, ref } = await import(vueUrl)
  const { PdfAnnotatorViewer } = await import(`${window.__SRC}index.js`)
  const host = document.createElement('div'); host.style.height = '1000px'; document.body.append(host)
  const viewer = ref(null)
  window.__viewer = viewer
  createApp({
    render: () => h(PdfAnnotatorViewer, { ref: viewer, src: '/sample.pdf', user: { id: '1', name: 'Ana' } }, {
      'text-selection-menu': (m) => [
        h('span', { class: 'my-text' }, `${m.pages.length}|${m.text}`),
        h('button', { class: 'my-strike', onClick: () => m.strikeout().then((made) => (window.__made = made.map((a) => a?.type))) }, 'Delete text'),
        h('button', { class: 'my-close', onClick: m.close }, 'x'),
      ],
    }),
  }).mount(host)
})
P = 'window.__viewer.value.instance'
await page.waitForFunction(() => window.__viewer.value?.instance?.state.totalPages > 0, { timeout: 8000 }); await wait(600)
await run((p) => p.setTool('text-select'))
await page.waitForSelector('.pdfpv-text-layer span'); await wait(200)
sel = await selectSpan(1, 0)
s = await page.evaluate(() => ({ text: document.querySelector('.pdfpv-selmenu .my-text')?.textContent, builtIn: !!document.querySelector('[data-text-action]') }))
check('#text-selection-menu: your buttons in our box, with pages + text', s.text?.startsWith('1|') && s.text.length > 5 && !s.builtIn, s)
await page.click('.my-strike'); await wait(300)
s = await page.evaluate(() => window.__made)
check('slot strikeout() creates it and resolves with the new annotations', JSON.stringify(s) === '["strikeout"]', s)
s = await page.evaluate(() => document.querySelector('.pdfpv-note')?.getAttribute('aria-label') ?? null)
check('the viewer default asks for a comment on it; the Select text tool stays on', s === 'Comment' && (await run((p) => p.state.activeTool)) === 'text-select', s)
await page.keyboard.press('Escape'); await wait()
await selectSpan(1, 1)
await page.click('.my-close'); await wait()
check('slot close(): nothing created', (await run((p) => p.state.annotations.length)) === 1 && !(await menu()).shown)

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
