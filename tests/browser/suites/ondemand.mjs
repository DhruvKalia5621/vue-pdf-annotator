// loadOnDemand: how much of a big file is really downloaded.
import { BASE, BIG_PDF, FILES, launchBrowser } from '../support/setup.mjs'
import { statSync } from 'node:fs'

const FILE = statSync(BIG_PDF).size
const URL_PDF = `${FILES}/big.pdf`
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 600))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sent = async () => (await (await fetch(`${FILES}/log`)).json()).reduce((s, e) => s + e.sent, 0)
const pct = (n) => Math.round((n / FILE) * 100)
const reset = () => fetch(`${FILES}/reset`)

// A fresh app in the page for each case
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const vue = await import(vueUrl)
  const lib = await import(`${window.__SRC}index.js`)
  window.__lib = lib; window.__vue = vue
  window.__mount = (render) => {
    window.__app?.unmount()
    document.querySelector('#host')?.remove()
    const host = document.createElement('div'); host.id = 'host'; host.style.height = '900px'; document.body.append(host)
    window.__app = vue.createApp({ render }); window.__app.mount(host)
  }
  window.__viewer = vue.ref(null)
})
const viewer = (props) => page.evaluate((props) => {
  const { h } = window.__vue
  window.__mount(() => h(window.__lib.PdfAnnotatorViewer, { ref: window.__viewer, ...props }))
}, props)
const P = 'window.__viewer.value.instance'
const drawn = (n, timeout = 20000) => page.waitForFunction((n) => {
  const c = document.querySelector(`#host .pdfpv-page[data-page-number="${n}"] canvas`)
  return c && c.width > 0
}, { timeout }, n).then(() => true, () => false)

// ----- 1. Full viewer, load-on-demand -----
await reset()
await viewer({ src: URL_PDF, loadOnDemand: true })
check('on-demand viewer: page 1 drawn', await drawn(1))
await wait(6000)
let bytes = await sent()
check(`on-demand viewer: reading page 1, 6s idle -> small download (${pct(bytes)}%)`, pct(bytes) <= 10, bytes)
check('thumbnails still shown in the sidebar', (await page.$$('#host .pdfpv-thumb__img')).length > 0)
await page.evaluate(`${P}.goToPage(60)`)
check('on-demand viewer: jump to page 60 -> drawn', await drawn(60))
await wait(3000)
const after60 = await sent()
// The viewer draws the pages around 60, and the sidebar thumbnails follow to page 60 too.
check(`on-demand viewer: after page 60, still small (${pct(after60)}%) and more than before`, pct(after60) <= 25 && after60 > bytes, { bytes, after60 })
const totalPages = await page.evaluate(`${P}.state.totalPages`)
check('on-demand viewer: all 100 pages known', totalPages === 100, totalPages)

// ----- 2. Same viewer without the prop (today's behavior) -----
await reset()
await viewer({ src: URL_PDF })
check('default viewer: page 1 drawn', await drawn(1))
await wait(6000)
bytes = await sent()
check(`default viewer: whole file downloaded in the background (${pct(bytes)}%)`, pct(bytes) >= 95, bytes)

// ----- 3. Building blocks + headless option -----
await reset()
await page.evaluate((url) => {
  const { h } = window.__vue
  const lib = window.__lib
  const annotator = lib.createPdfAnnotator({ src: url, loadOnDemand: true })
  window.__blocks = annotator
  window.__mount(() => h({ setup() { lib.provideAnnotator(annotator); return () => h('div', { style: 'height:900px;display:flex' }, [h(lib.PdfPages)]) } }))
}, URL_PDF)
check('createPdfAnnotator({ loadOnDemand }) + <PdfPages>: page 1 drawn', await drawn(1))
await wait(4000)
bytes = await sent()
check(`building blocks: small download (${pct(bytes)}%)`, pct(bytes) <= 10, bytes)
const t = await page.evaluate(async () => { const s = performance.now(); await window.__blocks.renderThumbnail({ pageNumber: 90, width: 120 }); return performance.now() - s })
bytes = await sent()
check(`headless renderThumbnail(90) works on demand (${(t / 1000).toFixed(1)}s, ${pct(bytes)}%)`, pct(bytes) <= 15, bytes)

// ----- 4. Bytes: no effect, still opens -----
const s = await page.evaluate(async (url) => {
  const data = new Uint8Array(await (await fetch(url)).arrayBuffer())
  const p = window.__lib.createPdfAnnotator({ src: data, loadOnDemand: true })
  await new Promise((r) => p.once('document-loaded', r))
  const n = p.state.totalPages; p.destroy(); return n
}, URL_PDF)
check('bytes with loadOnDemand: opens normally', s === 100, s)

// ----- 5. A server without range support: still opens (whole file) -----
await reset()
await viewer({ src: `${URL_PDF}?norange`, loadOnDemand: true })
check('no range support + loadOnDemand: still opens, page 1 drawn', await drawn(1, 30000))
const log = await (await fetch(`${FILES}/log`)).json()
check('no range support: no 206 requests (whole file instead)', log.every((e) => e.status !== 206), log.map((e) => e.status))

// The playground's own demo (FullViewer.vue) is unmounted by this test while its thumbnails load: its uncaught 'destroyed' is not ours.
const ours = problems.filter((p) => !p.includes('The instance was destroyed'))
check('no console errors or warnings', ours.length === 0, ours)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
