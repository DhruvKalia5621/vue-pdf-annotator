// Zoom with the mouse and the touchpad. Ctrl + wheel and a touchpad pinch (the browser sends it as
// Ctrl + wheel, in small steps) zoom the pages, not the website. The spot under the pointer stays
// put; the pages stretch at once and get sharp a moment after, never blank; 25% to 400%.
// wheel-zoom (default true) turns it off. The full viewer, <PdfPages> and mountPages(); not
// renderPage(), which keeps its own size.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 900 })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const near = (a, b, by) => Math.abs(a - b) <= by

const page = await browser.newPage()
const problems = []
const warnings = []
page.on('console', (m) => {
  if (!['warn', 'error'].includes(m.type()) || m.text().includes('404')) return
  if (m.text().includes('wheelZoom does nothing here')) warnings.push(m.text())
  else problems.push(m.text())
})
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await wait(600)
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  document.querySelector('#app').style.display = 'none'
  document.body.style.cssText = 'margin: 0; padding: 0'
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  window.vue = await import(vueUrl)
  window.lib = await import(`${window.__SRC}index.js`)
  // Page 1's picture: does it show something (not blank), does it fill its page, and how sharp is it.
  window.__picture = () => {
    const box = document.querySelector('#host .pdfpv-page[data-page-number="1"]')
    const canvas = box.querySelector('canvas')
    const width = box.getBoundingClientRect().width
    const shown = canvas.width > 0 && canvas.getContext('2d').getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 4), 1, 1).data[3] === 255
    return { shown, fills: Math.abs(canvas.getBoundingClientRect().width - width) <= 1, sharp: Math.abs(canvas.width - Math.floor(width * devicePixelRatio)) <= 1 }
  }
  // Look at page 1's picture on every frame, until stopped: how many frames, how many blank or not filling the page.
  window.__watch = () => {
    const seen = { frames: 0, blank: 0, unfilled: 0, drawn: 0 } // drawn: how often the picture got a new size
    let on = true
    let width = document.querySelector('#host .pdfpv-page[data-page-number="1"] canvas').width
    const tick = () => {
      if (!on) return
      const p = window.__picture()
      seen.frames++
      if (!p.shown) seen.blank++
      if (!p.fills) seen.unfilled++
      const now = document.querySelector('#host .pdfpv-page[data-page-number="1"] canvas').width
      if (now !== width) { seen.drawn++; width = now }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    window.__stopWatch = () => { on = false; return seen }
  }
  // Did the website see the wheel, and was it stopped? (The pages' own listener runs first.)
  window.addEventListener('wheel', (e) => (window.__lastWheel = { ctrl: e.ctrlKey, prevented: e.defaultPrevented }), { passive: true })
  // Show the pages one way, in #host (1000 x 700): 'viewer', 'pages' (<PdfPages>), 'mount' or 'one' (renderPage).
  window.__show = (kind, options = {}) => {
    window.__clear?.()
    const host = document.createElement('div')
    host.id = 'host'
    host.style.cssText = 'width: 1000px; height: 700px'
    document.body.append(host)
    window.__zooms = []
    const listen = (annotator) => {
      window.__annotator = annotator
      annotator.on('zoom-change', (zoom, meta) => window.__zooms.push({ ...zoom, source: meta.source }))
    }
    const { h, createApp } = window.vue
    if (kind === 'viewer') {
      const app = createApp({ render: () => h(window.lib.PdfAnnotatorViewer, { src: '/sample.pdf', ref: (c) => c && !window.__annotator && listen(c.instance), ...options }) })
      window.__annotator = null
      app.mount(host)
      window.__clear = () => { app.unmount(); host.remove() }
      return
    }
    const annotator = window.lib.createPdfAnnotator({ src: '/sample.pdf' })
    listen(annotator)
    if (kind === 'pages') {
      const app = createApp({ render: () => h(window.lib.PdfPages, { annotator, style: 'height: 100%', ...options }) })
      app.mount(host)
      window.__clear = () => { app.unmount(); annotator.destroy(); host.remove() }
    } else {
      const show = kind === 'mount' ? window.lib.mountPages : window.lib.renderPage
      window.__pages = show(annotator, { container: host, ...options })
      window.__clear = () => { annotator.destroy(); host.remove() }
    }
  }
})
const cdp = await page.createCDPSession()
/** A real wheel event at (x, y), with Ctrl held (modifiers 2), as a mouse or a touchpad sends it. */
const ctrlWheel = (x, y, deltaY) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY, modifiers: 2 })
/** A made-up Ctrl + wheel event: true when it was stopped (so the browser would not zoom the website). */
const madeUpCtrlWheel = (x, y, deltaY) => page.evaluate(({ x, y, deltaY }) => {
  const target = document.elementFromPoint(x, y)
  return !target.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY, clientX: x, clientY: y, bubbles: true, cancelable: true }))
}, { x, y, deltaY })
const show = async (kind, options) => {
  await page.evaluate((k, o) => window.__show(k, o), kind, options)
  await page.waitForSelector('#host .pdfpv-page[data-page-number="1"] canvas', { timeout: 30000 })
  await wait(900)
}
const zoom = () => page.evaluate(() => window.__annotator.getZoom())
/** Where a spot of a page is on the screen: fx, fy from 0 to 1 across the page. */
const spot = (n, fx, fy) => page.evaluate(({ n, fx, fy }) => {
  const r = document.querySelector(`#host .pdfpv-page[data-page-number="${n}"]`).getBoundingClientRect()
  return { x: r.left + fx * r.width, y: r.top + fy * r.height }
}, { n, fx, fy })
const picture = () => page.evaluate(() => window.__picture())
const watch = () => page.evaluate(() => window.__watch())
const stopWatch = () => page.evaluate(() => window.__stopWatch())
const pagesMiddle = () => page.evaluate(() => {
  const r = document.querySelector('#host .pdfpv-scroll').getBoundingClientRect()
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 3) }
})

