// loadOnDemand: thumbnails wait until their page was opened.
import { statSync } from 'node:fs'
import { BASE, BIG_PDF, FILES, launchBrowser } from '../support/setup.mjs'
const FILE = statSync(BIG_PDF).size
const PDF = `${FILES}/big.pdf`
const browser = await launchBrowser({ width: 1500, height: 1000 })
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sent = async () => (await (await fetch(`${FILES}/log`)).json()).reduce((s, e) => s + e.sent, 0)
const pct = (n) => Math.round((n / FILE) * 100)

async function open(loadOnDemand) {
  const page = await browser.newPage()
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404') && !m.text().includes('destroyed')) problems.push(m.text()) })
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
  await page.evaluate(async () => {
    document.querySelector('#app').__vue_app__.unmount()
    const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
    window.__vue = await import(vueUrl)
    window.__lib = await import(`${window.__SRC}index.js`)
  })
  await fetch(`${FILES}/reset`)
  await page.evaluate((src, loadOnDemand) => {
    const { createApp, h, ref } = window.__vue
    window.__viewer = ref(null)
    const host = document.createElement('div'); host.style.height = '950px'; document.body.append(host)
    createApp({ render: () => h(window.__lib.PdfAnnotatorViewer, { ref: window.__viewer, src, loadOnDemand }) }).mount(host)
  }, PDF, loadOnDemand)
  await page.waitForFunction(() => window.__viewer.value?.instance?.state.isReady, { timeout: 60000 })
  return { page, problems }
}
const thumbs = (page) => page.$$eval('[data-thumb]', (els) => els.map((e) => ({ n: Number(e.dataset.thumb), img: !!e.querySelector('img'), waiting: e.hasAttribute('data-thumb-waiting') })))
const thumbHasImage = (page, n) => page.waitForFunction((n) => !!document.querySelector(`[data-thumb="${n}"] img`), { timeout: 30000 }, n).then(() => true, () => false)

// ----- With load-on-demand -----
let { page, problems } = await open(true)
check('page 1 thumbnail gets its picture (page 1 was opened)', await thumbHasImage(page, 1))
await wait(8000)
let bytes = await sent()
let t = await thumbs(page)
const shownWaiting = t.filter((x) => x.waiting).map((x) => x.n)
check(`reading page 1 for 8 s, sidebar open: small download (${pct(bytes)}%)`, pct(bytes) <= 15, bytes)
check(`unopened pages show placeholders (${shownWaiting.length} of them), no picture`, shownWaiting.length >= 3 && t.filter((x) => x.waiting).every((x) => !x.img), t.slice(0, 10))

// Click a placeholder: its page opens, then its thumbnail is drawn
const target = shownWaiting.find((n) => n > 2) ?? 4
const before = bytes
await page.click(`[data-thumb="${target}"]`)
check(`clicking placeholder ${target}: thumbnail drawn once its page was shown`, await thumbHasImage(page, target))
await wait(1500)
bytes = await sent()
const current = await page.evaluate(() => window.__viewer.value.instance.state.currentPage)
check(`went to page ${target}; downloaded a little more (${pct(before)}% -> ${pct(bytes)}%)`, current === target && bytes > before && pct(bytes) <= 30, { current, before, bytes })

// Jump to the last page: its thumbnail follows
await page.evaluate(() => window.__viewer.value.instance.goToPage(32))
check('jump to page 32: its thumbnail appears', await thumbHasImage(page, 32))
bytes = await sent()
check(`after page 32, total still small (${pct(bytes)}%)`, pct(bytes) <= 40, bytes)
check('no errors (on-demand)', problems.length === 0, problems)
await page.close()

// ----- Default: no placeholders -----
;({ page, problems } = await open(false))
check('default: page 1 thumbnail drawn', await thumbHasImage(page, 1))
await wait(3000)
t = await thumbs(page)
check('default: no placeholders; visible thumbnails get pictures', t.every((x) => !x.waiting) && t.filter((x) => x.img).length >= 4, t.slice(0, 10))
check('no errors (default)', problems.length === 0, problems)
await page.close()

console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
