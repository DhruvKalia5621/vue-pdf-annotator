// Marks on the scrollbar: a thin strip next to the scrollbar with one line per mark, at its
// place in the whole PDF and in its colour. Pointing at a line says what it is; a click goes
// there. On in the full viewer; an option in <PdfPages> and mountPages(); none in renderPage().
import { readFileSync } from 'node:fs'
import { BASE, LOCKED_PDF, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

async function open(path) {
  const page = await browser.newPage()
  page.problems = []
  page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) page.problems.push(m.text()) })
  page.on('pageerror', (e) => page.problems.push(`[pageerror] ${e.message}`))
  // Chrome reports "ResizeObserver loop…" as an error event on the window, not in the console
  page.loops = []
  await page.exposeFunction('__loop', (text) => page.loops.push(text))
  await page.evaluateOnNewDocument(() => addEventListener('error', (e) => { if (String(e.message).includes('ResizeObserver')) window.__loop(e.message) }))
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle0' })
  await wait(600)
  return page
}

/**
 * The same marks everywhere (sample.pdf: 5 A4 pages, page 4 is landscape). Runs in the page.
 * Expected lines, top to bottom: r1 | u2a+u2b (close together) | pin3 | r3 | hl3 | t4 | pc5 | e5
 */
const ADD_MARKS = `async (p) => {
  const ana = { id: '7', name: 'Ana' }, lena = { id: '9', name: 'Lena' }
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select')
  const add = (a) => p.addAnnotation({ author: ana, ...a })
  await add({ id: 'r1', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.2, width: 0.3, height: 0.1 }, appearance: { strokeColor: '#e11d48' } })
  await add({ id: 'u2a', type: 'underline', pageNumber: 2, geometry: { rects: [{ x: 0.1, y: 0.5, width: 0.4, height: 0.02 }] }, appearance: { strokeColor: '#16a34a' } })
  await add({ id: 'u2b', type: 'strikeout', pageNumber: 2, geometry: { rects: [{ x: 0.1, y: 0.505, width: 0.3, height: 0.02 }] }, appearance: { strokeColor: '#2563eb' } })
  await add({ id: 'pin3', type: 'comment', pageNumber: 3, author: lena, geometry: { x: 0.8, y: 0.15 }, content: { text: 'Can we add the date here?' }, appearance: { fillColor: '#f59e0b' } })
  await add({ id: 'r3', type: 'rectangle', pageNumber: 3, geometry: { x: 0.15, y: 0.4, width: 0.4, height: 0.1 }, appearance: { strokeColor: '#e11d48' } })
  await add({ id: 'hl3', type: 'highlight', pageNumber: 3, geometry: { rects: [{ x: 0.1, y: 0.7, width: 0.5, height: 0.02 }] }, appearance: { fillColor: '#facc15' } })
  await add({ id: 't4', type: 'text', pageNumber: 4, author: lena, geometry: { x: 0.2, y: 0.3, width: 0.3, height: 0.06 }, content: { text: 'Note' }, appearance: { textColor: '#9333ea' } })
  await add({ id: 'e5', type: 'ellipse', pageNumber: 5, author: lena, geometry: { x: 0.3, y: 0.6, width: 0.3, height: 0.1 }, appearance: { strokeColor: '#0ea5e9' } })
  await add({ id: 'pc5', type: 'page-comment', pageNumber: 5, author: lena, content: { text: 'Overall fine.' } })
  await p.addReply('r3', 'Check this number, I think it is 2024.')
  await p.addReply('e5', 'Logo is fine now.')
  await p.resolve('e5')
  p.clearHistory(); p.selectAnnotation(null)
}`
const ORDER = ['r1', 'u2a u2b', 'pin3', 'r3', 'hl3', 't4', 'pc5', 'e5']
const WITH_COMMENTS = ['pin3', 'r3', 'pc5', 'e5']

