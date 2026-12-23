// Drawing with every tool, then moving, resizing and editing.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1100 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text().slice(0, 400)}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e}`))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (label, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  -> ' + detail : ''}`) }
const tool = (label) => page.click(`.pdfpv-tool[aria-label="${label}"]`)
const list = () => page.evaluate(() => document.querySelector('.pdfpv').__vueParentComponent ? null : null) // unused
const annotations = () => page.$eval('.demo__json', (el) => JSON.parse(el.textContent))
const last = async () => (await annotations()).at(-1)
const box = (n = 1) => page.$eval(`.pdfpv-page[data-page-number="${n}"]`, (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const at = (b, fx, fy) => ({ x: b.x + b.w * fx, y: b.y + b.h * fy })
async function drag(from, to, steps = 8) { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps }); await page.mouse.up(); await wait(150) }
const clearAll = async () => { await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Clear all').click()); await wait(100) }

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
await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-annot-layer')
await wait(700)
let b = await box()

// ---------------- toolbar ----------------
const enabled = await page.$$eval('.pdfpv-tool', (btns) => btns.map((x) => `${x.getAttribute('aria-label')}:${!x.disabled}`))
check('every tool enabled (comment too)', enabled.join(',') === 'Select:true,Rectangle:true,Ellipse:true,Arrow:true,Freehand:true,Select text:true,Text:true,Comment:true', enabled.join(','))

// ---------------- ARROW ----------------
await tool('Arrow')
await drag(at(b, 0.2, 0.6), at(b, 0.5, 0.7))
let a = await last()
check('arrow created with 2 points', a?.type === 'arrow' && a.geometry.points.length === 2 && Math.abs(a.geometry.points[0].x - 0.2) < 0.01 && Math.abs(a.geometry.points[1].y - 0.7) < 0.01, JSON.stringify(a?.geometry))
check('arrow bbox derived from points', Math.abs(a.geometry.width - 0.3) < 0.01 && Math.abs(a.geometry.height - 0.1) < 0.01)
check('arrow has default appearance (endStyle arrow)', a.appearance.endStyle === 'arrow' && a.appearance.startStyle === 'none')
check('arrowhead polygon rendered', (await page.$$('.pdfpv-page[data-page-number="1"] .pdfpv-shape--line polygon')).length === 1)
const tiny = (await annotations()).length
await drag(at(b, 0.3, 0.3), at(b, 0.302, 0.3), 2)
check('tiny arrow (a click) ignored', (await annotations()).length === tiny)

await tool('Select')
const mid = at(b, 0.35, 0.65)
await page.mouse.click(mid.x, mid.y); await wait(150)
check('clicking the arrow line selects it, 2 end handles, no box', (await page.$$('.pdfpv-handle--end')).length === 2 && (await page.$('.pdfpv-selection')) === null)
const endHandle = await page.$eval('[data-handle="end"]', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
await drag(endHandle, { x: endHandle.x + b.w * 0.1, y: endHandle.y - b.h * 0.2 })
a = await last()
check('dragging an end moves only that end', Math.abs(a.geometry.points[1].x - 0.6) < 0.01 && Math.abs(a.geometry.points[1].y - 0.5) < 0.01 && Math.abs(a.geometry.points[0].x - 0.2) < 0.01, JSON.stringify(a.geometry.points))
await drag(at(b, 0.3, 0.575), at(b, 0.3, 0.675))
a = await last()
check('dragging the line moves the whole arrow', Math.abs(a.geometry.points[0].y - 0.7) < 0.015 && Math.abs(a.geometry.points[1].y - 0.6) < 0.015, JSON.stringify(a.geometry.points))
await clearAll()

// ---------------- FREEHAND ----------------
await tool('Freehand')
await page.mouse.move(b.x + b.w * 0.2, b.y + b.h * 0.3); await page.mouse.down()
for (let i = 1; i <= 60; i++) await page.mouse.move(b.x + b.w * (0.2 + i * 0.005), b.y + b.h * (0.3 + 0.03 * Math.sin(i / 4)))
await page.mouse.up(); await wait(150)
let f = await last()
check('freehand created', f?.type === 'freehand' && f.geometry.points.length >= 3, `${f?.geometry.points.length} points`)
check('freehand simplified (fewer points than moves)', f.geometry.points.length < 61, `${f.geometry.points.length} kept of 61`)
check('freehand path rendered', (await page.$$('.pdfpv-page[data-page-number="1"] .pdfpv-shape--line path')).length === 2)
await tool('Select')
const onStroke = await page.evaluate(() => { const p = document.querySelector('.pdfpv-page[data-page-number="1"] .pdfpv-shape--line path:not(.pdfpv-hit)'); const len = p.getTotalLength(); const pt = p.getPointAtLength(len / 3); const svg = p.ownerSVGElement; const m = svg.getScreenCTM(); return { x: pt.x * m.a + m.e, y: pt.y * m.d + m.f } })
await page.mouse.click(onStroke.x, onStroke.y); await wait(150)
check('clicking on the stroke selects freehand (8 handles)', (await page.$$('.pdfpv-handle')).length === 8)
const inside = at(b, 0.35, 0.36) // inside the curve's area, off the stroke
await page.keyboard.press("Escape"); await wait(50) // deselect first: the selection menu now sits below the shape
await page.mouse.click(inside.x, inside.y); await wait(100)
check('clicking inside the area (off the stroke) does NOT select', (await page.$$('.pdfpv-handle')).length === 0)
await page.mouse.click(onStroke.x, onStroke.y); await wait(100)
const before = f.geometry.points[0]
await drag(onStroke, { x: onStroke.x + 50, y: onStroke.y + 40 })
f = await last()
check('moving freehand moves its points', f.geometry.points[0].x > before.x + 0.02 && f.geometry.points[0].y > before.y + 0.02, `${JSON.stringify(before)} -> ${JSON.stringify(f.geometry.points[0])}`)
const se = await page.$eval('.pdfpv-handle--se', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 5, y: r.y + 5 } })
const widthBefore = f.geometry.width
await drag(se, { x: se.x + 60, y: se.y + 20 })
f = await last()
check('resizing freehand scales its points', f.geometry.width > widthBefore + 0.03, `${widthBefore} -> ${f.geometry.width}`)
await clearAll()

