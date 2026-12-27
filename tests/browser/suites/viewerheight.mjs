// The full viewer's height. It fills the element around it. When that element has no height
// (the viewer would grow as long as the whole PDF, and nothing would scroll inside), it fills the
// rest of the window from where it starts (leaving room for the padding and margins under it, not
// for content such as a footer), or the whole window when less than half is left, and says so
// once in the console. A height the developer gives always wins, with no note.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 860 })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const near = (a, b) => Math.abs(a - b) <= 1

const page = await browser.newPage()
page.problems = []
page.notes = []
page.on('console', (m) => {
  if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) page.problems.push(m.text())
  if (m.type() === 'info' && m.text().includes('vue-pdf-annotator')) page.notes.push(m.text())
})
page.on('pageerror', (e) => page.problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await wait(600)
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  document.querySelector('#app').style.display = 'none'
  document.body.style.cssText = 'margin: 0; padding: 0'
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  window.vue = await import(vueUrl)
  window.lib = await import(`${window.__SRC}index.js`)
  // A bar of `bar` px, then #host (its own style), then a footer of `footer` px (0: none), all in
  // #frame (its own style); the viewer in #host.
  window.__layout = ({ frame = '', bar = 52, host = '', footer = 0, props = {} } = {}) => {
    if (window.__app) window.__app.unmount()
    document.querySelector('#frame')?.remove()
    window.scrollTo(0, 0)
    const el = document.createElement('div')
    el.id = 'frame'
    el.style.cssText = frame
    el.innerHTML = `<div id="bar" style="height: ${bar}px; flex: none; background: #ccc"></div><div id="host" style="${host}"></div>` +
      (footer ? `<footer style="height: ${footer}px; background: #ccc"></footer>` : '')
    document.body.append(el)
    window.__app = window.vue.createApp({ render: () => window.vue.h(window.lib.PdfAnnotatorViewer, { src: '/sample.pdf', ...props }) })
    window.__app.mount(el.querySelector('#host'))
  }
})
const loaded = () => page.waitForSelector('#host .pdfpv-page[data-page-number="1"] canvas').then(() => wait(700))
const layout = async (options) => {
  await page.evaluate((o) => window.__layout(o), options)
  await loaded()
}
/** The viewer's box, the window, and what scrolls. */
const measure = () => page.evaluate(() => {
  const viewer = document.querySelector('#host .pdfpv')
  const box = viewer.getBoundingClientRect()
  const pages = viewer.querySelector('.pdfpv-scroll')
  const scrollsInside = (root) => [...root.querySelectorAll('*')].some((el) => el.scrollHeight > el.clientHeight + 1 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowY))
  return {
    window: innerHeight,
    top: Math.round(box.top + scrollY),
    height: Math.round(box.height),
    pageScrolls: document.documentElement.scrollHeight > innerHeight + 1,
    pagesScroll: pages.scrollHeight > pages.clientHeight + 1,
    thumbsScroll: scrollsInside(viewer.querySelector('.pdfpv-sidebar')),
  }
})

// ===================== No height around it =====================
await layout({ bar: 52 })
s = await measure()
check('no height around it: the viewer fills the rest of the window, under the 52 px bar', near(s.height, s.window - 52) && s.top === 52, s)
check('... the browser page does not scroll: everything fits', !s.pageScrolls, s)
check('... the pages and the thumbnails scroll inside the viewer', s.pagesScroll && s.thumbsScroll, s)
check('... the console says so once, and how to choose a height', page.notes.length === 1 && /no height/.test(page.notes[0]) && /fills the rest of the window/.test(page.notes[0]) && page.notes[0].includes('style="height: 600px"'), page.notes)
check('... it is a note, not a warning', page.problems.length === 0, page.problems)

await page.setViewport({ width: 1400, height: 700 }); await wait(500)
s = await measure()
check('a smaller window: the viewer follows it', near(s.height, 700 - 52) && !s.pageScrolls, s)
await page.setViewport({ width: 1400, height: 860 }); await wait(500)
s = await measure()
check('... and a larger one', near(s.height, 860 - 52) && !s.pageScrolls, s)

await layout({ bar: 52 })
check('another viewer on the same page: no second note', page.notes.length === 1, page.notes)

// Padding and margins under it: room is left for them, so the page still does not scroll
await layout({ frame: 'padding-bottom: 10px; margin-bottom: 4px', bar: 52, host: 'padding-bottom: 6px; border-bottom: 2px solid #ccc' })
s = await measure()
check('padding, a border and a margin under it: they fit in the window too', near(s.height, s.window - 52 - 22) && !s.pageScrolls, s)
// A footer is content: the viewer still fills the rest of the window, and the page scrolls to the footer
await layout({ bar: 52, footer: 120 })
s = await measure()
check('a footer after it: the viewer fills the rest of the window; the page scrolls to the footer', near(s.height, s.window - 52) && s.pageScrolls, s)

// Less than half of the window left under it: the whole window, and the page scrolls to it
await layout({ bar: 700 })
s = await measure()
check('starting low on the page: the viewer is as high as the window', near(s.height, s.window) && s.top === 700, s)
check('... and still scrolls inside', s.pagesScroll && s.thumbsScroll, s)

// Hidden at first: it looks when it is shown
await page.evaluate(() => window.__layout({ bar: 52, host: 'display: none' })); await wait(1200)
await page.evaluate(() => { document.querySelector('#host').style.display = '' }); await loaded()
s = await measure()
check('hidden at first, then shown: it fills the rest of the window then', near(s.height, s.window - 52), s)

// ===================== A height of the developer's wins, with no note =====================
const notesBefore = page.notes.length
await layout({ bar: 52, host: 'height: 600px' })
s = await measure()
check('the element around it is 600 px: the viewer is 600 px', s.height === 600, s)
await layout({ bar: 52, host: 'height: 85vh' })
s = await measure()
check('85vh: 85% of the window, as asked', near(s.height, s.window * 0.85), s)
await layout({ frame: 'display: flex; flex-direction: column; height: 100vh', bar: 52, host: 'flex: 1; min-height: 0' })
s = await measure()
check('a flex layout that gives it the rest of the window: as the layout says', near(s.height, s.window - 52) && !s.pageScrolls, s)
await layout({ bar: 52, props: { layoutStyle: { height: '500px' } } })
s = await measure()
check('layout-style with a height, nothing around it: 500 px', s.height === 500, s)
check('... no note for any of these', page.notes.length === notesBefore, page.notes)

// ===================== The building blocks stay as they were =====================
await page.evaluate(() => {
  window.__app.unmount()
  document.querySelector('#frame').remove()
  const el = document.createElement('div')
  el.id = 'frame'
  el.innerHTML = '<div id="host"></div>'
  document.body.append(el)
  const annotator = window.lib.createPdfAnnotator({ src: '/sample.pdf' })
  window.__app = window.vue.createApp({ setup() { window.lib.provideAnnotator(annotator) }, render: () => window.vue.h(window.lib.PdfPages) })
  window.__app.mount(el.querySelector('#host'))
})
await loaded()
s = await page.evaluate(() => Math.round(document.querySelector('#host .pdfpv-pages').getBoundingClientRect().height))
check('<PdfPages> with no height still grows with its pages (no height is chosen for it)', s > 3000, s)

await page.evaluate(() => { window.__app.unmount(); document.querySelector('#frame').remove() })
await page.setViewport({ width: 1200, height: 800 }); await wait(300)
check('no warnings or errors', page.problems.length === 0, page.problems)
await page.close()
await browser.close()
process.exit(failures ? 1 : 0)
