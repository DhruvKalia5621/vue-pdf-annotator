// "One job each": the bar over the pages styles what you draw next; the menu next to a
// selected mark styles that mark (its panel has everything the bar had for it). A mark
// with no comment yet (just drawn, say) is styled by both, until it gets one.
// And four things that were shown or offered twice, or looked alike.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1100 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 900))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn, arg) => page.evaluate(`(${fn})(${P}, ${JSON.stringify(arg ?? null)})`)
const bar = () => page.evaluate(() => {
  const el = document.querySelector('.pdfpv-stylebar')
  return el ? { title: el.querySelector('[data-style-title]')?.textContent.replace(/\s+/g, ' ').trim(), locked: !!el.querySelector('.pdfpv-stylebar__locked') } : null
})
const menuText = () => page.evaluate(() => document.querySelector('.pdfpv-selmenu')?.textContent.replace(/\s+/g, ' ').trim() ?? null)
const openPanel = async () => { await page.click('.pdfpv-selmenu [data-style-control="color"]'); await wait() }
const closePanel = async () => { await page.keyboard.press('Escape'); await wait(150) }
const look = (id) => run((p, a) => p.getAnnotation(a).appearance, id)
const pressed = (selector) => page.evaluate((s) => document.querySelector(s)?.getAttribute('aria-pressed') ?? null, selector)

await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select')
  const add = (a) => p.addAnnotation({ pageNumber: 1, ...a })
  await add({ id: 'rect', type: 'rectangle', geometry: { x: 0.1, y: 0.35, width: 0.25, height: 0.1 } })
  await add({ id: 'arrow', type: 'arrow', geometry: { points: [{ x: 0.5, y: 0.5 }, { x: 0.7, y: 0.42 }] } })
  await add({ id: 'tbox', type: 'text', geometry: { x: 0.5, y: 0.25, width: 0.3, height: 0.05 }, content: { text: 'A text box' } })
  await add({ id: 'pin', type: 'comment', geometry: { x: 0.4, y: 0.6 }, content: { text: 'Hello' } })
  await add({ id: 'lock', type: 'rectangle', geometry: { x: 0.1, y: 0.66, width: 0.2, height: 0.06 }, readOnly: true })
  await p.addReply('tbox', 'Make it bigger')
  p.selectAnnotation(null)
})
await wait(500)

// ===================== The bar over the pages: what you draw next =====================
for (const id of ['pin', 'tbox']) {
  await run((p, a) => p.selectAnnotation(a), id); await wait()
  const s = { bar: await bar(), menu: await menuText() }
  check(`selected ${id} (it has a comment): no bar over the pages, the menu next to it has Color`, s.bar === null && /Color/.test(s.menu ?? ''), s)
}
await run((p) => p.selectAnnotation('rect')); await wait()
let s = { bar: await bar(), menu: await menuText() }
check('selected rect, no comment yet: the bar shows it too, and the menu has Color', s.bar?.title === 'Rectangle' && /Color/.test(s.menu ?? ''), s)
await page.click('.pdfpv-stylebar [data-width="6"]'); await wait()
check('the bar changes it', (await look('rect')).strokeWidth === 6)
await run((p) => p.undo()); await wait()
await run((p) => p.addReply('rect', 'Check this')); await wait()
s = { bar: await bar(), menu: await menuText() }
check('once it has a comment: the bar goes, the menu stays', s.bar === null && /Color/.test(s.menu ?? ''), s)
await run((p) => p.selectAnnotation('lock')); await wait()
s = { bar: await bar(), menu: await menuText() }
check('a locked mark with no comment: "Locked" once, in the menu (no bar)', s.bar === null && s.menu === 'Locked', s)

