// The everyday path in the viewer: draw, select, move, resize, delete; locked and read-only.
import { BASE, launchBrowser } from '../support/setup.mjs'

const browser = await launchBrowser()
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['warn', 'error'].includes(m.type())) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e}`))
const check = (label, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`)
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const clickButton = (text) => page.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(t)).click(), text)
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${P})`)
const tool = (label) => page.click(`.pdfpv-tool[aria-label="${label}"]`)
const drag = async (a, b) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up(); await wait() }
const state = () => page.evaluate(() => ({
  shapes: document.querySelectorAll('[data-annotation-id]').length,
  selection: Boolean(document.querySelector('.pdfpv-selection')),
  lockedSelection: Boolean(document.querySelector('.pdfpv-selection.is-locked')),
  handles: document.querySelectorAll('.pdfpv-handle').length,
  listSelected: document.querySelectorAll('.pdfpv-annot-item.is-selected').length,
}))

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
const box = await page.$eval('.pdfpv-page[data-page-number="1"]', (e) => e.getBoundingClientRect().toJSON())
const at = (fx, fy) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy })

// ----- Draw, select, move, resize, delete -----
await tool('Rectangle')
await drag(at(0.2, 0.2), at(0.5, 0.4))
let s = await state()
let g = (await run((p) => p.getState().annotations))[0]?.geometry
check('drawing a rectangle: one shape where it was drawn, not selected', s.shapes === 1 && !s.selection && Math.abs(g.x - 0.2) < 0.005 && Math.abs(g.width - 0.3) < 0.005, { s, g })
await tool('Select')
await page.mouse.click(at(0.35, 0.3).x, at(0.35, 0.3).y); await wait()
s = await state()
check('a click selects it: 8 handles, also marked in the list', s.selection && s.handles === 8 && s.listSelected === 1, s)
await drag(at(0.35, 0.3), at(0.45, 0.35))
let moved = (await run((p) => p.getState().annotations))[0].geometry
check('dragging moves it, same size', Math.abs(moved.x - g.x - 0.1) < 0.005 && Math.abs(moved.y - g.y - 0.05) < 0.005 && moved.width === g.width, { g, moved })
const corner = await page.$eval('.pdfpv-handle--se', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
await drag(corner, { x: corner.x + box.width * 0.1, y: corner.y })
g = (await run((p) => p.getState().annotations))[0].geometry
check('dragging a corner resizes it', Math.abs(g.width - moved.width - 0.1) < 0.005 && g.x === moved.x, { moved, g })
await page.keyboard.press('Delete'); await wait()
s = await state()
check('Delete removes it and the selection', s.shapes === 0 && !s.selection && s.listSelected === 0, s)

// ----- Locked and read-only -----
await clickButton('Add locked annotation'); await wait()
const locked = await page.$eval('.pdfpv-page[data-page-number="1"] [data-annotation-id]', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
await page.mouse.click(locked.x, locked.y); await wait()
await page.keyboard.press('Delete'); await wait()
s = await state()
check('locked: can be selected, has no handles, Delete does nothing', s.shapes === 1 && s.lockedSelection && s.handles === 0, s)
await clickButton('Viewer read-only'); await wait()
check('read-only: drawing tools are disabled', await page.$eval('.pdfpv-tool[aria-label="Rectangle"]', (b) => b.disabled))
await clickButton('Viewer read-only'); await wait()
await clickButton('Clear all'); await wait()
check('Clear all', (await state()).shapes === 0)
for (const layout of ['facing', 'continuous-facing', 'single', 'continuous']) { await clickButton(layout); await wait() }

check('no console errors or warnings', problems.length === 0, problems)
await browser.close()
