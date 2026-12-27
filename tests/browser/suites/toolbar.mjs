// The full viewer's toolbar (three areas, the zoom and layout menus), the header's page count,
// and the floating style bar (shown only when there is something to style, without moving the pages).
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn, arg) => page.evaluate(`(${fn})(${P}, ${JSON.stringify(arg ?? null)})`)
const ZOOM = '.pdfpv-toolbar__zoom'
const LAYOUT = '.pdfpv-toolbar__layout'
const menu = (root) => page.evaluate((r) => {
  const el = document.querySelector(r)
  const button = el.querySelector('.pdfpv-menu__button')
  const list = el.querySelector('[role="listbox"]')
  return {
    expanded: button.getAttribute('aria-expanded'),
    label: button.getAttribute('aria-label'),
    text: button.textContent.trim(),
    open: !!list,
    options: list ? [...list.querySelectorAll('[role="option"]')].map((o) => o.dataset.value) : [],
    selected: list?.querySelector('[aria-selected="true"]')?.dataset.value ?? null,
    focused: document.activeElement === button ? 'button' : document.activeElement?.dataset?.value ?? null,
  }
}, root)
const pagesTop = () => page.evaluate(() => document.querySelector('.pdfpv-page[data-page-number="1"]').getBoundingClientRect().top)

await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select'); p.setLayoutMode('continuous'); p.setZoom('fit-width'); p.goToPage(1)
  window.__ev = []; p.on('*', (n, payload, m) => window.__ev.push(`${n}:${m.source}`))
})
await wait(400)

// ----- The toolbar: three areas on one row -----
let s = await page.evaluate(() => {
  const bar = document.querySelector('.pdfpv-toolbar')
  const areas = [...bar.querySelectorAll(':scope > .pdfpv-toolbar__area')].map((a) => [...a.classList].find((c) => c.includes('--')).split('--')[1])
  const tools = document.querySelector('.pdfpv-toolbar__area--center .pdfpv-toolbar__tools')
  return { areas, height: bar.getBoundingClientRect().height, tools: tools?.querySelectorAll('[data-tool]').length ?? 0, oldSelect: !!bar.querySelector('select'), layoutButtons: bar.querySelectorAll('[data-layout]').length }
})
check('toolbar has three areas: start, center, end', JSON.stringify(s.areas) === '["start","center","end"]', s)
check('the drawing tools sit in one group in the middle', s.tools >= 5, s)
check('no browser <select> and no row of layout buttons left', !s.oldSelect && s.layoutButtons === 0, s)
check('toolbar is one row at 1500 px', s.height < 60, s)

// ----- The header leaves the page count to the toolbar ("of 5") -----
s = await page.evaluate(() => ({ meta: document.querySelector('.pdfpv-header__meta')?.textContent.trim() ?? null, toolbar: document.querySelector('.pdfpv-toolbar__text')?.textContent.trim() }))
const total = await run((p) => p.state.totalPages)
check('the page count once: in the toolbar, not the header', s.meta === null && s.toolbar === `of ${total}`, { ...s, total })

// ----- Zoom menu with the mouse -----
s = await menu(ZOOM)
check('zoom menu closed, shows "Fit width"', s.expanded === 'false' && !s.open && s.text === 'Fit width' && s.label === 'Zoom level: Fit width', s)
await page.click(`${ZOOM} .pdfpv-menu__button`); await wait()
s = await menu(ZOOM)
check('click opens the zoom list (aria-expanded, the current one ticked and focused)', s.expanded === 'true' && s.open && s.selected === 'fit-width' && s.focused === 'fit-width' && s.options.includes('1.5') && s.options.includes('fit-page'), s)
await page.click(`${ZOOM} [data-value="1.5"]`); await wait()
s = { ...(await menu(ZOOM)), scale: await run((p) => p.state.scale), ev: await page.evaluate(() => window.__ev.filter((e) => e.startsWith('zoom-change'))) }
check('choosing 150% zooms (source user), closes the list, focus back on the button', s.scale === 1.5 && !s.open && s.text === '150%' && s.focused === 'button' && s.ev.at(-1) === 'zoom-change:user', s)

