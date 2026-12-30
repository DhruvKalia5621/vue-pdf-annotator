// The building blocks (PdfPages, PdfToolbar, ...) used without the full viewer.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + extra}`) }
async function drag(a, c) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(c.x, c.y, { steps: 6 }); await page.mouse.up(); await wait(150) }
const pageBox = (n = 1) => page.$eval(`.pdfpv-page[data-page-number="${n}"]`, (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const at = (b, fx, fy) => ({ x: b.x + b.w * fx, y: b.y + b.h * fy })

// ===================== FULL VIEWER (rebuilt from blocks) =====================
console.log('--- full viewer ---')
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' }); await wait(800)
// This suite checks the annotation list too: switch on its tab (not shown by default), and open it.
await page.evaluate(() => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith('Annotations tab')).click())
await new Promise((r) => setTimeout(r, 300))
await page.click('[data-panel-tab="annotations"]')
await new Promise((r) => setTimeout(r, 200))
const P = 'document.querySelector("#app").__vue_app__._instance.refs.viewer.instance'
const thumbs = await page.$$eval('.pdfpv-sidebar .pdfpv-thumb img', (imgs) => imgs.map((i) => ({ src: i.src, ok: i.complete && i.naturalWidth > 0 })))
check('sidebar thumbnails are <img> from blob URLs', thumbs.length >= 3 && thumbs.every((t) => t.src.startsWith('blob:') && t.ok), JSON.stringify(thumbs.slice(0, 2)))
check('no <canvas> left in the sidebar', (await page.$$('.pdfpv-sidebar canvas')).length === 0)
const sizes = await page.$$eval('.pdfpv-sidebar .pdfpv-thumb img', (imgs) => imgs.map((i) => { const r = i.getBoundingClientRect(); return [i.getAttribute('width'), i.getAttribute('height'), Math.round(r.width), Math.round(r.height)] }))
check('each thumbnail has its width and height in its tag, the size it is shown at (no jump when it arrives)', sizes.length >= 3 && sizes.every(([w, h, shownW, shownH]) => w === String(shownW) && h === String(shownH)), JSON.stringify(sizes.slice(0, 2)))
await page.evaluate(`window.__ev = []; ${P}.on('page-change', (p, m) => window.__ev.push(p + ':' + m.source))`)
await page.click('.pdfpv-sidebar .pdfpv-thumb[data-thumb="3"]'); await wait(300)
check('clicking thumbnail 3 goes to page 3 (source user)', (await page.evaluate('window.__ev')).includes('3:user'), JSON.stringify(await page.evaluate('window.__ev')))
check('thumbnail 3 marked active', await page.$eval('.pdfpv-thumb[data-thumb="3"]', (e) => e.classList.contains('is-active')))
await page.click('.pdfpv-tool[aria-label="Next page"]').catch(() => {})
await page.click('button[aria-label="Next page"]'); await wait(300)
check('toolbar Next page works (page 4)', (await page.evaluate(`${P}.state.currentPage`)) === 4)
const pickZoom = async (value) => { await page.click('.pdfpv-toolbar__zoom .pdfpv-menu__button'); await wait(100); await page.click(`.pdfpv-toolbar__zoom [data-value="${value}"]`); await wait(300) }
await pickZoom('1.5')
check('toolbar zoom menu works', (await page.evaluate(`${P}.state.scale`)) === 1.5)
await pickZoom('fit-width')
await page.click('#pdfpv-tab-outline'); await wait(200)
check('outline tab shows the outline block', await page.$eval('.pdfpv-outline-panel', (e) => e.offsetParent !== null))
await page.click('#pdfpv-tab-thumbnails'); await wait(200)
// A label needs a role that allows one: screen readers ignore it on a plain box (axe: aria-prohibited-attr)
const roles = await page.evaluate(() => Object.fromEntries(['.pdfpv-scroll', '.pdfpv-thumbs-panel', '.pdfpv-outline-panel'].map((s) => {
  const el = document.querySelector(s)
  return [s, el && `${el.getAttribute('role')} "${el.getAttribute('aria-label')}"`]
})))
check('the pages, thumbnails and outline have a role for their label', roles['.pdfpv-scroll'] === 'region "Document pages"' && roles['.pdfpv-thumbs-panel'] === 'group "Page thumbnails"' && roles['.pdfpv-outline-panel'] === 'group "Document outline"', roles)

// Delete key: exactly one delete (hook counts calls) from pages and from list
await page.evaluate(`window.__del = 0; ${P}.addHook('before-delete', () => { window.__del++ })`)
await page.evaluate(`${P}.goToPage(1)`); await wait(300)
let b = await pageBox(1)
await page.click('.pdfpv-tool[aria-label="Rectangle"]'); await drag(at(b, 0.2, 0.2), at(b, 0.4, 0.3))
await page.click('.pdfpv-tool[aria-label="Select"]'); await wait(100)
await page.mouse.click(at(b, 0.3, 0.25).x, at(b, 0.3, 0.25).y); await wait(100)
await page.keyboard.press('Delete'); await wait(200)
check('Delete on pages: removed, hook ran once (no double handling)', (await page.evaluate(`${P}.state.annotations.length`)) === 0 && (await page.evaluate('window.__del')) === 1, `del=${await page.evaluate('window.__del')}`)
await page.click('.pdfpv-tool[aria-label="Ellipse"]'); await drag(at(b, 0.2, 0.2), at(b, 0.4, 0.3))
await page.click('.pdfpv-annot-item__main'); await wait(150)
check('list click selects', (await page.evaluate(`${P}.state.selectedId`)) !== null)
await page.keyboard.press('Delete'); await wait(200)
check('Delete with focus in the list: removed once', (await page.evaluate(`${P}.state.annotations.length`)) === 0 && (await page.evaluate('window.__del')) === 2, `del=${await page.evaluate('window.__del')}`)
check('viewer blocks do not start their own theme', (await page.$$('.pdfpv .pdfpv-root')).length === 0)

// ===================== BUILDING BLOCKS PAGE =====================
console.log('--- building blocks page ---')
await page.goto(`${BASE}/#/blocks`, { waitUntil: 'networkidle0' }); await wait(1000)
const B = 'document.querySelector("#app").__vue_app__._instance.refs.viewer.annotator'
const present = await page.evaluate(() => ['.pdfpv-toolbar', '.pdfpv-pages', '.pdfpv-thumbs-panel', '.pdfpv-annotations'].map((s) => !!document.querySelector(s)))
check('toolbar, pages, thumbnails, list all render', present.every(Boolean), JSON.stringify(present))
check('no full viewer on this page', (await page.$$('.pdfpv')).length === 0)
check('each block is its own theme root', (await page.$$('.pdfpv-root[data-theme="light"]')).length === 5) // + style bar
const layout = await page.evaluate(() => {
  const x = (s) => document.querySelector(s).getBoundingClientRect().x
  return { list: x('.pdfpv-annotations'), pages: x('.pdfpv-pages'), thumbs: x('.pdfpv-thumbs-panel') }
})
check('custom layout: list left, pages middle, thumbnails right', layout.list < layout.pages && layout.pages < layout.thumbs, JSON.stringify(layout))
const pagesH = await page.$eval('.pdfpv-pages', (e) => e.getBoundingClientRect().height)
check('pages fill the grid height', pagesH > 600, pagesH)
const tw = await page.$eval('.pdfpv-thumb img', (e) => e.getBoundingClientRect().width)
check('thumbnail width prop (110px) respected', Math.abs(tw - 110) < 2, tw)

await page.evaluate(() => [...document.querySelectorAll('.blocks__bar button')].find((x) => x.textContent.trim() === 'Box').click()); await wait(100)
check('own button -> setTool reflected in library toolbar', await page.$eval('.pdfpv-tool[aria-label="Rectangle"]', (e) => e.classList.contains('is-active')))
b = await pageBox(1)
await drag(at(b, 0.2, 0.2), at(b, 0.45, 0.3))
check('drawing on <PdfPages> works', (await page.evaluate(`${B}.state.annotations.length`)) === 1)
check('list block shows it', (await page.$$('.pdfpv-annot-item')).length === 1)
check('own status bar shows count', (await page.$eval('.blocks__bar', (e) => e.textContent)).includes('1 markups'))
await page.click('.pdfpv-tool[aria-label="Select"]'); await wait(100)
await page.mouse.click(at(b, 0.3, 0.25).x, at(b, 0.3, 0.25).y); await wait(100)
check('selecting on pages highlights in list', await page.$eval('.pdfpv-annot-item', (e) => e.classList.contains('is-selected')))
await page.keyboard.press('Delete'); await wait(200)
check('Delete key works in standalone <PdfPages>', (await page.evaluate(`${B}.state.annotations.length`)) === 0)

await page.click('.pdfpv-thumbs-panel .pdfpv-thumb[data-thumb="4"]'); await wait(400)
check('right-side thumbnails navigate', (await page.evaluate(`${B}.state.currentPage`)) === 4)
const p4 = await pageBox(4); const pagesTop = await page.$eval('.pdfpv-scroll', (e) => e.getBoundingClientRect().y)
check('pages scrolled to page 4 (view attached)', Math.abs(p4.y - pagesTop) < 40, `${p4.y} vs ${pagesTop}`)
check('footer shows last event with source', (await page.$eval('footer', (e) => e.textContent)).includes('[user]'))

await page.evaluate(() => [...document.querySelectorAll('.blocks__bar button')].find((x) => x.textContent.startsWith('Theme')).click()); await wait(150)
check('theme switch: all blocks dark', (await page.$$('.pdfpv-root[data-theme="dark"]')).length === 5)
const bg = await page.$eval('.pdfpv-annotations', (e) => getComputedStyle(e).backgroundColor)
check('dark colors applied to standalone block', bg === 'rgb(29, 30, 33)', bg)

// error slot + empty doc
await page.evaluate(`${B}.load('/does-not-exist.pdf')`); await wait(800)
check('#error slot used', (await page.$eval('.pdfpv-pages', (e) => e.textContent)).includes('Sorry: The PDF could not be found'), await page.$eval('.pdfpv-pages', (e) => e.textContent))
check('thumbnails emptied for failed doc', (await page.$$('.pdfpv-thumb')).length === 0)
await page.evaluate(`${B}.load('/sample.pdf')`); await wait(1200)
check('reload: thumbnails back as images', (await page.$$eval('.pdfpv-thumb img', (i) => i.length)) >= 3)

// missing instance -> clear error
const err = await page.evaluate(async () => {
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h } = await import(vueUrl)
  const { PdfPages } = await import(`${window.__SRC}index.js`)
  const el = document.createElement('div'); document.body.appendChild(el)
  const app = createApp({ render: () => h(PdfPages) })
  const messages = []
  app.config.errorHandler = (e) => { messages.push(e.message) }
  const orig = console.warn; console.warn = () => {}
  app.mount(el); console.warn = orig
  app.unmount(); el.remove()
  return messages[0]
})
check('block without instance -> helpful error', /needs an annotator instance/.test(err ?? ''), err)

check('no console errors/warnings', problems.length === 0, problems.join('\n'))
console.log(`\n${failures} failure(s)`)
await browser.close()
