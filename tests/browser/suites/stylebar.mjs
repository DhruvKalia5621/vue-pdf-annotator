// The style bar and tool styles. The bar styles a selected annotation only without the
// built-in selection menu (otherwise the menu does), so this suite turns the menu off.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1000 })
const page = await browser.newPage()
const lines = []
page.on('console', (m) => lines.push(`[${m.type()}] ${m.text()}`))
page.on('pageerror', (e) => lines.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 900))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${P})`)

await page.evaluate(() => [...document.querySelectorAll('.demo__switch')].find((b) => b.textContent.includes('Selection menu')).click())
await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select')
  window.__ev = []; p.on('*', (n, payload, m) => window.__ev.push({ n, payload, source: m.source }))
})
await wait()
check('the playground\'s selection menu is off', await page.evaluate(() => !document.querySelector('.pdfpv-selmenu') && [...document.querySelectorAll('.demo__switch')].find((b) => b.textContent.includes('Selection menu')).getAttribute('aria-pressed') === 'false'))
// In the full viewer the style bar floats over the pages, and only when there is something to style.
let s = await page.evaluate(() => ({ bar: !!document.querySelector('.pdfpv-stylebar'), hint: !!document.querySelector('.pdfpv-stylebar__hint') }))
check('no style bar (and no hint) when nothing is selected', !s.bar && !s.hint, s)

// ----- Tool style: pick rectangle tool, choose blue line -----
await run((p) => p.setTool('rectangle'))
await wait()
s = await page.evaluate(() => document.querySelector('[data-style-title]')?.textContent.trim())
check('rectangle tool -> "New rectangle"', s === 'New rectangle', s)
await page.click('[data-style-control="line"]')
await page.click('.pdfpv-color__panel [data-color="#2563eb"]')
await wait()
s = await run((p) => ({ style: p.state.toolStyles.rectangle.strokeColor, ev: window.__ev.filter((e) => e.n === 'tool-style-change').map((e) => `${e.payload.type}:${e.payload.appearance.strokeColor}:${e.source}`), canUndo: p.state.canUndo, panelOpen: !!document.querySelector('.pdfpv-color__panel') }))
check('picked blue becomes the rectangle tool style (event, source user, no undo step, panel closed)', s.style === '#2563eb' && s.ev.at(-1) === 'rectangle:#2563eb:user' && !s.canUndo && !s.panelOpen, s)

// draw -> uses the tool style
const box = await page.evaluate(() => { const r = document.querySelector('.pdfpv-page').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
await page.mouse.move(box.x + box.w * 0.2, box.y + box.h * 0.15)
await page.mouse.down()
await page.mouse.move(box.x + box.w * 0.3, box.y + box.h * 0.2, { steps: 3 })
const previewStroke = await page.evaluate(() => document.querySelector('.is-draft rect, .is-draft')?.getAttribute('stroke') ?? document.querySelector('.is-draft [stroke]')?.getAttribute('stroke'))
await page.mouse.move(box.x + box.w * 0.4, box.y + box.h * 0.25, { steps: 3 })
await page.mouse.up()
await wait()
s = await run((p) => p.state.annotations.at(-1)?.appearance.strokeColor)
check('drawn rectangle is blue (preview too)', s === '#2563eb' && previewStroke === '#2563eb', { s, previewStroke })

// ----- Selected annotation: width, fill none, undo -----
await run((p) => { p.setTool('select'); p.selectAnnotation(p.state.annotations.at(-1).id) })
await wait()
s = await page.evaluate(() => document.querySelector('[data-style-title]')?.textContent.trim())
check('selected rectangle -> "Rectangle"', s === 'Rectangle', s)
const undoBefore = await run((p) => window.__ev.filter((e) => e.n === 'history-change').at(-1)?.payload.undoCount)
await page.click('[data-width="6"]')
await wait()
s = await run((p) => ({ w: p.getSelectedAnnotation().appearance.strokeWidth, undo: window.__ev.filter((e) => e.n === 'history-change').at(-1)?.payload.undoCount, pressed: document.querySelector('[data-width="6"]').getAttribute('aria-pressed') }))
check('width 6 applied to the annotation, one undo step, button pressed', s.w === 6 && s.undo === undoBefore + 1 && s.pressed === 'true', { ...s, undoBefore })
await page.click('[data-style-control="fill"]')
await page.click('.pdfpv-color__panel [data-color="none"]')
await wait()
s = await run((p) => ({ fill: p.getSelectedAnnotation().appearance.fillColor, fillOpacityShown: !!document.querySelector('[data-style-control="fill-opacity"]') }))
check('fill none -> fillColor null, fill opacity control hidden', s.fill === null && !s.fillOpacityShown, s)
await run((p) => { p.undo(); p.undo() })
await wait()
s = await run((p) => ({ a: p.getSelectedAnnotation()?.appearance, tool: p.state.toolStyles.rectangle.strokeColor }))
check('two undos restore width 2 and the fill; tool style untouched', s.a?.strokeWidth === 2 && s.a?.fillColor === '#e11d48' && s.tool === '#2563eb', s)
await run((p) => p.redo())

// Escape closes the picker but keeps the selection
await page.click('[data-style-control="line"]')
await page.keyboard.press('Escape')
await wait()
s = await run((p) => ({ open: !!document.querySelector('.pdfpv-color__panel'), selected: p.state.selectedId !== null }))
check('Escape closes the color panel, selection kept', !s.open && s.selected, s)

// Same color again = nothing
const evCount = await run(() => window.__ev.length)
await page.click('[data-style-control="line"]')
await page.click('.pdfpv-color__panel [data-color="#2563eb"]')
await wait()
s = await run(() => window.__ev.length)
check('picking the current color changes nothing', s === evCount, { before: evCount, after: s })

// ----- Text: font size refits the box; undo -----
const textId = await run(async (p) => {
  const t = await p.addAnnotation({ type: 'text', pageNumber: 1, geometry: { x: 0.5, y: 0.5, width: 0.1, height: 0.03 }, content: { text: 'Hello proofing' } })
  p.selectAnnotation(t.id)
  return t.id
})
await wait(300)
// let the box settle (an API-made box may get one fit after its first look change only, not now)
const before = await run((p) => ({ g: p.getSelectedAnnotation().geometry, undo: p.state.canUndo }))
s = await page.evaluate(() => [...document.querySelectorAll('.pdfpv-stylebar [data-style-control]')].map((el) => el.dataset.styleControl))
check('text controls shown', ['text', 'font', 'size', 'bold', 'italic', 'background', 'border', 'opacity'].every((c) => s.includes(c)) && !s.includes('line'), s)
const histBefore = await run(() => window.__ev.filter((e) => e.n === 'history-change').at(-1)?.payload.undoCount)
await page.select('[data-style-control="size"]', '32')
await wait(400)
s = await run((p) => {
  const a = p.getSelectedAnnotation()
  const el = document.querySelector(`[data-annotation-id="${a.id}"]`)
  const pageEl = el.offsetParent
  return { size: a.appearance.fontSize, g: a.geometry, dom: { w: el.offsetWidth / pageEl.clientWidth, h: el.offsetHeight / pageEl.clientHeight }, undo: window.__ev.filter((e) => e.n === 'history-change').at(-1)?.payload.undoCount, fitSource: window.__ev.filter((e) => e.n === 'annotation-updated').at(-1)?.source }
})
check('font size 32 applied', s.size === 32, s)
check('stored box follows the bigger text (source system)', Math.abs(s.g.height - s.dom.h) < 2e-3 && Math.abs(s.g.width - s.dom.w) < 2e-3 && s.g.height > before.g.height && s.fitSource === 'system', { s, before })
check('font change = exactly one undo step (the refit is not a step)', s.undo === histBefore + 1, { now: s.undo, histBefore })
await page.click('[data-style-control="bold"]')
await page.click('[data-align="center"]')
await wait(300)
s = await run((p) => p.getSelectedAnnotation().appearance)
check('bold + center applied', s.bold === true && s.textAlign === 'center', s)
await run((p) => { p.undo(); p.undo(); p.undo() })
await wait(400)
s = await run((p) => {
  const a = p.getAnnotation(window.__textId ?? p.state.selectedId)
  const el = document.querySelector(`[data-annotation-id="${a.id}"]`)
  return { size: a.appearance.fontSize, bold: a.appearance.bold, g: a.geometry, dom: { h: el.offsetHeight / el.offsetParent.clientHeight } }
})
check('three undos: back to 14, not bold, box matches text again', s.size === 14 && !s.bold && Math.abs(s.g.height - s.dom.h) < 2e-3, s)

// ----- Arrow ends, highlight colors -----
await run((p) => { p.setTool('arrow') })
await wait()
await page.click('[data-style-control="start"]')
await wait()
s = await run((p) => p.getToolStyle('arrow'))
check('arrow tool: start arrowhead toggled on', s.startStyle === 'arrow' && s.endStyle === 'arrow', s)
await page.click('[data-style-control="reset"]')
await wait()
s = await run((p) => p.state.toolStyles.arrow.startStyle)
check('reset -> default arrow style', s === 'none', s)
await run((p) => p.setTool('highlight'))
await wait()
await page.click('[data-style-control="color"]')
s = await page.evaluate(() => ({ none: !!document.querySelector('.pdfpv-color__panel [data-color="none"]'), swatches: document.querySelectorAll('.pdfpv-color__panel [data-color]').length }))
check('highlight color has no "none"; default palette of 10', !s.none && s.swatches === 10, s)
await page.keyboard.press('Escape')

// ----- Locked and read-only -----
await run(async (p) => {
  p.setTool('select')
  const a = await p.addAnnotation({ type: 'ellipse', pageNumber: 1, readOnly: true, geometry: { x: 0.6, y: 0.1, width: 0.1, height: 0.1 } })
  p.selectAnnotation(a.id)
})
await wait()
s = await page.evaluate(() => ({ locked: !!document.querySelector('.pdfpv-stylebar__locked'), disabled: [...document.querySelectorAll('.pdfpv-stylebar button, .pdfpv-stylebar select')].every((el) => el.disabled) }))
check('locked annotation: "Locked" shown, all controls disabled', s.locked && s.disabled, s)
await run((p) => p.setReadOnly(true))
await wait()
s = await page.evaluate(() => !!document.querySelector('.pdfpv-stylebar'))
check('read-only viewer hides the style bar', s === false)
await run((p) => { p.setReadOnly(false); p.selectAnnotation(null); p.setTool('rectangle') })

// ----- API without the bar -----
s = await run((p) => {
  const bad = p.setToolStyle('rectangle', { strokeWidth: -3, nonsense: 1 })
  const unknown = (() => { const w = console.warn; console.warn = () => {}; const r = p.setToolStyle('stamp', {}); console.warn = w; return r })()
  const reset = p.setToolStyle('rectangle', null)
  return { badWidth: bad.strokeWidth, hasNonsense: 'nonsense' in bad, unknown, reset: reset.strokeColor, snapshot: p.getState().toolStyles.text.fontSize, copy: p.getToolStyle('text') !== p.getToolStyle('text') }
})
check('setToolStyle cleans bad values, refuses unknown types, null resets', s.badWidth === 2 && !s.hasNonsense && s.unknown === null && s.reset === '#e11d48' && s.snapshot === 14 && s.copy, s)

await run((p) => { p.setTool('text') })
await page.evaluate(() => document.querySelector('.pdfpv').setAttribute('data-theme', 'dark'))
await page.click('[data-style-control="text"]')
await wait()

const errors = lines.filter((l) => /error|warn/i.test(l) && !/status of 404/.test(l))
check('no console errors/warnings', errors.length === 0, errors)
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS')
await browser.close()