// ===================== The full viewer =====================
await show('viewer')
let start = await zoom()
let at = await pagesMiddle()
await ctrlWheel(at.x, at.y, -100); await wait(300)
s = { ...(await zoom()), wheel: await page.evaluate(() => window.__lastWheel), events: await page.evaluate(() => window.__zooms.slice(-1)) }
check('Ctrl + one notch of the mouse wheel over the pages: about 10% more', s.mode === 'custom' && near(s.scale, start.scale * 1.1, 0.011), { start, s })
check('... the website does not zoom: the wheel is stopped', s.wheel?.ctrl === true && s.wheel.prevented === true, s.wheel)
check('... zoom-change, source user', s.events[0]?.source === 'user' && s.events[0].scale === s.scale, s.events)
let before = s.scale
await ctrlWheel(at.x, at.y, 100); await wait(300)
s = await zoom()
check('one notch the other way: back down', near(s.scale, before / 1.1, 0.011), { before, s })

// The spot under the pointer stays where it is
let target = await spot(1, 0.3, 0.6)
target = { x: Math.round(target.x), y: Math.round(target.y) }
await ctrlWheel(target.x, target.y, -100); await wait(150)
await ctrlWheel(target.x, target.y, -100); await wait(400)
s = await spot(1, 0.3, 0.6)
check('zooming in: the spot under the pointer stays under it', near(s.x, target.x, 3) && near(s.y, target.y, 3), { target, now: s })

// A touchpad pinch: many small steps, that add up
before = (await zoom()).scale
let during = null
await watch()
for (let i = 0; i < 30; i++) {
  await ctrlWheel(at.x, at.y, -2); await wait(25)
  if (i === 10) during = (await zoom()).scale
}
s = await zoom()
await wait(900)
let seen = await stopWatch()
check('a touchpad pinch: the zoom follows the fingers while they move', during > before && during < s.scale, { before, during, after: s.scale })
check('... and the steps add up: 30 small steps of 2 make about 1.82 times', near(s.scale, before * Math.exp(0.6), before * 0.04), { before, after: s.scale })
check('... page 1 is never blank, on any frame, and always fills its place', seen.frames > 20 && seen.blank === 0 && seen.unfilled === 0, seen)
check('... it stretches while the fingers move, and is drawn again once, when they stop', seen.drawn === 1, seen)
s = await picture()
check('... a moment after: sharp at the new size', s.shown && s.fills && s.sharp, s)

before = (await zoom()).scale
for (let i = 0; i < 25; i++) { await ctrlWheel(at.x, at.y, 0.4); await wait(20) }
await wait(300)
s = await zoom()
check('a very slow pinch: steps too small to see one by one still add up', near(s.scale, before * Math.exp(-0.1), 0.02), { before, after: s.scale })

