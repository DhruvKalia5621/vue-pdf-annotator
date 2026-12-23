// Comments: pin and note, editing, scrollToAnnotation, custom data.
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
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${P})`)
const comments = () => run((p) => p.state.annotations.filter((a) => a.type === 'comment').map((a) => ({ id: a.id, text: a.content.text, x: a.geometry.x, y: a.geometry.y, color: a.appearance.fillColor, author: a.author?.name ?? null, custom: a.custom })))
const undoCount = () => run(() => window.__ev.filter((e) => e.n === 'history-change').at(-1)?.payload.undoCount ?? 0)
const ctrl = async (key) => { await page.keyboard.down('Control'); await page.keyboard.press(key); await page.keyboard.up('Control'); await wait() }
const dom = () => page.evaluate(() => ({
  editor: !!document.querySelector('.pdfpv-note'),
  draftPin: !!document.querySelector('.pdfpv-pin.is-draft'),
  pins: document.querySelectorAll('.pdfpv-pin:not(.is-draft)').length,
  focus: document.activeElement?.hasAttribute('data-note-field') ? 'field' : document.activeElement?.className,
  menu: document.querySelector('.pdfpv-selmenu')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
}))

await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select'); p.setLayoutMode('continuous')
  window.__ev = []; p.on('*', (n, payload, m) => window.__ev.push({ n, payload, source: m.source }))
})
await wait()
const box = await page.evaluate(() => { const r = document.querySelector('.pdfpv-page[data-page-number="1"]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const at = (fx, fy) => ({ x: box.x + box.w * fx, y: box.y + box.h * fy })

// ----- The tool -----
s = null
var s = await page.$eval('.pdfpv-tool[aria-label="Comment"]', (b) => !b.disabled)
check('Comment tool is enabled in the toolbar', s, s)
await page.click('.pdfpv-tool[aria-label="Comment"]')
await wait()
s = await page.evaluate(() => document.querySelector('[data-style-title]')?.textContent.trim())
check('style bar: "New comment" with a Color control', s === 'New comment' && (await page.$('.pdfpv-stylebar [data-style-control="color"]')) !== null, s)

// ----- Place, Esc = nothing -----
const p1 = at(0.5, 0.3)
await page.mouse.click(p1.x, p1.y)
await wait(300)
s = await dom()
const evCount = await run(() => window.__ev.filter((e) => e.n === 'annotation-created').length)
check('click: draft pin + note box (focused), nothing created yet', s.editor && s.draftPin && s.focus === 'field' && evCount === 0 && (await comments()).length === 0, { ...s, evCount })
await page.keyboard.press('Escape')
await wait()
s = await dom()
check('Esc: box and draft pin gone, nothing created', !s.editor && !s.draftPin && (await comments()).length === 0, s)

// ----- Place, type, Enter -----
let undo0 = await undoCount()
await page.mouse.click(p1.x, p1.y)
await wait(300)
await page.keyboard.type('Fix this')
await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift')
await page.keyboard.type('typo')
await page.keyboard.press('Backspace'); await page.keyboard.type('o')
await page.keyboard.press('Enter')
await wait(300)
let c = await comments()
s = await dom()
const src = await run(() => window.__ev.filter((e) => e.n === 'annotation-created').at(-1)?.source)
check('Enter saves ONE comment with the note (Shift+Enter = new line), source user', c.length === 1 && c[0].text === 'Fix this\ntypo' && src === 'user', { c, src })
check('it is at the click point, by the current user, default amber pin', Math.abs(c[0].x - 0.5) < 0.005 && Math.abs(c[0].y - 0.3) < 0.005 && c[0].author && c[0].color === '#f59e0b', c[0])
check('one undo step', (await undoCount()) === undo0 + 1)
check('after saving: selected, menu shows the note + Edit / Color / Delete', s.pins === 1 && /Fix this typo/.test(s.menu ?? '') && /Edit/.test(s.menu) && /Color/.test(s.menu) && /Delete/.test(s.menu), s)
const pinBox = await page.$eval('.pdfpv-pin', (e) => { const r = e.getBoundingClientRect(); return { left: r.left, bottom: r.bottom, w: r.width, title: e.title } })
check('pin: tip (bottom-left) on the click point, 28px, hover shows the note', Math.abs(pinBox.left - p1.x) < 2 && Math.abs(pinBox.bottom - p1.y) < 2 && pinBox.w === 28 && pinBox.title === 'Fix this\ntypo', { pinBox, p1 })
const id1 = c[0].id
s = await run(`(p) => { const r = p.getAnnotationRect('${id1}'); const e = document.querySelector('.pdfpv-pin').getBoundingClientRect(); return { r, e: { left: e.left, top: e.top, width: e.width } } }`)
check('getAnnotationRect(comment) = the pin', Math.abs(s.r.left - s.e.left) < 1.5 && Math.abs(s.r.top - s.e.top) < 1.5 && s.r.width === 28, s)

// ----- Outside click: saves; on the page it does nothing else -----
const p2 = at(0.3, 0.55)
await page.mouse.click(p2.x, p2.y)
await wait(250)
await page.keyboard.type('Second note')
await page.mouse.click(at(0.7, 0.7).x, at(0.7, 0.7).y)
await wait(300)
c = await comments()
s = await dom()
check('click outside saves the note; that click does not start another pin', c.length === 2 && c[1].text === 'Second note' && !s.editor && !s.draftPin, { c, s })
await page.mouse.click(at(0.7, 0.7).x, at(0.7, 0.7).y)
await wait(250)
await page.mouse.click(at(0.2, 0.8).x, at(0.2, 0.8).y)
await wait(250)
c = await comments()
s = await dom()
check('empty box + click outside = nothing created', c.length === 2 && !s.editor, { n: c.length, s })
// Save button disabled while empty
await page.mouse.click(at(0.7, 0.7).x, at(0.7, 0.7).y); await wait(250)
s = await page.$eval('[data-note-action="save"]', (b) => b.disabled)
await page.keyboard.type('   ')
const s2 = await page.$eval('[data-note-action="save"]', (b) => b.disabled)
await page.click('[data-note-action="cancel"]'); await wait()
check('Save is disabled while the note is empty or blank; Cancel closes', s && s2 && !(await dom()).editor && (await comments()).length === 2, { s, s2 })

// ----- Comment tool on an existing pin: edit it -----
const pinCenter = async (id) => page.$eval(`.pdfpv-pin[data-annotation-id="${id}"]`, (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
let pc = await pinCenter(id1)
await page.mouse.click(pc.x, pc.y)
await wait(300)
s = await page.evaluate(() => document.querySelector('[data-note-field]')?.value)
check('Comment tool + click on a pin: edits its note', s === 'Fix this\ntypo' && (await comments()).length === 2, s)
await page.keyboard.press('Escape'); await wait()

// ----- Select tool: select, drag, double-click edit -----
await run((p) => p.setTool('select')); await wait()
undo0 = await undoCount()
pc = await pinCenter(id1)
await page.mouse.move(pc.x, pc.y)
await page.mouse.down()
await page.mouse.move(pc.x + 30, pc.y + 20, { steps: 5 })
const during = await dom()
await page.mouse.move(pc.x + 60, pc.y + 40, { steps: 5 })
await page.mouse.up()
await wait(300)
c = await comments()
s = await page.$eval(`.pdfpv-pin[data-annotation-id="${id1}"]`, (e) => e.classList.contains('is-selected'))
check('drag moves the pin (one undo step), menu hidden while dragging, selected after', c[0].x > 0.5 + 0.03 && c[0].y > 0.3 + 0.02 && (await undoCount()) === undo0 + 1 && during.menu === null && s, { c0: c[0], during: during.menu, s })

pc = await pinCenter(id1)
await page.mouse.click(pc.x, pc.y, { count: 2 })
await wait(300)
s = await dom()
check('double-click a pin: the note box opens (menu replaced)', s.editor && s.menu === null && s.focus === 'field', s)
undo0 = await undoCount()
await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control')
await page.keyboard.type('Fixed wording')
await page.keyboard.press('Backspace')
await page.keyboard.press('Delete')
await page.click('[data-note-action="save"]')
await wait(300)
c = await comments()
check('edit saved: note changed, one undo step, Backspace/Delete in the box did not delete the pin', c.length === 2 && c[0].text === 'Fixed wordin' && (await undoCount()) === undo0 + 1, c)
await ctrl('z')
c = await comments()
check('Ctrl+Z restores the old note', c[0].text === 'Fix this\ntypo', c[0])
await ctrl('y')

// Edit button in the menu
await run(`(p) => p.selectAnnotation('${id1}')`); await wait(300)
await page.click('.pdfpv-selmenu [data-menu-action="edit"]'); await wait(250)
s = await page.evaluate(() => document.querySelector('[data-note-field]')?.value)
check('menu Edit opens the box with the note', s === 'Fixed wordin', s)
await page.keyboard.press('Escape'); await wait()
check('Esc in the box: closed, nothing changed, still selected', (await comments())[0].text === 'Fixed wordin' && (await run((p) => p.state.selectedId)) === id1)

// Color via the menu panel (no stroke / opacity controls for comments)
await page.click('.pdfpv-selmenu [data-style-control="color"]'); await wait()
s = await page.evaluate(() => [...document.querySelectorAll('.pdfpv-selpanel [data-style-control]')].map((e) => e.dataset.styleControl))
await page.click('.pdfpv-selpanel [data-color="#2563eb"]'); await wait()
c = await comments()
const pinBg = await page.$eval(`.pdfpv-pin[data-annotation-id="${id1}"]`, (e) => getComputedStyle(e).backgroundColor)
check('Color panel: colors only; pin turns blue', s.length === 0 && c[0].color === '#2563eb' && pinBg === 'rgb(37, 99, 235)', { s, c0: c[0].color, pinBg })
await page.keyboard.press('Escape'); await wait()

// ----- Locked and read-only -----
await run(`(p) => p.updateAnnotation('${id1}', { readOnly: true })`); await wait(300)
s = await dom()
check('locked comment: note + "Locked", no buttons', /Fixed wordin/.test(s.menu ?? '') && /Locked/.test(s.menu) && !/Edit|Delete/.test(s.menu), s)
pc = await pinCenter(id1)
await page.mouse.click(pc.x, pc.y, { count: 2 }); await wait(250)
check('double-click a locked comment: no box', !(await dom()).editor)
await run(`(p) => { p.updateAnnotation('${id1}', { readOnly: false }); p.setReadOnly(true) }`); await wait(300)
s = await dom()
check('read-only viewer: selecting a comment still shows its note (Locked)', /Fixed wordin/.test(s.menu ?? '') && /Locked/.test(s.menu), s)
await run((p) => p.setReadOnly(false)); await wait()

// ----- Delete from the menu -----
const id2 = (await comments())[1].id
await run(`(p) => p.selectAnnotation('${id2}')`); await wait(300)
await page.click('.pdfpv-selmenu [data-menu-action="delete"]'); await wait()
check('Delete removes the comment', (await comments()).length === 1)

// ----- Custom data, list, scrollToAnnotation -----
await run(async (p) => {
  await p.addAnnotation({ id: 'far', type: 'comment', pageNumber: 4, geometry: { x: 0.6, y: 0.7 }, content: { text: 'On page four' }, custom: { threadId: 'th_981' } })
})
await wait(200)
await run((p) => p.updateAnnotation('far', { content: { text: 'On page 4' } }))
s = await run((p) => p.exportAnnotations().find((a) => a.id === 'far'))
check('custom data kept through an update and in the export', s.custom?.threadId === 'th_981' && s.content.text === 'On page 4' && s.geometry.width === 0, s)
s = await page.evaluate(() => [...document.querySelectorAll('.pdfpv-annotations li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()).find((t) => t.includes('On page 4')))
check('annotation list shows the note', /Comment/.test(s ?? '') && /On page 4/.test(s ?? ''), s)

const centered = () => run(`(p) => { const r = p.getAnnotationRect('far'); const a = document.querySelector('.pdfpv-scroll').getBoundingClientRect(); return r && { dy: Math.round(r.top + r.height / 2 - (a.top + a.height / 2)), visible: r.visible, sel: p.state.selectedId, page: p.state.currentPage } }`)
await run((p) => { p.selectAnnotation(null); p.goToPage(1) }); await wait(300)
s = await run(async (p) => [await p.scrollToAnnotation('far', { select: false }), await p.scrollToAnnotation('nope')])
const c1 = await centered()
check('scrollToAnnotation(id, { select: false }): true, centered, not selected; unknown id -> false', s[0] === true && s[1] === false && c1?.visible && Math.abs(c1.dy) < 3 && c1.sel === null && c1.page === 4, { s, c1 })
await run((p) => p.goToPage(1)); await wait(300)
await page.evaluate(() => [...document.querySelectorAll('.pdfpv-annotations li')].find((li) => li.textContent.includes('On page 4')).querySelector('button, [role="button"], div')?.click() ?? [...document.querySelectorAll('.pdfpv-annotations li')].find((li) => li.textContent.includes('On page 4')).click())
await wait(500)
const c2 = await centered()
const selSrc = await run(() => window.__ev.filter((e) => e.n === 'annotation-selected').at(-1)?.source)
check('clicking it in the list: selected (source user) and centered', c2?.visible && Math.abs(c2.dy) < 3 && c2.sel === 'far' && selSrc === 'user', { c2, selSrc })

// paged layout
await run((p) => { p.setLayoutMode('single'); p.goToPage(1) }); await wait(500)
s = await run((p) => p.scrollToAnnotation('far'))
await wait(100)
const c3 = await centered()
check('paged layout: scrollToAnnotation shows page 4 and the pin', s === true && c3?.visible && c3.page === 4 && c3.sel === 'far', { s, c3 })
await run((p) => p.setLayoutMode('continuous')); await wait(300)

// ----- Tool style: new pins take the chosen color -----
await run((p) => { p.setToolStyle('comment', { fillColor: '#16a34a' }); p.setTool('comment') }); await wait()
const p3 = at(0.2, 0.2)
await run((p) => p.goToPage(1)); await wait(300)
const box1 = await page.evaluate(() => { const r = document.querySelector('.pdfpv-page[data-page-number="1"]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
await page.mouse.click(box1.x + box1.w * 0.2, box1.y + box1.h * 0.2); await wait(250)
const draftBg = await page.$eval('.pdfpv-pin.is-draft', (e) => getComputedStyle(e).backgroundColor)
await page.keyboard.type('Green'); await page.keyboard.press('Enter'); await wait(300)
c = await comments()
check('tool style: draft and saved pin use the chosen color', draftBg === 'rgb(22, 163, 74)' && c.at(-1).color === '#16a34a' && c.at(-1).text === 'Green', { draftBg, c: c.at(-1) })
await run((p) => { p.setToolStyle('comment', null); p.setTool('select') })

// ----- Invalid input -----
s = await run(async (p) => [await p.addAnnotation({ type: 'comment', pageNumber: 1, geometry: {} }), (await p.addAnnotation({ type: 'comment', pageNumber: 1, geometry: { x: 2, y: -1 }, appearance: { fillColor: null } }))?.geometry, (await p.addAnnotation({ type: 'comment', pageNumber: 1, geometry: { x: 0.1, y: 0.1 }, appearance: { fillColor: null } }))?.appearance.fillColor])
check('bad geometry -> null; out-of-page point clamped; fillColor null -> default', s[0] === null && s[1].x === 1 && s[1].y === 0 && s[2] === '#f59e0b', s)

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
