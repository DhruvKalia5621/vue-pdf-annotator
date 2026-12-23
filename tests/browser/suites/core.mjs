// The instance inside the viewer: events and their sources, navigation, zoom, layouts, errors.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text().slice(0, 400)}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e}`))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const clickButton = (text) => page.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(t)).click(), text)
const logTop = (n = 4) => page.$$eval('.demo__log li', (lis, n) => lis.map((li) => li.textContent).filter((t) => !t.startsWith('history-change')).slice(0, n), n)
const pageBox = () => page.$eval('.pdfpv-page[data-page-number="1"]', (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
let failures = 0
const check = (label, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  -> ' + detail : ''}`) }

await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
// This suite tests the tools themselves: keep each tool on after drawing and ask for no comment
// (the viewer's defaults do both the other way; the drawflow suite tests them).
await page.evaluate(() => { for (const t of ['Keep tools', 'Comment after drawing']) [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith(t)).click() })
await new Promise((r) => setTimeout(r, 200))
await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-annot-layer')
await wait(700)

const all = await page.$$eval('.demo__log li', (lis) => lis.map((li) => li.textContent))
check('initial load events heard (document-loading + document-loaded)', all.some((l) => l.startsWith('document-loading [system]')) && all.some((l) => l.startsWith('document-loaded [system]')), JSON.stringify(all))
check('initial zoom-change (fit width after measuring) is [system]', all.some((l) => l.startsWith('zoom-change [system]')))

// --- user draws ---
await page.click('.pdfpv-tool[aria-label="Rectangle"]')
let b = await pageBox()
await page.mouse.move(b.x + b.w * 0.2, b.y + b.h * 0.2); await page.mouse.down()
await page.mouse.move(b.x + b.w * 0.5, b.y + b.h * 0.4, { steps: 5 }); await page.mouse.up()
await wait(200)
let top = await logTop(3)
check('toolbar tool click = tool-change [user]', (await page.$$eval('.demo__log li', (l) => l.map((x) => x.textContent))).some((l) => l.startsWith('tool-change [user] "rectangle"')))
check('drawing = annotation-created [user]', top.some((l) => l.startsWith('annotation-created [user]')), JSON.stringify(top))
check('drawing = annotations-change [user]', top.some((l) => l.startsWith('annotations-change [user] "1 items"')))
check('shape rendered', (await page.$$('.pdfpv-page[data-page-number="1"] [data-annotation-id]')).length === 1)

// --- select / move / resize / delete ---
await page.click('.pdfpv-tool[aria-label="Select"]')
await wait(100)
const cx = b.x + b.w * 0.35, cy = b.y + b.h * 0.3
await page.mouse.click(cx, cy); await wait(150)
check('click selects (8 handles)', (await page.$$('.pdfpv-handle')).length === 8)
check('select = annotation-selected [user]', (await logTop(1))[0].startsWith('annotation-selected [user]'))
await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 50, cy + 30, { steps: 4 }); await page.mouse.up(); await wait(150)
check('move = annotation-updated [user]', (await logTop(2)).some((l) => l.startsWith('annotation-updated [user]')))
const se = await page.$eval('.pdfpv-handle--se', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + 5, y: r.y + 5 } })
await page.mouse.move(se.x, se.y); await page.mouse.down(); await page.mouse.move(se.x + 40, se.y + 40, { steps: 4 }); await page.mouse.up(); await wait(150)
check('resize = annotation-updated [user]', (await logTop(2)).some((l) => l.startsWith('annotation-updated [user]')))
await page.keyboard.press('Delete'); await wait(150)
top = await logTop(3)
check('delete order: deleted, then change, then selected null', top[2]?.startsWith('annotation-deleted [user]') && top[1]?.startsWith('annotations-change [user]') && top[0]?.startsWith('annotation-selected [user] null'), JSON.stringify(top))