// The + button: the page keeps its picture until the sharper one is drawn
// (The test PDF draws so fast that a blank frame would never show: a 20 times slower processor
// makes drawing a page take several frames, as a heavy page does.)
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 })
await watch()
await page.click('#host .pdfpv button[aria-label="Zoom in"]'); await wait(3000)
seen = await stopWatch()
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
// (This one passed before wheel zoom too: PDF.js draws a page again in one go. It guards that.)
check('the + button, on a slow computer: no blank frame while the sharper page is drawn', seen.frames > 5 && seen.blank === 0 && seen.unfilled === 0, seen)
await wait(600)

// The limits
for (let i = 0; i < 30; i++) await ctrlWheel(at.x, at.y, -300)
await wait(400)
check('at most 400%', (await zoom()).scale === 4, await zoom())
for (let i = 0; i < 40; i++) await ctrlWheel(at.x, at.y, 300)
await wait(400)
check('at least 25%', (await zoom()).scale === 0.25, await zoom())
await page.evaluate(() => window.__annotator.setZoom(1)); await wait(600)

// Without Ctrl: the wheel scrolls
before = await page.evaluate(() => document.querySelector('#host .pdfpv-scroll').scrollTop)
await page.mouse.move(at.x, at.y); await page.mouse.wheel({ deltaY: 300 }); await wait(400)
s = { top: await page.evaluate(() => document.querySelector('#host .pdfpv-scroll').scrollTop), zoom: await zoom() }
check('without Ctrl, the wheel scrolls the pages; the zoom stays', s.top > before && s.zoom.scale === 1, { before, s })

// wheel-zoom off
await show('viewer', { wheelZoom: false })
start = await zoom(); at = await pagesMiddle()
s = { stopped: await madeUpCtrlWheel(at.x, at.y, -100) }
await wait(300)
s.zoom = await zoom()
check(':wheel-zoom="false": Ctrl + wheel is left to the browser, the zoom stays', !s.stopped && s.zoom.scale === start.scale, { start, s })

// ===================== <PdfPages> and mountPages() =====================
await show('pages')
start = await zoom(); at = await pagesMiddle()
await ctrlWheel(at.x, at.y, -100); await wait(300)
s = await zoom()
check('<PdfPages>: Ctrl + wheel zooms too', near(s.scale, start.scale * 1.1, 0.011) && (await page.evaluate(() => window.__lastWheel.prevented)), { start, s })

await show('mount')
start = await zoom(); at = await pagesMiddle()
await ctrlWheel(at.x, at.y, -100); await wait(300)
s = await zoom()
check('mountPages(): Ctrl + wheel zooms too', near(s.scale, start.scale * 1.1, 0.011), { start, s })

await show('mount', { wheelZoom: false })
start = await zoom(); at = await pagesMiddle()
s = { stopped: await madeUpCtrlWheel(at.x, at.y, -100) }
await wait(300)
s.zoom = await zoom()
check('mountPages({ wheelZoom: false }): left to the browser', !s.stopped && s.zoom.scale === start.scale, { start, s })
await page.evaluate(() => window.__pages.update({ wheelZoom: true })); await wait(400)
await ctrlWheel(at.x, at.y, -100); await wait(300)
s = await zoom()
check('... update({ wheelZoom: true }) turns it on', near(s.scale, start.scale * 1.1, 0.011), { start, s })

// ===================== renderPage(): its own size =====================
await show('one')
start = await zoom()
const box = await page.evaluate(() => document.querySelector('#host .pdfpv-page').getBoundingClientRect().width)
const mid = await spot(1, 0.5, 0.5)
s = { stopped: await madeUpCtrlWheel(Math.round(mid.x), Math.round(mid.y), -100) }
await wait(300)
s.zoom = await zoom()
s.box = await page.evaluate(() => document.querySelector('#host .pdfpv-page').getBoundingClientRect().width)
check('renderPage(): Ctrl + wheel is left to the browser; the page keeps its size', !s.stopped && s.box === box && s.zoom.scale === start.scale, { box, s })
await show('one', { wheelZoom: true })
check('renderPage({ wheelZoom: true }): a warning that it does nothing there', warnings.length === 1 && /renderPage\(\) keeps its own size/.test(warnings[0]), warnings)

await page.evaluate(() => window.__clear())
check('no other warnings or errors', problems.length === 0, problems)
await browser.close()
process.exit(failures ? 1 : 0)