// ---------------- TEXT ----------------
await tool('Text')
const click = at(b, 0.15, 0.55)
await page.mouse.click(click.x, click.y); await wait(200)
check('click with Text tool opens a focused editor', await page.evaluate(() => document.activeElement?.classList.contains('pdfpv-text__editor')))
await page.keyboard.type('Fix this')
await page.keyboard.press('Enter')
await page.keyboard.type('second line')
await page.keyboard.press('Escape'); await wait(200)
let t = await last()
check('text created on Escape with typed text', t?.type === 'text' && t.content.text === 'Fix this\nsecond line' && t.content.autoSize === true, JSON.stringify(t?.content))
check('text box size measured (2 lines tall)', t.geometry.width > 0.05 && t.geometry.height > 0.025, JSON.stringify(t.geometry))
check('text rendered on page', await page.$eval('.pdfpv-page[data-page-number="1"] .pdfpv-text', (el) => el.textContent.includes('second line')))
check('text default appearance (14pt sans)', t.appearance.fontSize === 14 && t.appearance.fontFamily === 'sans')
const countBefore = (await annotations()).length
await page.mouse.click(at(b, 0.6, 0.85).x, at(b, 0.6, 0.85).y); await wait(150)
await page.keyboard.press('Escape'); await wait(150)
check('empty text is discarded', (await annotations()).length === countBefore)

// Drag = fixed width, wraps
await drag(at(b, 0.5, 0.5), at(b, 0.62, 0.52))
await page.keyboard.type('This is a long proofing remark that has to wrap inside the box')
await page.mouse.click(at(b, 0.9, 0.95).x, at(b, 0.9, 0.95).y); await wait(200) // click outside = save
t = await last()
check('dragged text: fixed width (autoSize false) and wraps (taller than 1 line)', t.content.autoSize === false && Math.abs(t.geometry.width - 0.12) < 0.01 && t.geometry.height > 0.04, JSON.stringify(t.geometry))
check('click outside saved it, and did not start a new text', (await annotations()).length === countBefore + 1)

// Edit by double-click with Select tool
await tool('Select')
const firstText = await page.$eval('.pdfpv-page[data-page-number="1"] .pdfpv-text', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 10, y: r.y + 5 } })
await page.mouse.click(firstText.x, firstText.y, { count: 2 }); await wait(200)
check('double-click opens editor on existing text', await page.evaluate(() => document.activeElement?.classList.contains('pdfpv-text__editor')))
await page.keyboard.type('!')
await page.keyboard.down('Control'); await page.keyboard.press('Enter'); await page.keyboard.up('Control'); await wait(200)
const edited = (await annotations()).find((x) => x.type === 'text' && x.content.text.startsWith('Fix this'))
check('Ctrl+Enter saves the edit', edited?.content.text === 'Fix this\nsecond line!', JSON.stringify(edited?.content.text))