// --- API calls from code ---
await clickButton('Add locked annotation'); await wait(150)
check('addAnnotation() from code now fires annotation-created [api]', (await logTop(2)).some((l) => l.startsWith('annotation-created [api]')))
check('v-model JSON updated', (await page.$eval('.demo__json', (el) => JSON.parse(el.textContent).length)) === 1)
const lockedCenter = await page.$eval('.pdfpv-page[data-page-number="1"] [data-annotation-id]', (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
await page.mouse.click(lockedCenter.x, lockedCenter.y); await wait(100)
await page.keyboard.press('Delete'); await wait(100)
check('locked annotation: user Delete refused', (await page.$$('[data-annotation-id]')).length === 1)
await clickButton('Clear all'); await wait(150)
top = await logTop(3)
check('clearAnnotations() fires annotation-deleted [api] per item', top.some((l) => l.startsWith('annotation-deleted [api]')), JSON.stringify(top))

await clickButton('goToPage(3)'); await wait(300)
check('goToPage(3) = page-change [api] and toolbar shows 3', (await logTop(1))[0] === 'page-change [api] 3' && (await page.$eval('.pdfpv-toolbar__page-input', (i) => i.value)) === '3', JSON.stringify(await logTop(2)))
const scrolled = await page.$eval('.pdfpv-scroll', (el) => el.scrollTop)
check('goToPage scrolled the view', scrolled > 100, `scrollTop=${scrolled}`)
await clickButton('nextPage()'); await wait(300)
check('nextPage() = page-change [api] 4', (await logTop(1))[0] === 'page-change [api] 4')
await clickButton('setZoom(1.5)'); await wait(200)
check('setZoom(1.5) = zoom-change [api]', (await logTop(3)).some((l) => l.startsWith('zoom-change [api] {"mode":"custom","scale":1.5}')), JSON.stringify(await logTop(3)))
check('zoom menu shows 150%', (await page.$eval('.pdfpv-toolbar__zoom .pdfpv-menu__button', (b) => b.textContent.trim())) === '150%')
await clickButton("setZoom('fit-page')"); await wait(200)
check("setZoom('fit-page') = zoom-change [api]", (await logTop(3)).some((l) => l.startsWith('zoom-change [api] {"mode":"fit-page"')))
await clickButton("setTool('ellipse')"); await wait(100)
check("setTool('ellipse') = tool-change [api]", (await logTop(1))[0] === 'tool-change [api] "ellipse"')
await clickButton('getState()'); await wait(100)
check('getState() returns a snapshot', (await logTop(1))[0].startsWith('getState()'), (await logTop(1))[0])

// --- user scrolling ---
await page.$eval('.pdfpv-scroll', (el) => (el.scrollTop = 0)); await wait(400)
check('scrolling = page-change [user]', (await logTop(3)).some((l) => l.startsWith('page-change [user]')), JSON.stringify(await logTop(3)))

// --- read-only via prop (sync) ---
await clickButton('Viewer read-only'); await wait(150)
check('read-only prop: tool falls back to select, [sync]', (await logTop(2)).some((l) => l === 'tool-change [sync] "select"'), JSON.stringify(await logTop(2)))
check('read-only: drawing tools disabled', await page.$eval('.pdfpv-tool[aria-label="Rectangle"]', (b) => b.disabled))
await clickButton('Viewer read-only'); await wait(100)

// --- layouts via v-model (playground calls viewer.setLayoutMode -> api) ---
await clickButton('facing'); await wait(250)
check('layout-change [api] facing', (await logTop(4)).some((l) => l === 'layout-change [api] "facing"'), JSON.stringify(await logTop(4)))
check('facing layout renders 2 pages per row', (await page.$$eval('.pdfpv-row', (rows) => rows[0].querySelectorAll('.pdfpv-page').length)) === 2)
await clickButton('continuous'); await wait(250)

// --- standalone instance (no viewer) ---
const note = () => page.$eval('.demo__note', (el) => el.textContent.replace(/\s+/g, ' '))
check('standalone instance loaded with no viewer', (await note()).includes('5 pages'), await note())
await page.evaluate(() => [...document.querySelectorAll('.demo__note button')].find((b) => b.textContent === 'nextPage()').click()); await wait(100)
check('standalone nextPage() works and reports [api]', (await note()).includes('current page 2') && (await note()).includes('page-change 2 [api]'), await note())

// --- file switching (props -> sync) ---
await clickButton('Invalid PDF'); await wait(1200)
check('invalid PDF: error shown, error event [sync]', (await page.$('.pdfpv__status--error')) !== null && (await logTop(3)).some((l) => l.startsWith('error [sync]')), JSON.stringify(await logTop(3)))
await clickButton('Missing file'); await wait(1200)
check('missing file: error message', (await page.$eval('.pdfpv__status--error', (e) => e.textContent)).includes('could not be found'))
await clickButton('Valid PDF'); await wait(1500)
check('valid PDF recovers', (await page.$$('.pdfpv-page')).length === 5 && (await logTop(6)).some((l) => l.startsWith('document-loaded [sync]')), JSON.stringify(await logTop(6)))

console.log(`\n${failures} failure(s)`)
console.log('--- console problems ---\n' + (problems.join('\n') || 'none'))
await browser.close()