// Just drawn: the bar shows the new mark while the comment box asks for a comment
await run((p) => { p.selectAnnotation(null); p.setTool('rectangle') }); await wait()
const pb = await page.evaluate(() => { const r = document.querySelector('.pdfpv-page[data-page-number="1"]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
await page.mouse.move(pb.x + pb.w * 0.6, pb.y + pb.h * 0.05); await page.mouse.down(); await page.mouse.move(pb.x + pb.w * 0.8, pb.y + pb.h * 0.1, { steps: 8 }); await page.mouse.up(); await wait(500)
s = { bar: await bar(), box: await page.evaluate(() => !!document.querySelector('.pdfpv-note')), tool: await run((p) => p.state.activeTool) }
check('just drawn, the comment box open: the bar shows the new rectangle', s.bar?.title === 'Rectangle' && s.box && s.tool === 'select', s)
await page.keyboard.type('Looks good'); await page.keyboard.press('Enter'); await wait(400)
s = { bar: await bar(), menu: await menuText(), replies: await run((p) => p.getSelectedAnnotation()?.replies.length) }
check('the comment sent: the bar goes, the menu is there', s.bar === null && s.replies === 1 && /Color/.test(s.menu ?? ''), s)
await run((p) => { p.deleteAnnotation(p.state.selectedId); p.selectAnnotation(null) }); await wait()

await run((p) => { p.selectAnnotation(null); p.setTool('freehand') }); await wait()
await run((p) => p.selectAnnotation('pin')); await wait()
s = { bar: await bar(), menu: await menuText(), tool: await run((p) => p.state.activeTool) }
check('pen on, then a pin selected: the bar shows the pen, the menu the pin', s.tool === 'freehand' && /^New freehand/.test(s.bar?.title ?? '') && /Color/.test(s.menu ?? ''), s)
await run((p) => { p.selectAnnotation(null); p.setTool('select') }); await wait()

// ===================== The menu's panel: everything the bar had =====================
await run((p) => p.selectAnnotation('rect')); await wait()
await openPanel()
s = await page.evaluate(() => ({ title: document.querySelector('.pdfpv-selpanel__title')?.textContent.trim(), parts: [...document.querySelectorAll('.pdfpv-selpanel [data-color-part]')].map((b) => `${b.textContent.trim()}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`) }))
check('the panel is "Color and style"; a rectangle has Line* and Fill', s.title === 'Color and style' && JSON.stringify(s.parts) === '["Line*","Fill"]', s)
await page.click('.pdfpv-selpanel [data-color="#2563eb"]'); await wait()
let a = await look('rect')
check('Line: a colour for the line, and the fill follows (it had the same colour)', a.strokeColor === '#2563eb' && a.fillColor === '#2563eb', a)
await page.click('.pdfpv-selpanel [data-color-part="fillColor"]'); await wait()
s = await page.evaluate(() => ({ none: !!document.querySelector('.pdfpv-selpanel [data-color="none"]'), cur: document.querySelector('.pdfpv-selpanel .is-current')?.dataset.color }))
check('Fill tab: a "None" colour, and the fill colour is marked', s.none && s.cur === '#2563eb', s)
await page.click('.pdfpv-selpanel [data-color="#facc15"]'); await wait()
a = await look('rect')
check('Fill: its own colour, the line keeps its own', a.fillColor === '#facc15' && a.strokeColor === '#2563eb', a)
await page.click('.pdfpv-selpanel [data-color-part="strokeColor"]'); await wait()
await page.click('.pdfpv-selpanel [data-color="#16a34a"]'); await wait()
a = await look('rect')
check('a fill with a colour of its own does not follow the line', a.strokeColor === '#16a34a' && a.fillColor === '#facc15', a)
s = await page.evaluate(() => !!document.querySelector('.pdfpv-selpanel [data-style-control="fill-opacity"]'))
check('a fill strength slider while there is a fill', s)
await page.$eval('.pdfpv-selpanel [data-style-control="fill-opacity"]', (e) => { e.value = '0.5'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) })
await wait()
a = await look('rect')
check('fill strength saved', Math.abs(a.fillOpacity - 0.5) < 1e-9, a)
await page.click('.pdfpv-selpanel [data-color-part="fillColor"]'); await wait()
await page.click('.pdfpv-selpanel [data-color="none"]'); await wait()
a = await look('rect')
s = await page.evaluate(() => ({ slider: !!document.querySelector('.pdfpv-selpanel [data-style-control="fill-opacity"]'), cur: document.querySelector('.pdfpv-selpanel .is-current')?.dataset.color }))
check('Fill "None": no fill, the strength slider goes, None is marked', a.fillColor === null && !s.slider && s.cur === 'none', { a, s })
await closePanel()

await run((p) => p.selectAnnotation('arrow')); await wait()
await openPanel()
s = await page.evaluate(() => ({ parts: document.querySelectorAll('.pdfpv-selpanel [data-color-part]').length, start: document.querySelector('.pdfpv-selpanel [data-style-control="start"]')?.getAttribute('aria-pressed'), end: document.querySelector('.pdfpv-selpanel [data-style-control="end"]')?.getAttribute('aria-pressed') }))
check('arrow: one set of colours, arrowheads start off and end on', s.parts === 0 && s.start === 'false' && s.end === 'true', s)
await page.click('.pdfpv-selpanel [data-style-control="start"]'); await wait()
await page.click('.pdfpv-selpanel [data-style-control="end"]'); await wait()
a = await look('arrow')
check('arrowheads: start on, end off', a.startStyle === 'arrow' && a.endStyle === 'none', a)
await closePanel()

await run((p) => p.selectAnnotation('tbox')); await wait()
await openPanel()
s = await page.evaluate(() => ({ parts: [...document.querySelectorAll('.pdfpv-selpanel [data-color-part]')].map((b) => b.textContent.trim()), border: !!document.querySelector('.pdfpv-selpanel [data-border-width]') }))
check('text box: Text, Background and Border; no border width without a border', JSON.stringify(s.parts) === '["Text","Background","Border"]' && !s.border, s)
await page.click('.pdfpv-selpanel [data-font="serif"]'); await wait()
await page.click('.pdfpv-selpanel [data-style-control="bold"]'); await wait()
await page.click('.pdfpv-selpanel [data-style-control="italic"]'); await wait()
await page.click('.pdfpv-selpanel [data-align="center"]'); await wait()
a = await look('tbox')
check('font, bold, italic and alignment from the panel', a.fontFamily === 'serif' && a.bold === true && a.italic === true && a.textAlign === 'center', a)
check('the pressed buttons follow', (await pressed('.pdfpv-selpanel [data-font="serif"]')) === 'true' && (await pressed('.pdfpv-selpanel [data-align="center"]')) === 'true' && (await pressed('.pdfpv-selpanel [data-style-control="bold"]')) === 'true')
await page.click('.pdfpv-selpanel [data-color-part="fillColor"]'); await wait()
s = await page.evaluate(() => document.querySelector('.pdfpv-selpanel .is-current')?.dataset.color)
check('Background starts as None', s === 'none', s)
await page.click('.pdfpv-selpanel [data-color="#facc15"]'); await wait()
await page.click('.pdfpv-selpanel [data-color-part="strokeColor"]'); await wait()
await page.click('.pdfpv-selpanel [data-color="#2563eb"]'); await wait()
a = await look('tbox')
check('a background and a border colour, the text colour kept', a.fillColor === '#facc15' && a.strokeColor === '#2563eb' && a.textColor === '#000000', a)
await page.click('.pdfpv-selpanel [data-border-width="3"]'); await wait()
a = await look('tbox')
check('a border brings the border width row: 3 px', a.strokeWidth === 3, a)
await closePanel()

// ===================== C. A colour that is not in the list =====================
await run((p) => p.selectAnnotation('pin')); await wait()
await openPanel()
s = await page.evaluate(() => { const c = document.querySelector('.pdfpv-selpanel__custom'); return { listed: !!document.querySelector('.pdfpv-selpanel__swatch.is-current[data-color]'), custom: c?.classList.contains('is-current'), bg: c && getComputedStyle(c).backgroundColor } })
check('the amber pin: the custom colour button shows it, marked', !s.listed && s.custom && s.bg === 'rgb(245, 158, 11)', s)
await page.click('.pdfpv-selpanel [data-color="#2563eb"]'); await wait()
s = await page.evaluate(() => ({ cur: document.querySelector('.pdfpv-selpanel .is-current')?.dataset.color, custom: document.querySelector('.pdfpv-selpanel__custom').classList.contains('is-current') }))
check('a listed colour: that one is marked, the custom button is not', s.cur === '#2563eb' && !s.custom, s)
await closePanel()
await run((p) => p.selectAnnotation(null)); await wait()

// ===================== A. The page count once =====================
s = await page.evaluate(() => ({ meta: document.querySelector('.pdfpv-header__meta')?.textContent ?? null, toolbar: document.querySelector('.pdfpv-toolbar__text')?.textContent.trim() }))
check('the header has no "5 pages": the toolbar says "of 5"', s.meta === null && /^of \d+$/.test(s.toolbar ?? ''), s)

// ===================== B. The comment count in the tabs, not the heading =====================
s = await page.evaluate(() => ({ heading: document.querySelector('.pdfpv-comments .pdfpv-annotations__title')?.textContent.trim(), tabs: [...document.querySelectorAll('.pdfpv-comments__filter')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()) }))
check('the comments heading has no number; the tabs count', s.heading === 'Comments' && /^Open \d+$/.test(s.tabs[0] ?? ''), s)

// ===================== D. Text marks: the menu shows the colours the bar sets =====================
await run((p) => p.setTool('text-select'))
await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span', { timeout: 5000 })
await wait(300)
const span = await page.evaluate(() => { const e = [...document.querySelectorAll('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span')].filter((x) => x.textContent.trim())[6]; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
await page.mouse.move(span.x + 2, span.y + span.h / 2); await page.mouse.down(); await page.mouse.move(span.x + span.w * 0.5, span.y + span.h / 2, { steps: 10 }); await page.mouse.up(); await wait(500)
const dots = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-text-action]')].map((b) => [b.dataset.textAction, b.querySelector('.pdfpv-selmenu__dot') ? getComputedStyle(b.querySelector('.pdfpv-selmenu__dot')).backgroundColor : null])))
s = await dots()
check('each mark button has a dot in the colour of the next mark', s.highlight === 'rgb(250, 204, 21)' && s.underline === 'rgb(37, 99, 235)' && s.strikeout === 'rgb(225, 29, 72)' && s.replace === 'rgb(225, 29, 72)', s)
await run((p) => p.setToolStyle('highlight', { fillColor: '#16a34a' })); await wait()
s = await dots()
check('a new highlight colour in the bar: the dot follows', s.highlight === 'rgb(22, 163, 74)', s)
await run((p) => { p.setToolStyle('highlight', null); p.setTool('select') }); await wait()

// ===================== The menu turned off or replaced: the bar keeps the selection =====================
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h, ref } = await import(vueUrl)
  const { PdfAnnotatorViewer } = await import(`${window.__SRC}index.js`)
  window.__mount = (kind, props = {}) => {
    if (window.__app) { window.__app.unmount(); window.__host.remove() }
    const host = document.createElement('div')
    host.style.height = '1000px'
    document.body.append(host)
    window.__host = host
    const viewer = ref(null)
    const slots = {
      menu: { 'selection-menu': (m) => [h('button', { class: 'my-fade' }, 'Fade')] },
      popover: { 'selection-popover': (m) => h('div', { class: 'my-pop' }, 'Mine') },
      toolbar: { toolbar: () => h('div', { class: 'my-toolbar' }, 'My toolbar') },
    }[kind]
    window.__app = createApp({ render: () => h(PdfAnnotatorViewer, { ref: viewer, src: '/sample.pdf', ...props }, slots) })
    window.__app.mount(host)
    window.__viewer = viewer
  }
})
P = 'window.__viewer.value.instance'
const mount = async (kind, props = {}) => {
  await page.evaluate((k, pr) => window.__mount(k, pr), kind, props)
  await page.waitForFunction(() => window.__viewer.value?.instance?.state.totalPages > 0, { timeout: 8000 }).catch(() => {})
  await wait(600)
  await run(async (p) => { await p.addAnnotation({ id: 's1', type: 'ellipse', pageNumber: 1, geometry: { x: 0.3, y: 0.15, width: 0.2, height: 0.1 } }); p.selectAnnotation('s1') })
  await wait(350)
}
for (const [kind, props, label] of [[null, { showSelectionMenu: false }, ':show-selection-menu="false"'], ['menu', {}, '#selection-menu'], ['popover', {}, '#selection-popover']]) {
  await mount(kind, props)
  s = await bar()
  check(`${label}: the bar over the pages keeps styling the selected mark`, s?.title === 'Ellipse', s)
}
await mount('toolbar')
s = await page.evaluate(() => document.querySelector('.pdfpv-header__meta')?.textContent.trim() ?? null)
check('a toolbar of your own (#toolbar): the header shows "5 pages" again', /^\d+ pages?$/.test(s ?? ''), s)

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
