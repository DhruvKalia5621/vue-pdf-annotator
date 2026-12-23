// After a drawing: back to Select with it selected, the comment box, kept tools (double-click, Esc),
// comment-after-draw="required", and keep-tool in the building blocks and mountPages().
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1000 })
const page = await browser.newPage()
const problems = []
const watch = (pg, tag = '') => {
  pg.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}${tag}] ${m.text()}`) })
  pg.on('pageerror', (e) => problems.push(`[pageerror${tag}] ${e.message}`))
}
watch(page)
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
let P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn, arg, pg = page) => pg.evaluate(`(${fn})(${P}, ${JSON.stringify(arg ?? null)})`)
const clickButton = (text) => page.evaluate((t) => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith(t)).click(), text)
const now = (pg = page) => run((p) => ({ tool: p.state.activeTool, kept: p.state.toolKept, selected: p.state.selectedId, count: p.state.annotations.length, last: ((a) => a && { id: a.id, type: a.type, text: a.content?.text, replies: a.replies.map((r) => ({ text: r.text })) })(p.state.annotations.at(-1)), canUndo: p.state.canUndo, canRedo: p.state.canRedo }), null, pg)
const box = (pg = page) => pg.evaluate(() => document.querySelector('.pdfpv-note')?.getAttribute('aria-label') ?? null)
const pageBox = (pg = page) => pg.evaluate(() => { const r = document.querySelector('.pdfpv-page[data-page-number="1"]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
let pb
const at = (fx, fy) => ({ x: pb.x + pb.w * fx, y: pb.y + pb.h * fy })
async function drag(from, to, pg = page) { await pg.mouse.move(from.x, from.y); await pg.mouse.down(); await pg.mouse.move(to.x, to.y, { steps: 8 }); await pg.mouse.up(); await wait(400) }

await run(async (p) => { await p.clearAnnotations(); p.clearHistory(); p.setTool('select'); p.setLayoutMode('continuous'); p.goToPage(1) })
await wait(300)
pb = await pageBox()

// ----- The viewer's defaults: one drawing, then Select -----
await page.click('[data-tool="rectangle"]')
await wait()
let s = await now()
check('a single click on a tool: it is on, not kept', s.tool === 'rectangle' && !s.kept, s)
check('its title says how to keep it', (await page.$eval('[data-tool="ellipse"]', (b) => b.title)).includes('double-click to keep it'))
await drag(at(0.1, 0.1), at(0.25, 0.18))
s = await now()
check('after one rectangle: back to Select, the rectangle selected, the comment box open', s.tool === 'select' && s.selected === s.last?.id && s.last?.type === 'rectangle' && (await box()) === 'Comment', s)
await page.keyboard.press('Escape'); await wait()
s = await now()
check('Esc in the box: no comment, the rectangle stays', !(await box()) && s.count === 1 && s.last.replies.length === 0, s)
await run((p) => p.undo()); await wait()
check('one Undo takes the drawing away (one step)', (await now()).count === 0)
await run((p) => p.redo()); await wait()

// ----- Double-click keeps a tool -----
await page.click('[data-tool="ellipse"]', { count: 2 })
await wait()
s = await now()
const kept = await page.$eval('[data-tool="ellipse"]', (b) => ({ dot: b.classList.contains('is-kept'), after: getComputedStyle(b, '::after').content, title: b.title }))
check('double-click: the tool is kept, the button shows a dot and "kept"', s.tool === 'ellipse' && s.kept && kept.dot && kept.after !== 'none' && kept.title.includes('kept'), { s, kept })
await drag(at(0.3, 0.1), at(0.45, 0.18))
await page.keyboard.press('Escape'); await wait()
await drag(at(0.5, 0.1), at(0.65, 0.18))
s = await now()
check('a kept tool: two ellipses, the tool stays, the box asks each time', s.tool === 'ellipse' && s.kept && s.count === 3 && s.last.type === 'ellipse' && (await box()) === 'Comment', s)
await page.keyboard.press('Escape'); await wait()
await page.keyboard.press('Escape'); await wait()
s = await now()
check('Esc closes the box, Esc deselects; the tool is still kept', s.tool === 'ellipse' && s.kept && s.selected === null, s)
await page.keyboard.press('Escape'); await wait()
s = await now()
check('Esc with nothing selected: back to Select, not kept, no dot', s.tool === 'select' && !s.kept && !(await page.$('[data-tool="ellipse"].is-kept')), s)
await page.click('[data-tool="arrow"]', { count: 2 }); await wait()
await page.click('[data-tool="rectangle"]'); await wait()
s = await now()
check('a single click on another tool ends the keeping', s.tool === 'rectangle' && !s.kept, s)

// ----- Tools that stay or go back without the box -----
await run((p) => p.setTool('freehand')); await wait()
await drag(at(0.1, 0.3), at(0.2, 0.34))
await drag(at(0.1, 0.36), at(0.2, 0.4))
s = await now()
check('the freehand pen stays on for several strokes, without the box', s.tool === 'freehand' && s.last.type === 'freehand' && s.count === 5 && !(await box()), s)

await run((p) => p.setTool('comment')); await wait()
await page.mouse.click(at(0.7, 0.3).x, at(0.7, 0.3).y); await wait(250)
await page.keyboard.type('A pin'); await page.keyboard.press('Enter'); await wait(300)
s = await now()
check('a comment pin: saved, then back to Select', s.last?.type === 'comment' && s.last.text === 'A pin' && s.tool === 'select', s)

await run((p) => p.setTool('text')); await wait()
await page.mouse.click(at(0.1, 0.5).x, at(0.1, 0.5).y); await wait(250)
await page.keyboard.type('Some words')
await page.mouse.click(at(0.6, 0.7).x, at(0.6, 0.7).y); await wait(300)
s = await now()
check('a text box: saved by a click outside, then back to Select, no comment box', s.last?.type === 'text' && s.tool === 'select' && !(await box()), s)

// ----- setTool(id, { keep: true }) -----
s = await run((p) => { const a = p.setTool('arrow', { keep: true }); const one = p.state.toolKept; p.setTool('select', { keep: true }); return { a, one, two: p.state.toolKept, got: p.getState().toolKept } })
check('setTool(id, { keep: true }) keeps it; Select is never kept', s.a === true && s.one === true && s.two === false && s.got === false, s)

// ----- keep-tool on: the old way -----
await clickButton('Keep tools'); await wait()
await run((p) => p.setTool('rectangle')); await wait()
await drag(at(0.6, 0.45), at(0.7, 0.5))
await page.keyboard.press('Escape'); await wait()
s = await now()
check('keep-tool on: the tool stays after a drawing', s.tool === 'rectangle', s)
await clickButton('Keep tools'); await wait()
await run((p) => p.setTool('select')); await wait()

// ----- comment-after-draw="required" -----
await clickButton('Comment required'); await wait()
let before = await now()
await run((p) => p.setTool('rectangle')); await wait()
await drag(at(0.3, 0.6), at(0.45, 0.66))
check('required: the box opens', (await box()) === 'Comment')
await page.keyboard.press('Escape'); await wait(300)
s = await now()
check('required + Esc: the drawing is taken back, and there is nothing to Redo', s.count === before.count && s.last?.id === before.last?.id && !s.canRedo && !(await box()), s)
await run((p) => p.setTool('rectangle')); await wait()
await drag(at(0.3, 0.6), at(0.45, 0.66))
await page.mouse.click(at(0.85, 0.85).x, at(0.85, 0.85).y); await wait(300)
s = await now()
check('required + a click elsewhere: taken back too', s.count === before.count && !s.canRedo, s)
await run((p) => p.setTool('rectangle')); await wait()
await drag(at(0.3, 0.6), at(0.45, 0.66))
await page.keyboard.type('Needed'); await page.keyboard.press('Enter'); await wait(300)
s = await now()
check('required + a comment: the drawing stays with it', s.count === before.count + 1 && s.last.replies[0]?.text === 'Needed' && s.tool === 'select', s)
await clickButton('Comment required'); await wait()

// ----- Building blocks: tools stay (keep-tool defaults to true there) -----
const blocks = await (await browser.createBrowserContext()).newPage()
watch(blocks, ' blocks')
await blocks.goto(`${BASE}/#/blocks`, { waitUntil: 'networkidle0' })
P = 'document.querySelector("#app").__vue_app__._instance.refs.viewer.annotator'
await blocks.waitForSelector('.pdfpv-page[data-page-number="1"]'); await wait(500)
await run(async (p) => { await p.clearAnnotations(); p.setTool('rectangle') }, null, blocks); await wait()
pb = await pageBox(blocks)
await drag(at(0.2, 0.2), at(0.3, 0.3), blocks)
await drag(at(0.4, 0.2), at(0.5, 0.3), blocks)
s = await now(blocks)
check('building blocks: the rectangle tool stays for two drawings', s.tool === 'rectangle' && s.count === 2, s)

// ----- mountPages(): the same, and keepTool: false through update() -----
const mount = await (await browser.createBrowserContext()).newPage()
watch(mount, ' mount')
await mount.goto(`${BASE}/mount.html`, { waitUntil: 'networkidle0' })
await mount.waitForSelector('.pdfpv-page[data-page-number="1"] canvas'); await wait(500)
P = 'window.annotator'
await run((p) => p.setTool('rectangle'), null, mount); await wait()
pb = await pageBox(mount)
await drag(at(0.2, 0.2), at(0.3, 0.3), mount)
s = await now(mount)
check('mountPages(): the tool stays by default', s.tool === 'rectangle' && s.count >= 1, s)
await mount.evaluate(() => window.pages.update({ keepTool: false })); await wait()
await drag(at(0.4, 0.2), at(0.5, 0.3), mount)
s = await now(mount)
check('mountPages() with keepTool: false: back to Select, the drawing selected', s.tool === 'select' && s.selected === s.last?.id, s)

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