// ----- Zoom menu with the keyboard -----
await page.keyboard.press('ArrowDown'); await wait()
s = await menu(ZOOM)
check('ArrowDown on the button opens it on the current choice', s.open && s.focused === '1.5', s)
await page.keyboard.press('Home'); await wait(80)
s = await menu(ZOOM)
check('Home goes to the first choice', s.focused === 'fit-width', s)
await page.keyboard.press('End'); await wait(80)
s = await menu(ZOOM)
check('End goes to the last choice', s.focused === s.options.at(-1), s)
await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await wait(80)
s = await menu(ZOOM)
check('ArrowDown moves to the next choice', s.focused === 'fit-page', s)
await page.keyboard.press('Enter'); await wait()
s = await menu(ZOOM)
check('Enter chooses it (Fit page), closes, focus back on the button', !s.open && s.text === 'Fit page' && s.focused === 'button', s)
await page.keyboard.press('Enter'); await wait()
check('Enter on the button opens it again', (await menu(ZOOM)).open)
await page.keyboard.press('Escape'); await wait()
s = await menu(ZOOM)
check('Esc closes without a change, focus back on the button', !s.open && s.text === 'Fit page' && s.focused === 'button', s)
await page.keyboard.press(' '); await wait()
await page.keyboard.press('Tab'); await wait()
check('Space opens it, Tab closes it', !(await menu(ZOOM)).open)

// A click somewhere else closes it.
await page.click(`${ZOOM} .pdfpv-menu__button`); await wait()
await page.click('.pdfpv-header__name'); await wait()
s = await menu(ZOOM)
check('a click outside closes the list', !s.open && s.expanded === 'false', s)

// Choosing the current choice changes nothing.
const before = await page.evaluate(() => window.__ev.length)
await page.click(`${ZOOM} .pdfpv-menu__button`); await wait()
await page.click(`${ZOOM} [data-value="fit-page"]`); await wait()
check('choosing the current choice sends no event', (await page.evaluate(() => window.__ev.length)) === before, await page.evaluate(() => window.__ev.slice(-3)))
await run((p) => p.setZoom('fit-width')); await wait(300)

// ----- Zooming in and out again: no sideways scrolling -----
// Page 1 is drawn at "Fit width", scrolled far away (its picture is freed), then 300% and 75%.
// A freed page once kept its old size on the screen: 75% then scrolled sideways.
await run((p) => p.goToPage(1)); await wait(800)
await run((p) => p.goToPage(4)); await wait(800)
await run((p) => p.setZoom(3)); await wait(800)
await page.click(`${ZOOM} .pdfpv-menu__button`); await wait()
await page.click(`${ZOOM} [data-value="0.75"]`); await wait(1000)
s = await page.evaluate(() => {
  const scroll = document.querySelector('.pdfpv-scroll')
  const tooBig = [...document.querySelectorAll('.pdfpv-page')].filter((p) => {
    const box = p.getBoundingClientRect(), picture = p.querySelector('.pdfpv-page__canvas').getBoundingClientRect()
    return picture.width > box.width + 1 || picture.height > box.height + 1
  })
  return { clientWidth: scroll.clientWidth, scrollWidth: scroll.scrollWidth, tooBig: tooBig.map((p) => p.dataset.pageNumber) }
})
check('fit width, 300%, then 75%: the pages do not scroll sideways', s.scrollWidth <= s.clientWidth + 1, s)
check('... and no page picture is larger than its page', s.tooBig.length === 0, s)
await run((p) => { p.setZoom('fit-width'); p.goToPage(1) }); await wait(300)

// ----- Layout menu -----
s = await menu(LAYOUT)
check('layout menu: icon only, named for screen readers', s.text === '' && s.label === 'Page layout: Continuous scroll', s)
await page.click(`${LAYOUT} .pdfpv-menu__button`); await wait()
s = await menu(LAYOUT)
check('layout list has the four layouts, Continuous ticked', s.open && s.options.length === 4 && s.selected === 'continuous', s)
const listBox = await page.evaluate(() => { const l = document.querySelector('.pdfpv-toolbar__layout [role="listbox"]').getBoundingClientRect(); return { right: l.right, width: innerWidth } })
check('layout list stays inside the window (lines up with the right edge)', listBox.right <= listBox.width, listBox)
await page.click(`${LAYOUT} [data-value="facing"]`); await wait(400)
s = { ...(await menu(LAYOUT)), mode: await run((p) => p.state.layoutMode), ev: await page.evaluate(() => window.__ev.filter((e) => e.startsWith('layout-change')).at(-1)) }
check('choosing Two pages changes the layout (source user)', s.mode === 'facing' && !s.open && s.label === 'Page layout: Two pages' && s.ev === 'layout-change:user', s)
await run((p) => p.setLayoutMode('continuous')); await wait(400)

// Esc in a menu does not also clear the selection.
const id = await run(async (p) => (await p.addAnnotation({ type: 'rectangle', pageNumber: 1, geometry: { x: 0.2, y: 0.4, width: 0.2, height: 0.1 } })).id)
await run((p, a) => p.selectAnnotation(a), id); await wait()
await page.click(`${LAYOUT} .pdfpv-menu__button`); await wait()
await page.keyboard.press('Escape'); await wait()
check('Esc in a menu keeps the annotation selected', (await run((p) => p.state.selectedId)) === id && !(await menu(LAYOUT)).open)
await run((p) => p.selectAnnotation(null)); await wait()

