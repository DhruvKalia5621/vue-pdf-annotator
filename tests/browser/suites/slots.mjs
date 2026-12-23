// The slots of the full viewer.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404') && !m.text().includes('readonly')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + extra}`) }
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' }); await wait(500)

// Mount a viewer with render-function slots into a fresh element
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h, ref } = await import(vueUrl)
  const { PdfAnnotatorViewer } = await import(`${window.__SRC}index.js`)
  window.__h = { createApp, h, ref, PdfAnnotatorViewer }
  window.__mount = (slots, props = {}) => {
    if (window.__app) window.__app.unmount()
    const host = document.createElement('div')
    host.style.height = '900px'
    document.body.append(host)
    const viewer = ref(null)
    window.__app = createApp({ render: () => h(PdfAnnotatorViewer, { ref: viewer, src: '/sample.pdf', user: { id: '1', name: 'Ana' }, ...props }, slots) })
    window.__app.mount(host)
    window.__viewer = viewer
  }
})
const P = 'window.__viewer.value.instance'

// ---- 1. toolbar slot ----
await page.evaluate(() => {
  const { h } = window.__h
  window.__mount({
    toolbar: ({ annotator, state }) => h('div', { class: 'my-toolbar' }, [
      h('span', { class: 'my-page' }, `p${state.currentPage}/${state.totalPages}`),
      h('button', { class: 'my-arrow', onClick: () => annotator.setTool('arrow') }, 'Arrow'),
    ]),
  })
}); await wait(1200)
check('#toolbar replaces the built-in toolbar', (await page.$$('.pdfpv-toolbar')).length === 0 && (await page.$$('.my-toolbar')).length === 1)
check('#toolbar gets live state', (await page.$eval('.my-page', (e) => e.textContent)) === 'p1/5', await page.$eval('.my-page', (e) => e.textContent))
await page.click('.my-arrow'); await wait(100)
check('#toolbar gets the instance (setTool works)', (await page.evaluate(`${P}.state.activeTool`)) === 'arrow')
check('other parts kept (sidebar, pages, comments)', (await page.$$('.pdfpv-sidebar')).length === 1 && (await page.$$('.pdfpv-pages')).length === 1 && (await page.$$('.pdfpv-rightpanel > .pdfpv-comments')).length === 1)

// ---- 2. annotation-item + empty-annotations ----
// Without the Annotations tab (the default) these slots cannot show: one warning says so.
await page.evaluate(() => {
  const { h } = window.__h
  window.__mount({ 'annotation-item': () => h('div', { class: 'my-item' }, 'x'), 'empty-annotations': () => h('p', { class: 'my-empty' }, 'none') })
}); await wait(800)
const told = problems.filter((t) => t.includes('#annotation-item and #empty-annotations slot is not shown'))
check('list slots without the Annotations tab: not shown, one warning that says how to add it', told.length === 1 && told[0].includes(":panel-tabs=\"['annotations', 'comments']\"") && (await page.$$('.my-empty')).length === 0, told.join('\n'))
const others = problems.filter((t) => !told.includes(t))
problems.length = 0
problems.push(...others)

await page.evaluate(() => {
  const { h } = window.__h
  window.__mount({
    'empty-annotations': ({ readOnly }) => h('p', { class: 'my-empty' }, `Nothing yet (ro=${readOnly})`),
    'annotation-item': ({ annotation, selected, locked, label, icon, snippet, select, remove }) =>
      h('div', { class: ['my-item', { 'my-selected': selected }] }, [
        h('span', { class: 'my-label', onClick: select }, `${label}|${icon}|${annotation.author?.name}|${snippet}|locked=${locked}`),
        h('button', { class: 'my-remove', onClick: remove }, 'x'),
        h('button', { class: 'my-mutate', onClick: () => { annotation.pageNumber = 99 } }, 'm'),
      ]),
  }, { panelTabs: ['annotations', 'comments'] })
}); await wait(1200)
check('#empty-annotations replaces the empty message', (await page.$eval('.my-empty', (e) => e.textContent)) === 'Nothing yet (ro=false)')
await page.evaluate(`${P}.addAnnotation({ type: 'text', pageNumber: 2, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.05 }, content: { text: 'Fix typo' }, author: { id: '1', name: 'Ana' } })`)
await page.evaluate(`${P}.addAnnotation({ type: 'rectangle', pageNumber: 1, readOnly: true, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 } })`)
await wait(200)
const labels = await page.$$eval('.my-label', (els) => els.map((e) => e.textContent))
check('#annotation-item renders each row (sorted by page) with its data', labels.length === 2 && labels[0] === 'Rectangle|square|undefined||locked=true' && labels[1] === 'Text|text|Ana|Fix typo|locked=false', JSON.stringify(labels))
check('rows keep the library <li> wrapper', (await page.$$('li.pdfpv-annot-item > .my-item')).length === 2)
await (await page.$$('.my-label'))[1].click(); await wait(300)
check('select() selects and goes to its page', (await page.evaluate(`${P}.state.selectedAnnotation?.type`)) === 'text' && (await page.evaluate(`${P}.state.currentPage`)) === 2)
check('selected flag updates + li gets is-selected', (await page.$$('.my-item.my-selected')).length === 1 && (await page.$$('li.pdfpv-annot-item.is-selected')).length === 1)
await (await page.$$('.my-mutate'))[1].click(); await wait(100)
check('annotation in slot is read-only (no change)', (await page.evaluate(`${P}.state.annotations.find(a => a.type === 'text').pageNumber`)) === 2)
await (await page.$$('.my-remove'))[0].click(); await wait(150)
check('remove() respects locks (locked rect stays)', (await page.evaluate(`${P}.state.annotations.length`)) === 2)
await (await page.$$('.my-remove'))[1].click(); await wait(150)
check('remove() deletes', (await page.evaluate(`${P}.state.annotations.length`)) === 1)