// Resize text width with the side handle
await page.mouse.click(firstText.x, firstText.y); await wait(150)
check('selected text shows only left/right handles', (await page.$$eval('.pdfpv-handle', (h) => h.map((x) => x.dataset.handle).sort().join(','))) === 'e,w')
const eHandle = await page.$eval('.pdfpv-handle--e', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 5, y: r.y + 5 } })
await drag(eHandle, { x: eHandle.x - 40, y: eHandle.y })
const resized = (await annotations()).find((x) => x.id === edited.id)
check('resizing text fixes its width (autoSize false) and re-measures height', resized.content.autoSize === false && resized.geometry.width < edited.geometry.width && resized.geometry.height >= edited.geometry.height, `${edited.geometry.width.toFixed(3)}x${edited.geometry.height.toFixed(3)} -> ${resized.geometry.width.toFixed(3)}x${resized.geometry.height.toFixed(3)}`)

// Emptying an existing text deletes it
await page.mouse.click(firstText.x, firstText.y, { count: 2 }); await wait(200)
check('editor open again for the same text (second edit)', await page.evaluate(() => document.activeElement?.classList.contains('pdfpv-text__editor')))
await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control')
await page.keyboard.press('Backspace')
await page.keyboard.press('Escape'); await wait(200)
check('emptying a text deletes it', !(await annotations()).some((x) => x.id === edited.id))
check('typing Backspace in the editor did not delete other annotations', (await annotations()).length === countBefore)
await clearAll()

// ---------------- HIGHLIGHT: text ----------------
await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.setTool('highlight'))
await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span', { timeout: 5000 })
const spans = await page.$$eval('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span', (els) => els.filter((e) => e.textContent.trim()).slice(0, 4).map((e) => { const r = e.getBoundingClientRect(); return { text: e.textContent, x: r.x, y: r.y, w: r.width, h: r.height } }))
check('text layer built for page 1', spans.length > 0, JSON.stringify(spans.map((s) => s.text)))
const s0 = spans[0]
await drag({ x: s0.x + 1, y: s0.y + s0.h / 2 }, { x: s0.x + s0.w - 1, y: s0.y + s0.h / 2 }, 10)
await wait(150)
let h = await last()
check('dragging over words creates a text highlight with the quote', h?.type === 'highlight' && h.content.quote.length > 2 && s0.text.includes(h.content.quote.slice(0, 5)), JSON.stringify(h?.content))
check('highlight has one rect per line, matching the words', h.geometry.rects.length === 1 && Math.abs(h.geometry.rects[0].width - s0.w / b.w) < 0.03, JSON.stringify(h.geometry.rects))
check('browser selection cleared afterwards', await page.evaluate(() => document.getSelection().isCollapsed))

// Two lines
const p1 = spans[1], p2 = spans[2]
if (p1 && p2) {
  await drag({ x: p1.x + 2, y: p1.y + p1.h / 2 }, { x: p2.x + p2.w * 0.5, y: p2.y + p2.h / 2 }, 12)
  await wait(150)
  h = await last()
  check('multi-line selection: one rect per line', h.geometry.rects.length >= 2, `${h.geometry.rects.length} rects, quote "${h.content.quote.slice(0, 50)}"`)
}

// Text only: a drag on empty space makes nothing
const areaBefore = (await annotations()).length
const emptyArea = [at(b, 0.78, 0.4), at(b, 0.95, 0.5)]
await drag(emptyArea[0], emptyArea[1])
check('drag on empty space with the Highlight tool = nothing (text only)', (await annotations()).length === areaBefore)
// A highlight over that spot, made by code, for the select / move / delete checks below
await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.addAnnotation({ type: 'highlight', pageNumber: 1, geometry: { rects: [{ x: 0.78, y: 0.4, width: 0.17, height: 0.1 }] }, content: { quote: '' } }))
await wait(150)
check('highlights drawn in the multiply layer', (await page.$$('.pdfpv-page[data-page-number="1"] .pdfpv-annot-svg--highlights .pdfpv-shape--highlight')).length >= 2)

// Highlight is selectable but not movable / resizable
await tool('Select')
await page.waitForFunction(() => !document.querySelector('.pdfpv-text-layer'))
check('text layer removed when leaving the Highlight tool', true)
const hc = at(b, 0.865, 0.45)
const hBefore = await last()
await page.mouse.click(hc.x, hc.y); await wait(100)
check('highlight selectable: outline, no handles', (await page.$('.pdfpv-selection')) !== null && (await page.$$('.pdfpv-handle')).length === 0)
await drag(hc, { x: hc.x + 60, y: hc.y - 60 })
check('highlight cannot be dragged', JSON.stringify((await last()).geometry) === JSON.stringify(hBefore.geometry))
await page.keyboard.press('Delete'); await wait(100)
check('Delete removes the selected highlight', !(await annotations()).some((x) => x.id === hBefore.id))

// Panel shows quote
const snippets = await page.$$eval('.pdfpv-annot-item__snippet', (els) => els.map((e) => e.textContent))
check('panel shows the quote of text highlights', snippets.some((s) => s.startsWith('“')), JSON.stringify(snippets))
await clearAll()