/** In the page: the strips (in `root`), each with its lines as { ids, y (0 to 1 down the strip), classes, color }. */
const STRIPS = `(root) => [...(root ?? document).querySelectorAll('.pdfpv-scrollmarks')].map((strip) => {
  const box = strip.getBoundingClientRect()
  return {
    box: { x: box.x, y: box.y, w: box.width, h: box.height, right: box.right },
    hidden: strip.getAttribute('aria-hidden'),
    lines: [...strip.querySelectorAll('.pdfpv-scrollmarks__mark')].map((line) => {
      const r = line.getBoundingClientRect()
      return { ids: line.dataset.ids, y: (r.top + r.height / 2 - box.top) / box.height, h: r.height, cls: line.className, color: getComputedStyle(line).backgroundColor, tab: line.tabIndex }
    }),
  }
})`
/** In the page: where a mark is in its scrolling pages (0 to 1 of the scroll height), measured here. */
const MEASURE = `(p, id, scope) => {
  const a = p.getAnnotation(id)
  const area = (scope ? document.querySelector(scope) : document).querySelector('.pdfpv-scroll')
  const sheet = area.querySelector('.pdfpv-page[data-page-number="' + a.pageNumber + '"]')
  const ab = area.getBoundingClientRect(), pb = sheet.getBoundingClientRect(), g = a.geometry
  const y = a.type === 'page-comment' ? 0 : a.type === 'comment' ? g.y : g.y + g.height / 2
  return (pb.top - ab.top + area.scrollTop + y * pb.height) / area.scrollHeight
}`
/** In the page: the part of the strip next to the scrollbar thumb (0 to 1). */
const THUMB = `(scope) => {
  const area = (scope ? document.querySelector(scope) : document).querySelector('.pdfpv-scroll')
  return { from: area.scrollTop / area.scrollHeight, to: (area.scrollTop + area.clientHeight) / area.scrollHeight }
}`
const rgb = (hex) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`
const lineOf = (strip, id) => strip?.lines.find((l) => l.ids.split(' ').includes(id))
const tipText = (page) => page.evaluate(() => document.querySelector('.pdfpv-scrollmarks__tip')?.textContent.replace(/\s+/g, ' ').trim() ?? null)

// ===================== The full viewer: on by default =====================
{
  const page = await open('/')
  const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
  const run = (fn, ...args) => page.evaluate(`(${fn})(${P}, ...${JSON.stringify(args)})`)
  const strips = () => page.evaluate(`(${STRIPS})()`)
  const measure = (id) => run(MEASURE, id)
  await run(ADD_MARKS)
  await run((p) => p.setZoom('fit-width'))
  await wait(700)

  let [strip] = await strips()
  check('the full viewer shows the strip by default', Boolean(strip), strip)
  check('it is hidden from screen readers, and its lines are not in the Tab order', strip?.hidden === 'true' && strip.lines.every((l) => l.tab === -1), strip)
  s = strip.lines.map((l) => l.ids)
  check('one line per mark, top to bottom in the PDF; the two marks close together share one', JSON.stringify(s) === JSON.stringify(ORDER), s)
  const area = await page.$eval('.pdfpv-scroll', (e) => { const r = e.getBoundingClientRect(); return { right: r.right, top: r.top, inner: r.left + e.clientLeft + e.clientWidth, height: e.clientHeight } })
  check('the strip sits just left of the scrollbar, as high as the pages area', Math.abs(strip.box.right - area.inner) < 1.5 && Math.abs(strip.box.y - area.top) < 2 && Math.abs(strip.box.h - area.height) < 2, { strip: strip.box, area })
  check('10 px wide', Math.abs(strip.box.w - 10) < 0.5, strip.box)

  // Where: measured from the real pages (page 4 is landscape, so "page 3 of 5" would be wrong)
  s = []
  for (const id of ['r1', 'r3', 't4', 'e5', 'pc5']) s.push({ id, line: lineOf(strip, id).y, real: await measure(id) })
  check('each line is at its mark’s place in the whole PDF (measured from the pages, within 3 px)', s.every((x) => Math.abs(x.line - x.real) * strip.box.h < 3), s)
  check('… a page comment at the top of its page', Math.abs(s.find((x) => x.id === 'pc5').line - s.find((x) => x.id === 'pc5').real) * strip.box.h < 3, s)
  const positions = await run((p) => p.getMarkPositions().map((m) => ({ id: m.id, position: m.position, color: m.color, resolved: m.resolved, page: m.pageNumber })))
  check('getMarkPositions() gives the same places, sorted', positions.length === 9 && positions.every((m, i) => i === 0 || m.position >= positions[i - 1].position) &&
    ['r1', 'r3', 'e5'].every((id) => Math.abs(positions.find((m) => m.id === id).position - lineOf(strip, id).y) * strip.box.h < 3), positions)

  // Colours
  s = { r1: lineOf(strip, 'r1').color, hl3: lineOf(strip, 'hl3').color, t4: lineOf(strip, 't4').color, pin3: lineOf(strip, 'pin3').color, group: lineOf(strip, 'u2a').color }
  check('each line has its mark’s main colour (line, highlight, text, pin)', s.r1 === rgb('#e11d48') && s.hl3 === rgb('#facc15') && s.t4 === rgb('#9333ea') && s.pin3 === rgb('#f59e0b'), s)
  check('the shared line has the colour of its first mark, and is thicker', s.group === rgb('#16a34a') && lineOf(strip, 'u2a').h > lineOf(strip, 'r1').h, { s, h: [lineOf(strip, 'u2a').h, lineOf(strip, 'r1').h] })
  check('a resolved comment is grey', /is-resolved/.test(lineOf(strip, 'e5').cls) && lineOf(strip, 'e5').color !== rgb('#0ea5e9') && !/is-resolved/.test(lineOf(strip, 'r3').cls), lineOf(strip, 'e5'))

  // Pointing at a line
  await page.hover('.pdfpv-scrollmarks__mark[data-ids~="r3"]'); await wait(200)
  s = await tipText(page)
  check('pointing at a line: the page, what it is, who made it and its comment', /Page 3/.test(s ?? '') && /Rectangle by Ana/.test(s) && /Check this number/.test(s) && !/Resolved/.test(s), s)
  await page.hover('.pdfpv-scrollmarks__mark[data-ids~="e5"]'); await wait(200)
  s = await tipText(page)
  check('… a resolved one says so', /Page 5/.test(s ?? '') && /Ellipse by Lena/.test(s) && /Logo is fine now/.test(s) && /Resolved/.test(s), s)
  await page.hover('.pdfpv-scrollmarks__mark[data-ids~="u2a"]'); await wait(200)
  s = await tipText(page)
  check('… the shared line lists its marks', /2 marks on page 2/.test(s ?? '') && /Underline by Ana/.test(s) && /Strikeout by Ana/.test(s), s)
  await page.mouse.move(300, 500); await wait(200)
  check('… and the box goes when the pointer leaves', (await tipText(page)) === null)

  // A click goes there, selects it and opens its menu
  await page.click('.pdfpv-scrollmarks__mark[data-ids~="r3"]'); await wait(900)
  s = await run((p) => ({ selected: p.state.selectedId, current: p.state.currentPage, visible: p.getAnnotationRect('r3')?.visible, menu: Boolean(document.querySelector('.pdfpv-selmenu')) }))
  check('a click: the pages go to the mark, it is selected and its menu opens', s.selected === 'r3' && s.current === 3 && s.visible && s.menu, s)
  ;[strip] = await strips()
  s = { line: lineOf(strip, 'r3'), thumb: await page.evaluate(`(${THUMB})()`) }
  check('… its line gets the ring, and sits next to the scrollbar thumb', /is-selected/.test(s.line.cls) && s.line.y >= s.thumb.from - 0.01 && s.line.y <= s.thumb.to + 0.01, s)
  await page.click('.pdfpv-scrollmarks__mark[data-ids~="u2a"]'); await wait(900)
  s = await run((p) => ({ selected: p.state.selectedId, current: p.state.currentPage }))
  check('a click on the shared line goes to its first mark', s.selected === 'u2a' && s.current === 2, s)
  await page.click('.pdfpv-scrollmarks__mark[data-ids~="pc5"]'); await wait(900)
  s = await run((p) => ({ selected: p.state.selectedId, current: p.state.currentPage }))
  check('a click on a page comment’s line goes to its page and selects it', s.selected === 'pc5' && s.current === 5, s)
  await run((p) => p.selectAnnotation(null)); await wait()

  // New, deleted and undone marks
  await run((p) => p.goToPage(1)); await wait(500)
  const sheet = await page.$eval('.pdfpv-page[data-page-number="1"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
  await run((p) => p.setTool('rectangle'))
  // (between r1 and the end of page 1, so it gets a line of its own)
  await page.mouse.move(sheet.x + sheet.w * 0.5, sheet.y + sheet.h * 0.42); await page.mouse.down(); await page.mouse.move(sheet.x + sheet.w * 0.7, sheet.y + sheet.h * 0.5, { steps: 8 }); await page.mouse.up(); await wait(400)
  await page.keyboard.press('Escape'); await wait(300)
  const drawnId = await run((p) => p.state.annotations.at(-1).id)
  ;[strip] = await strips()
  check('a mark drawn with the mouse gets a line at once', strip.lines.length === ORDER.length + 1 && Boolean(lineOf(strip, drawnId)), strip.lines.map((l) => l.ids))
  await run((p, id) => p.deleteAnnotation(id), drawnId); await wait(300)
  ;[strip] = await strips()
  check('… deleted: its line goes', strip.lines.length === ORDER.length && !lineOf(strip, drawnId))
  await run((p) => p.undo()); await wait(300)
  ;[strip] = await strips()
  check('… undone: it is back', Boolean(lineOf(strip, drawnId)))
  await run((p, id) => { p.deleteAnnotation(id); p.clearHistory() }, drawnId); await wait(300)
  await run((p) => p.updateAnnotation('r1', { geometry: { y: 0.6 } })); await wait(400)
  ;[strip] = await strips()
  check('a moved mark: its line moves', Math.abs(lineOf(strip, 'r1').y - (await measure('r1'))) * strip.box.h < 3, { line: lineOf(strip, 'r1'), real: await measure('r1') })

  // Zoom, fit width, and drawing under the strip
  await run((p) => p.setZoom(1.6)); await wait(900)
  ;[strip] = await strips()
  s = { line: lineOf(strip, 't4').y, real: await measure('t4') }
  check('after zooming in the lines are still at their marks', Math.abs(s.line - s.real) * strip.box.h < 3, s)
  await run((p) => p.setZoom('fit-width')); await wait(900)
  ;[strip] = await strips()
  s = { page: await page.$eval('.pdfpv-page[data-page-number="1"]', (e) => e.getBoundingClientRect().right), strip: strip.box.x }
  check('fit width leaves room for the strip: no page under it', s.page <= s.strip + 0.5, s)
  await run((p) => p.setZoom(3)); await wait(900)
  ;[strip] = await strips()
  const taken = strip.lines.map((l) => strip.box.y + l.y * strip.box.h)
  let y = strip.box.y + strip.box.h / 2 // (below the floating style bar)
  while (taken.some((t) => Math.abs(t - y) < 12)) y += 7
  const before = await run((p) => p.state.annotations.length)
  await run((p) => p.setTool('rectangle'))
  await page.mouse.move(strip.box.x + 5, y); await page.mouse.down(); await page.mouse.move(strip.box.x - 120, y + 70, { steps: 8 }); await page.mouse.up(); await wait(400)
  await page.keyboard.press('Escape'); await wait(300)
  s = { before, after: await run((p) => p.state.annotations.length) }
  check('zoomed in, a page under the strip can still be drawn on (only the lines catch clicks)', s.after === s.before + 1, s)
  await run((p) => { p.deleteAnnotation(p.state.annotations.at(-1).id); p.clearHistory(); p.setTool('select'); p.setZoom('fit-width') }); await wait(900)

  // Layouts
  await run((p) => p.setLayoutMode('single')); await wait(900)
  ;[strip] = await strips()
  s = { r3: lineOf(strip, 'r3')?.y, t4: lineOf(strip, 't4')?.y }
  check('one page at a time: the strip still shows the whole PDF, each page an equal part', Math.abs(s.r3 - (2 + 0.45) / 5) * strip.box.h < 3 && Math.abs(s.t4 - (3 + 0.33) / 5) * strip.box.h < 3, s)
  await page.click('.pdfpv-scrollmarks__mark[data-ids~="e5"]'); await wait(900)
  s = await run((p) => ({ current: p.state.currentPage, shown: [...document.querySelectorAll('.pdfpv-page')].map((e) => Number(e.dataset.pageNumber)), selected: p.state.selectedId }))
  check('… a click shows that page', s.current === 5 && JSON.stringify(s.shown) === '[5]' && s.selected === 'e5', s)
  await run((p) => { p.selectAnnotation(null); p.setLayoutMode('continuous-facing') }); await wait(900)
  ;[strip] = await strips()
  s = { line: lineOf(strip, 'hl3')?.y, real: await measure('hl3') }
  check('two pages side by side, scrolling: measured from the pages again', Math.abs(s.line - s.real) * strip.box.h < 3, s)
  await run((p) => p.setLayoutMode('continuous')); await wait(900)

  // The theme: the ring follows it
  await run((p) => p.selectAnnotation('r3')); await wait(300)
  s = await page.evaluate(() => {
    const root = document.querySelector('.pdfpv[data-theme]')
    root.dataset.theme = 'dark'
    const line = document.querySelector('.pdfpv-scrollmarks__mark.is-selected')
    const probe = document.createElement('i')
    probe.style.color = getComputedStyle(line).getPropertyValue('--pdfpv-accent')
    document.body.append(probe)
    const accent = getComputedStyle(probe).color
    probe.remove()
    const shadow = getComputedStyle(line).boxShadow
    root.dataset.theme = 'light'
    return { accent, shadow }
  })
  check('the ring of the selected mark has the theme’s accent colour (dark)', s.shadow.includes(s.accent), s)
  await run((p) => p.selectAnnotation(null))

  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== The prop and the slot, in Vue =====================
{
  const page = await open('/')
  await page.evaluate(async () => {
    document.querySelector('#app').__vue_app__.unmount()
    const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
    const { createApp, h, ref } = await import(vueUrl)
    const lib = await import(`${window.__SRC}index.js`)
    window.__mount = (render) => {
      if (window.__app) window.__app.unmount()
      document.querySelector('#host')?.remove()
      const host = document.createElement('div')
      host.id = 'host'
      host.style.cssText = 'height: 800px; display: flex; flex-direction: column'
      document.body.append(host)
      window.__app = createApp({ render: () => render(h, lib, window.__ref) })
      window.__ref = ref(null)
      window.__app.mount(host)
    }
  })
  page.problems.length = 0
  const strips = () => page.evaluate(`(${STRIPS})()`)
  const viewer = async (props, slots) => {
    await page.evaluate((props, slots) => {
      window.__mount((h, lib, viewer) => h(lib.PdfAnnotatorViewer, { ref: viewer, src: '/sample.pdf', user: { id: '7', name: 'Ana' }, ...props }, slots ? eval(`(${slots})`)(h) : undefined))
    }, props, slots)
    await page.waitForSelector('#host .pdfpv-page[data-page-number="1"] .pdfpv-annot-layer')
    await page.evaluate(`(${ADD_MARKS})(window.__ref.value.instance)`)
    await wait(700)
  }

  await viewer({ scrollMarks: 'comments' })
  let [strip] = await strips()
  s = strip?.lines.map((l) => l.ids)
  check('scroll-marks="comments": only the marks with a comment get a line', JSON.stringify(s) === JSON.stringify(WITH_COMMENTS), s)

  await viewer({ scrollMarks: false })
  s = { strips: (await strips()).length, padding: await page.$eval('.pdfpv-scroll', (e) => parseFloat(getComputedStyle(e).paddingRight)) }
  await viewer({})
  s.paddingWith = await page.$eval('.pdfpv-scroll', (e) => parseFloat(getComputedStyle(e).paddingRight))
  check(':scroll-marks="false": no strip, and no room kept for it', s.strips === 0 && s.paddingWith - s.padding === 10, s)

  await viewer({}, `(h) => ({ 'scroll-mark': ({ marks, color, resolved, selected }) => h('i', { class: 'my-mark', style: 'display: block; width: 8px; height: 6px; background: ' + color, 'data-n': marks.length, 'data-first': marks[0].id, 'data-color': color, 'data-resolved': String(resolved), 'data-selected': String(selected) }) })`)
  s = await page.$$eval('.pdfpv-scrollmarks__mark .my-mark', (l) => l.map((e) => ({ n: e.dataset.n, first: e.dataset.first, color: e.dataset.color, resolved: e.dataset.resolved })))
  check('#scroll-mark: your own look for each line, with its marks, colour and resolved', s.length === ORDER.length && s.find((x) => x.first === 'u2a')?.n === '2' && s.find((x) => x.first === 'r1')?.color === '#e11d48' && s.find((x) => x.first === 'e5')?.resolved === 'true', s)
  await page.click('.pdfpv-scrollmarks__mark .my-mark[data-first="t4"]'); await wait(900)
  s = await page.evaluate(() => ({ selected: window.__ref.value.instance.state.selectedId, mine: document.querySelector('.my-mark[data-first="t4"]')?.dataset.selected }))
  check('… a click still goes there; selected comes in the slot data', s.selected === 't4' && s.mine === 'true', s)

  // <PdfPages> on its own: off unless asked
  await page.evaluate(async () => {
    const lib = await import(`${window.__SRC}index.js`)
    window.__makeA = () => (window.__a = lib.createPdfAnnotator({ src: '/sample.pdf', user: { id: '7', name: 'Ana' } }))
  })
  for (const props of [{}, { scrollMarks: true }]) {
    await page.evaluate(() => window.__makeA())
    await page.evaluate((props) => window.__mount((h, lib) => h(lib.PdfPages, { annotator: window.__a, ...props })), props)
    await page.waitForSelector('#host .pdfpv-page[data-page-number="1"] .pdfpv-annot-layer')
    await page.evaluate(`(${ADD_MARKS})(window.__a)`)
    await wait(700)
    ;[strip] = await strips()
    if (!props.scrollMarks) check('<PdfPages> has no strip by default', !strip, strip)
    else check('<PdfPages scroll-marks>: the strip with all lines', strip?.lines.length === ORDER.length, strip?.lines.map((l) => l.ids))
    await page.evaluate(() => { window.__app.unmount(); window.__app = null; window.__a.destroy() })
  }
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== mountPages(), renderPage() and getMarkPositions() =====================
{
  const page = await open('/mount.html')
  await page.evaluate(async () => {
    window.annotator.destroy()
    document.querySelector('#pages').remove()
    window.lib = await import(/* @vite-ignore */ `${window.__SRC}index.js`)
    window.mk = (options) => lib.createPdfAnnotator({ src: '/sample.pdf', user: { id: '7', name: 'Ana' }, ...options })
    const row = document.createElement('div')
    row.id = 'row'
    row.style.cssText = 'display: flex; gap: 16px; padding: 16px; align-items: flex-start'
    document.body.append(row)
    window.makeBox = (id, width = 420, height = 600) => {
      document.getElementById(id)?.remove()
      const box = document.createElement('div')
      box.id = id
      box.style.cssText = `width: ${width}px; height: ${height}px; border: 1px solid #999; flex: none`
      row.append(box)
      return box
    }
  })
  page.problems.length = 0
  const strips = (scope) => page.evaluate(`(${STRIPS})(${scope ? `document.querySelector('${scope}')` : ''})`)
  const loaded = (scope) => page.waitForSelector(`${scope} .pdfpv-page[data-page-number="1"] .pdfpv-annot-layer`).then(() => wait(500))

  await page.evaluate(() => {
    window.a = mk()
    window.pages = lib.mountPages(a, { container: makeBox('one') })
  })
  await loaded('#one')
  await page.evaluate(`(${ADD_MARKS})(window.a)`); await wait(500)
  check('mountPages(): no strip by default', (await strips('#one')).length === 0)
  await page.evaluate(() => pages.update({ scrollMarks: true })); await wait(600)
  let [strip] = await strips('#one')
  check('update({ scrollMarks: true }): the strip, one line per mark', strip?.lines.length === ORDER.length, strip?.lines.map((l) => l.ids))
  await page.evaluate(() => pages.update({ scrollMarks: 'comments' })); await wait(400)
  ;[strip] = await strips('#one')
  s = strip?.lines.map((l) => l.ids)
  check("update({ scrollMarks: 'comments' }): only the marks with a comment", JSON.stringify(s) === JSON.stringify(WITH_COMMENTS), s)
  await page.evaluate(() => pages.update({ scrollMarks: false })); await wait(400)
  check('update({ scrollMarks: false }): gone', (await strips('#one')).length === 0)
  page.problems.length = 0
  await page.evaluate(() => pages.update({ scrollMarks: 'yes' })); await wait(400)
  s = page.problems.splice(0)
  check("a wrong value: one warning that says what it takes, and no strip", s.length === 1 && /mountPages\(\)/.test(s[0]) && /scrollMarks/.test(s[0]) && /'comments'/.test(s[0]) && (await strips('#one')).length === 0, s)

  // Your own line, as a part
  await page.evaluate(() => pages.update({ scrollMarks: true, parts: { scrollMark: (box, { marks, color, selected }) => {
    const dot = document.createElement('b')
    dot.className = 'my-dot'
    dot.dataset.first = marks[0].id
    dot.dataset.n = marks.length
    dot.dataset.selected = String(selected)
    dot.style.cssText = `display: block; width: 8px; height: 6px; background: ${color}`
    box.append(dot)
  } } })); await wait(600)
  s = await page.$$eval('#one .pdfpv-scrollmarks__mark .my-dot', (l) => l.map((e) => ({ first: e.dataset.first, n: e.dataset.n })))
  check('parts.scrollMark: your own element in each line', s.length === ORDER.length && s.find((x) => x.first === 'u2a')?.n === '2', s)
  await page.click('#one .my-dot[data-first="hl3"]'); await wait(900)
  s = await page.evaluate(() => ({ selected: a.state.selectedId, mine: document.querySelector('#one .my-dot[data-first="hl3"]')?.dataset.selected }))
  check('… a click on it still goes there', s.selected === 'hl3' && s.mine === 'true', s)
  await page.evaluate(() => { a.selectAnnotation(null); pages.update({ parts: { scrollMark: null } }) }); await wait(300)

  // A PDF that fits without scrolling: nothing to show
  await page.evaluate(() => { document.querySelector('#one').style.height = '1700px'; a.setZoom(0.3) }); await wait(800)
  s = { strips: (await strips('#one')).length, scrolls: await page.$eval('#one .pdfpv-scroll', (e) => e.scrollHeight > e.clientHeight + 1) }
  check('when the whole PDF fits without scrolling, there is no strip', !s.scrolls && s.strips === 0, s)
  await page.evaluate(() => { document.querySelector('#one').style.height = '600px'; a.setZoom('fit-width') }); await wait(800)
  check('… and it comes back when it scrolls again', (await strips('#one')).length === 1)

  // Two views on one annotator: a click scrolls the pages next to the strip that was clicked
  await page.evaluate(() => { window.pages2 = lib.mountPages(a, { container: makeBox('two'), scrollMarks: true }) })
  await loaded('#two')
  await page.evaluate(() => { document.querySelector('#one .pdfpv-scroll').scrollTop = 0; document.querySelector('#two .pdfpv-scroll').scrollTop = 0 }); await wait(300)
  await page.click('#one .pdfpv-scrollmarks__mark[data-ids~="t4"]'); await wait(900)
  s = await page.evaluate(() => {
    const visibleIn = (id, scope) => {
      const sheet = document.querySelector(`${scope} .pdfpv-page[data-page-number="4"]`).getBoundingClientRect()
      const area = document.querySelector(`${scope} .pdfpv-scroll`).getBoundingClientRect()
      return sheet.bottom > area.top && sheet.top < area.bottom
    }
    return { selected: a.state.selectedId, one: visibleIn('t4', '#one'), twoTop: document.querySelector('#two .pdfpv-scroll').scrollTop }
  })
  check('two views of one annotator: a click in the first one scrolls the first one, not the other', s.selected === 't4' && s.one && s.twoTop === 0, s)
  const twoStrip = (await strips('#two'))[0]
  s = await page.evaluate(() => a.getMarkPositions().map((m) => [m.id, m.position]))
  check('getMarkPositions() measures in the scrolling pages made last', ['r1', 'r3', 'e5'].every((id) => Math.abs(s.find((x) => x[0] === id)[1] - lineOf(twoStrip, id).y) * twoStrip.box.h < 3), { s, two: twoStrip.lines })
  await page.evaluate(() => { pages.unmount(); pages2.unmount() })

  // renderPage(): one page, no scrollbar to mark
  page.problems.length = 0
  await page.evaluate(() => { window.single = lib.renderPage(a, { container: makeBox('three'), pageNumber: 2, scrollMarks: true }) })
  await page.waitForSelector('#three .pdfpv-page[data-page-number="2"] .pdfpv-annot-layer'); await wait(400)
  s = { warnings: page.problems.splice(0), strips: (await strips('#three')).length }
  check('renderPage() with scrollMarks: one warning (one page has nothing to mark), no strip', s.warnings.length === 1 && /renderPage\(\)/.test(s.warnings[0]) && /scrollMarks/.test(s.warnings[0]) && s.strips === 0, s)
  await page.evaluate(() => single.update({ parts: { scrollMark: () => {} } })); await wait(300)
  s = page.problems.splice(0)
  check('… and with parts.scrollMark', s.length === 1 && /renderPage\(\)/.test(s[0]) && /scrollMark/.test(s[0]), s)
  await page.evaluate(() => single.unmount())

  // getMarkPositions() without any pages on screen: each page an equal part
  s = await page.evaluate(() => a.getMarkPositions().map((m) => ({ id: m.id, position: Math.round(m.position * 1000) / 1000, page: m.pageNumber, color: m.color, resolved: m.resolved, comment: m.hasComment, same: m.annotation?.id === m.id })))
  check('getMarkPositions() without pages: each page an equal part (r3 on page 3, middle at 0.45: 0.49)', s.find((m) => m.id === 'r3')?.position === 0.49 && s.find((m) => m.id === 'pc5')?.position === 0.8, s)
  check('… with page, colour, resolved, whether it has a comment, and the annotation', JSON.stringify(s.find((m) => m.id === 'e5')) === JSON.stringify({ id: 'e5', position: 0.93, page: 5, color: '#0ea5e9', resolved: true, comment: true, same: true }) &&
    s.find((m) => m.id === 'hl3').comment === false, s.find((m) => m.id === 'e5'))
  s = await page.evaluate(() => a.getMarkPositions({ only: 'comments' }).map((m) => m.id))
  check("getMarkPositions({ only: 'comments' })", JSON.stringify(s) === JSON.stringify(['pin3', 'r3', 'pc5', 'e5']), s)
  await page.evaluate(() => a.destroy())
  check('after destroy(): none', (await page.evaluate(() => a.getMarkPositions().length)) === 0)

  check('no other warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== Edge cases =====================
{
  const page = await open('/mount.html')
  await page.evaluate(async () => {
    window.annotator.destroy()
    document.querySelector('#pages').remove()
    window.lib = await import(/* @vite-ignore */ `${window.__SRC}index.js`)
    window.mk = (options) => lib.createPdfAnnotator({ src: '/sample.pdf', user: { id: '7', name: 'Ana' }, ...options })
    window.makeBox = (id, width = 460, height = 640) => {
      document.getElementById(id)?.remove()
      const box = document.createElement('div')
      box.id = id
      box.style.cssText = `width: ${width}px; height: ${height}px; margin: 16px; border: 1px solid #999`
      document.body.append(box)
      return box
    }
  })
  page.problems.length = 0
  const strips = (scope) => page.evaluate(`(${STRIPS})(document.querySelector('${scope}'))`)
  const loaded = (scope) => page.waitForSelector(`${scope} .pdfpv-page[data-page-number="1"] .pdfpv-annot-layer`).then(() => wait(500))
  await page.evaluate(() => { window.a = mk(); window.pages = lib.mountPages(a, { container: makeBox('one'), scrollMarks: true }) })
  await loaded('#one')
  await page.evaluate(`(${ADD_MARKS})(window.a)`); await wait(500)

  // Typing a comment, then a click on a line: the comment is saved first, then it goes there
  await page.evaluate(() => { document.querySelector('#one .pdfpv-scroll').scrollTop = 0; a.selectAnnotation('r1') }); await wait(400)
  await page.click('#one .pdfpv-selmenu [data-menu-action="comment"]'); await wait(300)
  await page.type('#one .pdfpv-selmenu-anchor textarea', 'Saved first')
  await page.click('#one .pdfpv-scrollmarks__mark[data-ids~="t4"]'); await wait(900)
  s = await page.evaluate(() => ({ replies: a.getAnnotation('r1').replies.map((r) => r.text), selected: a.state.selectedId, box: Boolean(document.querySelector('#one .pdfpv-selmenu-anchor textarea')), visible: (() => { const p = document.querySelector('#one .pdfpv-page[data-page-number="4"]').getBoundingClientRect(), v = document.querySelector('#one .pdfpv-scroll').getBoundingClientRect(); return p.bottom > v.top && p.top < v.bottom })() }))
  check('typing a comment, then a click on a line: the comment is saved first, then it goes there', JSON.stringify(s.replies) === '["Saved first"]' && s.selected === 't4' && !s.box && s.visible, s)

  // The mark under the pointer is deleted: its box goes with it
  await page.hover('#one .pdfpv-scrollmarks__mark[data-ids~="hl3"]'); await wait(200)
  s = { before: await tipText(page) }
  await page.evaluate(() => a.deleteAnnotation('hl3')); await wait(400)
  s.after = await tipText(page)
  check('the mark under the pointer is deleted: its line and its box go', /Highlight/.test(s.before ?? '') && s.after === null && !lineOf((await strips('#one'))[0], 'hl3'), s)
  await page.evaluate(() => a.undo()); await wait(300)

  // The box near the bottom stays on the pages
  await page.hover('#one .pdfpv-scrollmarks__mark[data-ids~="e5"]'); await wait(200)
  s = await page.evaluate(() => {
    const tip = document.querySelector('#one .pdfpv-scrollmarks__tip').getBoundingClientRect()
    const area = document.querySelector('#one .pdfpv-scroll').getBoundingClientRect()
    return { tip: [tip.left, tip.top, tip.bottom], area: [area.left, area.top, area.bottom] }
  })
  check('the box of the last line stays inside the pages area', s.tip[0] >= s.area[0] && s.tip[1] >= s.area[1] && s.tip[2] <= s.area[2], s)
  await page.mouse.move(5, 5)

  // A locked mark, and a read-only annotator: the lines still go there
  await page.evaluate(() => a.updateAnnotation('r3', { readOnly: true })); await wait(200)
  await page.click('#one .pdfpv-scrollmarks__mark[data-ids~="r3"]'); await wait(900)
  s = await page.evaluate(() => ({ selected: a.state.selectedId, menu: document.querySelector('#one .pdfpv-selmenu')?.textContent.trim() }))
  check('a locked mark: the line goes there and selects it; its menu says Locked', s.selected === 'r3' && /Locked/.test(s.menu ?? ''), s)
  await page.evaluate(() => { a.selectAnnotation(null); a.setReadOnly(true) }); await wait(300)
  s = { lines: (await strips('#one'))[0]?.lines.length }
  await page.click('#one .pdfpv-scrollmarks__mark[data-ids~="r1"]'); await wait(900)
  s.selected = await page.evaluate(() => a.state.selectedId)
  check('read-only: the lines are there, and a click goes there (looking is allowed)', s.lines === ORDER.length && s.selected === 'r1', s)
  await page.evaluate(() => { a.selectAnnotation(null); a.setReadOnly(false) })

  // A mark on a page the PDF does not have: shown on the last page
  await page.evaluate(() => a.addAnnotation({ id: 'far', type: 'rectangle', pageNumber: 99, geometry: { x: 0.1, y: 0.5, width: 0.2, height: 0.1 } })); await wait(400)
  s = { mark: await page.evaluate(() => a.getMarkPositions().find((m) => m.id === 'far')), lines: (await strips('#one'))[0].lines.map((l) => l.ids) }
  check('a mark on page 99 of a 5-page PDF: on the last page, no error', s.mark?.pageNumber === 5 && s.mark.position > 0.8 && s.lines.some((ids) => ids.split(' ').includes('far')), s)
  await page.evaluate(() => a.deleteAnnotation('far'))

  // The box gets smaller: the strip follows
  await page.evaluate(() => { document.querySelector('#one').style.height = '420px' }); await wait(600)
  s = { strip: (await strips('#one'))[0].box.h, area: await page.$eval('#one .pdfpv-scroll', (e) => e.clientHeight) }
  check('the box gets smaller: the strip is as high as the pages area again', Math.abs(s.strip - s.area) < 1, s)

  // Another PDF opens: the lines of the old one go
  await page.evaluate(() => a.load('/sample.pdf', { annotations: [] })); await loaded('#one')
  s = { lines: (await strips('#one'))[0]?.lines.length ?? 0 }
  await page.evaluate(() => a.addAnnotation({ id: 'n1', type: 'rectangle', pageNumber: 2, geometry: { x: 0.1, y: 0.5, width: 0.2, height: 0.1 } })); await wait(400)
  s.after = (await strips('#one'))[0]?.lines.map((l) => l.ids)
  check('another PDF opens: no lines of the old one; a new mark gets its line', s.lines === 0 && JSON.stringify(s.after) === '["n1"]', s)
  await page.evaluate(() => a.destroy())

  // Thousands of marks: few lines, and quick
  s = await page.evaluate(async () => {
    const list = []
    for (let i = 0; i < 3000; i++) list.push({ id: `m${i}`, type: 'rectangle', pageNumber: 1 + (i % 5), geometry: { x: 0.1, y: ((i * 7) % 900) / 1000, width: 0.1, height: 0.02 } })
    window.big = mk({ annotations: list })
    window.bigPages = lib.mountPages(big, { container: makeBox('big'), scrollMarks: true })
    return list.length
  })
  await loaded('#big'); await wait(800)
  let [bigStrip] = await strips('#big')
  s = { marks: s, lines: bigStrip?.lines.length, height: bigStrip?.box.h }
  s.ms = await page.evaluate(() => { const t = performance.now(); big.getMarkPositions(); return Math.round(performance.now() - t) })
  check('3000 marks: one line per 5 px at most (a few hundred lines), not one per mark', s.lines > 20 && s.lines <= s.height / 5 + 2, s)
  check('… and getMarkPositions() takes well under a second', s.ms < 500, s)
  await page.click('#big .pdfpv-scrollmarks__mark:nth-child(10)'); await wait(900)
  s = await page.evaluate(() => ({ selected: big.state.selectedId, group: document.querySelector('#big .pdfpv-scrollmarks__mark:nth-child(10)').dataset.ids.split(' ')[0] }))
  check('… a click on one of them still goes to its first mark', s.selected === s.group, s)
  await page.evaluate(() => big.destroy())

  // A protected PDF: no strip while it asks for the password, the strip after
  const locked = [...readFileSync(LOCKED_PDF)]
  await page.evaluate((bytes) => { window.c = mk({ src: new Uint8Array(bytes) }); lib.mountPages(c, { container: makeBox('locked', 420, 500), scrollMarks: true }) }, locked); await wait(1200)
  s = { asks: Boolean(await page.$('#locked input[type="password"]')), strips: (await strips('#locked')).length }
  await page.evaluate(async () => { await c.submitPassword('secret'); await c.addAnnotation({ id: 'p2', type: 'ellipse', pageNumber: 2, geometry: { x: 0.2, y: 0.3, width: 0.2, height: 0.1 } }) })
  await page.waitForSelector('#locked .pdfpv-page[data-page-number="1"] .pdfpv-annot-layer'); await wait(800)
  s.after = (await strips('#locked'))[0]?.lines.map((l) => l.ids)
  check('a protected PDF: no strip while it asks for the password; after it, the lines', s.asks && s.strips === 0 && JSON.stringify(s.after) === '["p2"]', s)
  await page.evaluate(() => c.destroy())

  page.problems = page.problems.filter((t) => !/Warning:|password/i.test(t))
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== No "ResizeObserver loop" message =====================
// The strip must not watch the pages area afresh while the browser hands out sizes (when rows come):
// that notice waits for the next frame, and Chrome reports a "ResizeObserver loop".
{
  const page = await open('/')
  /** Zoom, two layouts and back, on the annotator that `p` names (in the page). */
  const steps = async (p) => {
    for (const step of ['setZoom(1.5)', "setLayoutMode('facing')", "setLayoutMode('continuous')", "setZoom('fit-width')"]) { await page.evaluate(`${p}.${step}`); await wait(700) }
  }
  await steps(`document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`)
  check('the full viewer: no "ResizeObserver loop" message on load, zoom or a layout change', page.loops.length === 0, page.loops)

  // <PdfPages scroll-marks>, then mountPages() with scrollMarks, in the same page
  await page.evaluate(async () => {
    document.querySelector('#app').__vue_app__.unmount()
    const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
    const { createApp, h } = await import(vueUrl)
    window.lib = await import(`${window.__SRC}index.js`)
    window.__box = () => {
      document.querySelector('#host')?.remove()
      const host = document.createElement('div')
      host.id = 'host'
      host.style.cssText = 'height: 700px; display: flex; flex-direction: column'
      document.body.append(host)
      return host
    }
    window.__a = lib.createPdfAnnotator({ src: '/sample.pdf' })
    window.__app = createApp({ render: () => h(lib.PdfPages, { annotator: window.__a, scrollMarks: true }) })
    window.__app.mount(window.__box())
  })
  const loaded = () => page.waitForSelector('#host .pdfpv-page[data-page-number="1"] .pdfpv-annot-layer').then(() => wait(500))
  await loaded(); await page.evaluate(`(${ADD_MARKS})(window.__a)`); await steps('window.__a')
  check('<PdfPages scroll-marks>: no "ResizeObserver loop" message', page.loops.length === 0, page.loops)
  page.loops.length = 0
  await page.evaluate(() => {
    window.__app.unmount(); window.__a.destroy()
    window.__a = lib.createPdfAnnotator({ src: '/sample.pdf' })
    lib.mountPages(window.__a, { container: window.__box(), scrollMarks: true })
  })
  await loaded(); await page.evaluate(`(${ADD_MARKS})(window.__a)`); await steps('window.__a')
  check('mountPages() with scrollMarks: no "ResizeObserver loop" message', page.loops.length === 0, page.loops)
  check('… and the strip is there, with all its lines', (await page.evaluate(`(${STRIPS})()`))[0]?.lines.length === ORDER.length)
  await page.evaluate(() => window.__a.destroy())
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

await browser.close()
if (failures) {
  console.log(`\n${failures} check(s) failed`)
  process.exit(1)
}