// ----- The floating style bar -----
const bar = () => page.evaluate(() => {
  const el = document.querySelector('.pdfpv-stylebar')
  if (!el) return null
  const r = el.getBoundingClientRect()
  const stage = document.querySelector('.pdfpv__stage').getBoundingClientRect()
  return { floating: el.classList.contains('is-floating'), title: el.querySelector('[data-style-title]')?.textContent.trim(), height: r.height, insideStage: r.top >= stage.top && r.left >= stage.left && r.right <= stage.right, hint: !!el.querySelector('.pdfpv-stylebar__hint') }
})
const top0 = await pagesTop()
check('nothing to style: no style bar at all', (await bar()) === null)
await run((p) => p.setTool('rectangle')); await wait()
s = await bar()
check('a drawing tool shows the floating bar for it', s?.floating && s.title === 'New rectangle' && !s.hint, s)
check('the floating bar is one row, over the pages', s?.height < 56 && s.insideStage, s)
check('the pages did not move', Math.abs((await pagesTop()) - top0) < 1, { top0, now: await pagesTop() })
await page.click('.pdfpv-stylebar [data-style-control="line"]'); await wait()
await page.click('.pdfpv-color__panel [data-color="#2563eb"]'); await wait()
check('the floating bar works (the next rectangle\'s line colour)', (await run((p) => p.state.toolStyles.rectangle.strokeColor)) === '#2563eb')
await run((p) => { p.setToolStyle('rectangle', null); p.setTool('select') }); await wait()
check('back to Select: the bar goes', (await bar()) === null)
await run((p, a) => p.selectAnnotation(a), id); await wait()
s = { bar: await bar(), menu: await page.evaluate(() => !!document.querySelector('.pdfpv-selmenu [data-style-control="color"]')) }
check('selecting an annotation with no comment yet: the bar shows it, and the menu', s.bar?.floating && s.bar.title === 'Rectangle' && s.menu, s)
await run((p, a) => p.addReply(a, 'A comment'), id); await wait()
s = { bar: await bar(), menu: await page.evaluate(() => !!document.querySelector('.pdfpv-selmenu [data-style-control="color"]')) }
check('with a comment: no bar over the pages, the menu next to it styles it', s.bar === null && s.menu, s)
check('the pages still did not move', Math.abs((await pagesTop()) - top0) < 1)
await run((p) => p.setReadOnly(true)); await wait()
check('read-only: no style bar, even with a selection', (await bar()) === null)
await run((p) => { p.setReadOnly(false); p.selectAnnotation(null) }); await wait()
check('nothing selected again: the bar goes', (await bar()) === null)

// ----- Dark theme -----
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'dark').click()); await wait(300)
await page.click(`${ZOOM} .pdfpv-menu__button`); await wait()
s = await page.evaluate(() => ({ list: getComputedStyle(document.querySelector('.pdfpv-toolbar__zoom [role="listbox"]')).backgroundColor, tools: getComputedStyle(document.querySelector('.pdfpv-toolbar__tools')).backgroundColor }))
const dark = (c) => { const [r, g, b] = c.match(/\d+/g).map(Number); return r + g + b < 200 }
check('dark theme: the menu and the tools group are dark', dark(s.list) && dark(s.tools), s)
await page.keyboard.press('Escape')
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'light').click()); await wait(300)

// ----- Narrower windows -----
await page.setViewport({ width: 1200, height: 900 }); await wait(500)
s = await page.evaluate(() => ({ height: document.querySelector('.pdfpv-toolbar').getBoundingClientRect().height }))
check('toolbar still one row at 1200 px', s.height < 60, s)
await page.setViewport({ width: 700, height: 900 }); await wait(500)
s = await page.evaluate(() => { const t = document.querySelector('.pdfpv-toolbar'); return { scroll: t.scrollWidth, client: t.clientWidth } })
check('at 700 px the toolbar wraps instead of overflowing', s.scroll <= s.client + 1, s)
await page.setViewport({ width: 1500, height: 1000 }); await wait(400)

// ----- The style bar block on its own still shows its hint -----
await page.goto(`${BASE}/#/blocks`, { waitUntil: 'networkidle0' }); await wait(800)
s = await page.evaluate(() => ({ bar: !!document.querySelector('.pdfpv-stylebar:not(.is-floating)'), hint: document.querySelector('.pdfpv-stylebar__hint')?.textContent.trim() ?? null }))
check('<PdfStyleBar> on its own: always there, with the hint', s.bar && /Select an annotation/.test(s.hint ?? ''), s)
s = await page.evaluate(() => !!document.querySelector('.pdfpv-toolbar__zoom .pdfpv-menu__button') && !!document.querySelector('.pdfpv-toolbar__layout .pdfpv-menu__button'))
check('<PdfToolbar> on its own has both menus', s)

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
