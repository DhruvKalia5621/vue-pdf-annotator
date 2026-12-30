// The slots of the full viewer.
import { readFileSync } from 'node:fs'
import { BASE, LOCKED_PDF, launchBrowser } from '../support/setup.mjs'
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
    window.__host?.remove() // (else each viewer would sit 900 px lower than the one before)
    const host = (window.__host = document.createElement('div'))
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

// ---- 6. A slot that shows nothing (as a false v-if does): ours does not come back ----
// Vue shows a slot's own content when the slot given renders nothing; the viewer must not.
await page.evaluate(() => {
  const { h, ref } = window.__h
  window.__on = ref(false)
  const names = ['toolbar', 'style-bar', 'find-bar', 'replay-bar', 'selection-menu', 'text-selection-menu', 'text-insert-menu', 'annotation-item', 'empty-annotations']
  // Each shows its name while __on is true, and nothing (null) while it is false
  window.__mount(Object.fromEntries(names.map((name) => [name, () => (window.__on.value ? h('span', { class: 'mine', 'data-mine': name }, name) : null)])), { panelTabs: ['annotations', 'comments'], commentAfterDraw: false })
}); await wait(1200)
const ours = () => page.evaluate(() => ({
  toolbar: !!document.querySelector('.pdfpv-toolbar'),
  styleBar: !!document.querySelector('.pdfpv-stylebar'),
  findBar: !!document.querySelector('.pdfpv-findbar'),
  replayBar: !!document.querySelector('.pdfpv-replaybar'),
  menuBox: !!document.querySelector('.pdfpv-selmenu'),
  rows: document.querySelectorAll('li.pdfpv-annot-item').length,
  emptyList: document.querySelector('.pdfpv-annotations:not(.pdfpv-comments) .pdfpv-empty')?.textContent.trim() ?? null,
  mine: [...document.querySelectorAll('.mine')].map((e) => e.dataset.mine),
}))
let s = await ours()
check('empty #toolbar: no toolbar at all, not ours', !s.toolbar && s.mine.length === 0, JSON.stringify(s))
check('empty #empty-annotations: not our "No annotations yet"', s.emptyList === '', JSON.stringify(s.emptyList))
await page.evaluate(`${P}.setTool('rectangle')`); await wait(300)
check('empty #style-bar: not our style bar', !(await ours()).styleBar)
await page.evaluate(`${P}.setTool('select')`)
await page.evaluate(`${P}.openFind()`); await wait(300)
check('empty #find-bar: not our find bar', !(await ours()).findBar)
await page.evaluate(`${P}.closeFind()`)
const rectId = await page.evaluate(`(async () => {
  const a = await ${P}.addAnnotation({ type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 }, author: { id: '1', name: 'Ana' } })
  await ${P}.addAnnotation({ type: 'comment', pageNumber: 1, geometry: { x: 0.6, y: 0.2 }, content: { text: 'Look' }, author: { id: '1', name: 'Ana' } })
  return a.id
})()`); await wait(300)
check('empty #annotation-item: no rows, not ours', (await ours()).rows === 0, (await ours()).rows)
await page.evaluate(`${P}.startReplay()`); await wait(500)
check('empty #replay-bar: not our replay bar', !(await ours()).replayBar && (await page.evaluate(`${P}.state.replay.on`)))
await page.evaluate(`${P}.stopReplay()`); await wait(300)
await page.evaluate(`${P}.selectAnnotation(${JSON.stringify(rectId)})`); await wait(400)
check('empty #selection-menu: no menu box, not our buttons', !(await ours()).menuBox && (await page.evaluate(`${P}.state.selectedId`)) === rectId)
await page.keyboard.press('Escape'); await wait(200)
await page.evaluate(`${P}.setTool('text-select')`)
await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span'); await wait(300)
// Two words side by side on one line of page 1: drag over the first; then click on the space after it
const findWords = () => page.evaluate(() => {
  for (const span of document.querySelectorAll('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span')) {
    const text = span.firstChild?.textContent ?? ''
    const space = text.indexOf(' ', 2)
    if (span.getBoundingClientRect().width < 40 || space < 0 || !/\S/.test(text.slice(space + 1))) continue
    const at = (from, to) => { const r = document.createRange(); r.setStart(span.firstChild, from); r.setEnd(span.firstChild, to); return r.getBoundingClientRect().toJSON() }
    return { word: at(0, space), gap: at(space, space + 1) }
  }
  return null
})
let words = await findWords()
// (Esc with nothing selected goes back to the Select tool: choose Select text each time)
const textTool = async () => { await page.evaluate(`${P}.setTool('text-select')`); await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span'); await wait(200) }
const dragWord = async () => {
  await textTool()
  await page.mouse.move(words.word.x + 1, words.word.y + words.word.height / 2); await page.mouse.down()
  await page.mouse.move(words.word.right - 1, words.word.y + words.word.height / 2, { steps: 8 }); await page.mouse.up(); await wait(500)
}
const clickGap = async () => { await textTool(); await page.mouse.click(words.gap.x + words.gap.width / 2, words.gap.y + words.gap.height / 2); await wait(500) }
await dragWord()
// (the words stay marked while their menu would be open)
s = { ...(await ours()), marked: await page.evaluate(() => document.querySelectorAll('.pdfpv-text-pending rect').length) }
check('empty #text-selection-menu: no menu box, not our buttons', !s.menuBox && s.marked > 0, JSON.stringify(s))
await page.keyboard.press('Escape'); await wait(200)
await clickGap()
check('empty #text-insert-menu: no menu box, not our "Insert text"', !(await ours()).menuBox && !(await page.$('[data-text-action="insert"]')))
await page.keyboard.press('Escape'); await wait(200)
// When the slots show something again, each shows in its place (the menu box comes back for it)
await page.evaluate(() => { window.__on.value = true }); await wait(300)
words = await findWords() // (your toolbar has another height: the pages moved)
await dragWord()
check('... while it shows something, the same drag shows your text menu', (await ours()).mine.includes('text-selection-menu'), JSON.stringify((await ours()).mine))
await page.keyboard.press('Escape'); await wait(200)
await clickGap()
check('... and the same click your "between words" menu', (await ours()).mine.includes('text-insert-menu'), JSON.stringify((await ours()).mine))
await page.keyboard.press('Escape'); await wait(200)
await page.evaluate(`${P}.setTool('select')`)
await page.evaluate(`${P}.selectAnnotation(${JSON.stringify(rectId)})`); await wait(400)
s = await ours()
check('when they show something: toolbar, rows and the menu are yours', ['toolbar', 'annotation-item', 'selection-menu'].every((n) => s.mine.includes(n)) && s.menuBox && s.rows === 2 && !s.toolbar, JSON.stringify(s))
await page.keyboard.press('Escape'); await wait(200)

// The messages: loading, the password box, error, no PDF
await page.evaluate((b64) => {
  const { h } = window.__h
  window.__locked = () => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  window.__mount({ loading: () => null, 'password-prompt': () => null, error: () => null, empty: () => null }, { src: '' })
}, readFileSync(LOCKED_PDF).toString('base64')); await wait(600)
const status = () => page.evaluate(() => [...document.querySelectorAll('.pdfpv-pages .pdfpv__status')].map((e) => e.textContent.trim()).join('|'))
check('empty #empty: not our "No PDF selected."', (await status()) === '', await status())
await page.evaluate(() => {
  window.__said = []
  new MutationObserver(() => { const t = document.querySelector('.pdfpv-pages')?.textContent ?? ''; if (t.includes('Loading PDF')) window.__said.push('loading') }).observe(document.body, { subtree: true, childList: true, characterData: true })
})
await page.evaluate(`${P}.load('/sample.pdf')`); await wait(1200)
check('empty #loading: not our "Loading PDF…" while it opens', (await page.evaluate(() => window.__said.length)) === 0 && (await page.$$('.pdfpv-page')).length > 0)
await page.evaluate(`${P}.load('/does-not-exist.pdf')`); await wait(800)
check('empty #error: not our error message', (await status()) === '' && !!(await page.evaluate(`${P}.state.errorMessage`)), await status())
await page.evaluate(`void ${P}.load(window.__locked())`); await wait(800) // (it waits for a password)
check('empty #password-prompt: not our password box', (await status()) === '' && !(await page.$('.pdfpv-password')) && (await page.evaluate(`${P}.state.passwordPrompt`)) !== null, await status())

// A building block: <PdfComments> with an #empty that shows nothing
await page.evaluate(async () => {
  const { createApp, h } = window.__h
  const { createPdfAnnotator, PdfComments } = await import(`${window.__SRC}index.js`)
  if (window.__app) window.__app.unmount()
  window.__host?.remove()
  const host = (window.__host = document.createElement('div')); document.body.append(host)
  const annotator = createPdfAnnotator({ src: '/sample.pdf' })
  window.__app = createApp({ render: () => h(PdfComments, { annotator }, { empty: () => null }) })
  window.__app.mount(host)
}); await wait(800)
check('<PdfComments> with an empty #empty: not our "No comments" message', (await page.$eval('.pdfpv-comments .pdfpv-empty', (e) => e.textContent.trim()).catch(() => 'no box')) === '')

check('no console errors / warnings', problems.length === 0, problems.join('\n'))
console.log(`\n${failures} failure(s)`)
await browser.close()