// ---------------- API ----------------
const api = await page.evaluate(() => {
  const vm = document.querySelector('.demo__viewer .pdfpv')
  return null
})
const apiResults = await page.evaluate(async () => {
  // reach the playground's viewer instance through the exposed component
  const app = document.querySelector('#app').__vue_app__
  const root = app._instance
  const viewer = root.refs.viewer ?? root.setupState.viewer
  const p = viewer.instance
  const out = {}
  const fh = await p.addAnnotation({ type: 'freehand', pageNumber: 2, geometry: { points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.3 }, { x: 0.3, y: 0.2 }] } })
  out.freehandBox = fh && fh.geometry
  const moved = await p.updateAnnotation(fh.id, { geometry: { x: 0.5 } })
  out.freehandMovedFirstPoint = moved.geometry.points[0]
  const ar = await p.addAnnotation({ type: 'arrow', pageNumber: 2, geometry: { points: [{ x: 0.1, y: 0.5 }, { x: 0.4, y: 0.5 }] }, appearance: { startStyle: 'arrow', endStyle: 'none', strokeWidth: 4 } })
  out.arrowFlat = ar && { h: ar.geometry.height, start: ar.appearance.startStyle, end: ar.appearance.endStyle }
  out.arrowZeroLength = await p.addAnnotation({ type: 'arrow', pageNumber: 2, geometry: { points: [{ x: 0.1, y: 0.5 }, { x: 0.1, y: 0.5 }] } })
  out.badStyle = (await p.addAnnotation({ type: 'arrow', pageNumber: 2, geometry: { points: [{ x: 0.1, y: 0.6 }, { x: 0.3, y: 0.6 }] }, appearance: { endStyle: 'banana' } })).appearance.endStyle
  const tx = await p.addAnnotation({ type: 'text', pageNumber: 2, geometry: { x: 0.1, y: 0.8, width: 0.2, height: 0.03 }, content: { text: 'From code' }, appearance: { fontSize: 18, bold: true, fillColor: '#fff7cc', strokeColor: null } })
  out.text = tx && { text: tx.content.text, autoSize: tx.content.autoSize, bold: tx.appearance.bold, fill: tx.appearance.fillColor, stroke: tx.appearance.strokeColor }
  const tx2 = await p.updateAnnotation(tx.id, { content: { text: 'Changed' } })
  out.textPatched = tx2.content.text + '/' + tx2.content.autoSize
  const hl = await p.addAnnotation({ type: 'highlight', pageNumber: 2, geometry: { rects: [{ x: 0.1, y: 0.1, width: 0.3, height: 0.02 }, { x: 0.1, y: 0.13, width: 0.2, height: 0.02 }] }, content: { quote: 'hello world' } })
  out.highlightBox = hl && hl.geometry
  out.highlightNoRects = await p.addAnnotation({ type: 'highlight', pageNumber: 2, geometry: { rects: [] } })
  out.rectStill = !!await p.addAnnotation({ type: 'rectangle', pageNumber: 2, x: 0.1, y: 0.1, width: 0.1, height: 0.1, color: 'blue' })
  return out
})
console.log(JSON.stringify(apiResults))
check('API: freehand bbox derived', apiResults.freehandBox && Math.abs(apiResults.freehandBox.width - 0.2) < 1e-6 && Math.abs(apiResults.freehandBox.height - 0.2) < 1e-6)
check('API: updateAnnotation({geometry:{x}}) moves freehand points', Math.abs(apiResults.freehandMovedFirstPoint.x - 0.5) < 1e-6)
check('API: horizontal arrow allowed (height 0), styles kept', apiResults.arrowFlat?.h === 0 && apiResults.arrowFlat.start === 'arrow' && apiResults.arrowFlat.end === 'none')
check('API: zero-length arrow rejected', apiResults.arrowZeroLength === null)
check('API: invalid endStyle falls back to default', apiResults.badStyle === 'arrow')
check('API: text with style', apiResults.text?.text === 'From code' && apiResults.text.bold && apiResults.text.fill === '#fff7cc' && apiResults.text.stroke === null)
check('API: text content patch merges', apiResults.textPatched === 'Changed/true')
check('API: highlight bbox = union of rects', apiResults.highlightBox && Math.abs(apiResults.highlightBox.height - 0.05) < 1e-6)
check('API: highlight without rects rejected', apiResults.highlightNoRects === null)
check('API: old flat rectangle format still loads', apiResults.rectStill)
await page.evaluate(() => document.querySelector('.pdfpv-scroll').scrollTo(0, 99999)); await wait(400)
check('code-made text visible on page 2', await page.$$eval('.pdfpv-page[data-page-number="2"] .pdfpv-text', (els) => els.some((e) => e.textContent === 'Changed')))

console.log(`\n${failures} failure(s)`)
console.log('--- console problems ---\n' + (problems.join('\n') || 'none'))
await browser.close()