// ---- 3. loading / error / empty ----
await page.evaluate(() => {
  const { h } = window.__h
  window.__mount({ error: ({ message }) => h('b', { class: 'my-error' }, 'ERR: ' + message) }, { src: '' })
}); await wait(600)
check('#empty not given -> default "No PDF selected."', (await page.$eval('.pdfpv-pages', (e) => e.textContent)).includes('No PDF selected.'))
await page.evaluate(`${P}.load('/does-not-exist.pdf')`); await wait(800)
check('#error gets the message', (await page.$eval('.pdfpv-pages', (e) => e.textContent)).includes('ERR: The PDF could not be found'), await page.$eval('.pdfpv-pages', (e) => e.textContent))
await page.evaluate(() => {
  const { h } = window.__h
  window.__mount({
    loading: () => h('i', { class: 'my-loading' }, 'Opening…'),
    empty: () => h('i', { class: 'my-nopdf' }, 'Pick a file'),
  }, { src: '' })
}); await wait(400)
check('#empty replaces the no-PDF message', (await page.$$('.my-nopdf')).length === 1)
const sawLoading = page.waitForSelector('.my-loading', { timeout: 3000 }).then(() => true, () => false)
await page.evaluate(`${P}.load('/sample.pdf')`)
check('#loading shown while opening', await sawLoading)
await wait(1200)
check('pages render after loading', (await page.$$('.pdfpv-page')).length > 0)

// ---- 4. whole panels ----
await page.evaluate(() => {
  const { h } = window.__h
  window.__mount({
    sidebar: ({ state }) => h('div', { class: 'my-sidebar' }, `pages: ${state.totalPages}`),
    'annotation-panel': ({ state }) => h('div', { class: 'my-panel' }, `markups: ${state.annotations.length}`),
  })
}); await wait(1200)
check('#sidebar replaces the left panel', (await page.$$('.pdfpv-sidebar')).length === 0 && (await page.$eval('.my-sidebar', (e) => e.textContent)) === 'pages: 5')
check('#annotation-panel replaces the right panel', (await page.$$('.pdfpv-annotations')).length === 0 && (await page.$eval('.my-panel', (e) => e.textContent)) === 'markups: 0')
const order = await page.evaluate(() => ['.my-sidebar', '.pdfpv-pages', '.my-panel'].map((s) => document.querySelector(s).getBoundingClientRect().x))
check('panel order kept: left, pages, right', order[0] < order[1] && order[1] < order[2], JSON.stringify(order))
const headerButtons = await page.$$('.pdfpv-header button')
for (const button of headerButtons) await button.click()
await wait(200)
const hidden = await page.evaluate(() => ['.pdfpv-slot-panel--left', '.pdfpv-slot-panel--right'].map((s) => getComputedStyle(document.querySelector(s)).display))
check('header toggles hide the slotted panels', hidden.every((d) => d === 'none'), JSON.stringify(hidden))

// ---- 5. no slots: all defaults ----
await page.evaluate(() => window.__mount({})); await wait(1200)
check('without slots: built-in toolbar, sidebar and comments; no annotation list by default', (await page.$$('.pdfpv-toolbar')).length === 1 && (await page.$$('.pdfpv-sidebar')).length === 1 && (await page.$$('.pdfpv-annotations:not(.pdfpv-comments)')).length === 0 && (await page.$$('.pdfpv-comments')).length === 1 && (await page.$$('[data-panel-tab]')).length === 0)
check('without slots: no slot wrappers', (await page.$$('.pdfpv-slot-panel')).length === 0)

check('no console errors / warnings', problems.length === 0, problems.join('\n'))
console.log(`\n${failures} failure(s)`)
await browser.close()
