// Clicking selects the right annotation (and nothing on empty space).
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1100 })
const page = await browser.newPage()
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
// This suite checks the annotation list too: switch on its tab (not shown by default), and open it.
await page.evaluate(() => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith('Annotations tab')).click())
await new Promise((r) => setTimeout(r, 300))
await page.click('[data-panel-tab="annotations"]')
await new Promise((r) => setTimeout(r, 200))
await new Promise((r) => setTimeout(r, 700))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await page.$eval('.pdfpv-page[data-page-number="1"]', (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const at = (fx, fy) => ({ x: b.x + b.w * fx, y: b.y + b.h * fy })
async function drag(a, c, steps = 6) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(c.x, c.y, { steps }); await page.mouse.up(); await wait(150) }
const tool = (l) => page.click(`.pdfpv-tool[aria-label="${l}"]`)
const json = async () => JSON.parse(await page.$eval('.demo__json', (e) => e.textContent))

// Draw one of each with the tools (all within the visible part of page 1: y < 0.8)
await tool('Rectangle'); await drag(at(0.1, 0.45), at(0.3, 0.55))
await tool('Ellipse'); await drag(at(0.35, 0.45), at(0.55, 0.55))
await tool('Arrow'); await drag(at(0.6, 0.45), at(0.9, 0.55))
await tool('Freehand'); await page.mouse.move(at(0.1, 0.65).x, at(0.1, 0.65).y); await page.mouse.down()
for (let i = 1; i <= 20; i++) await page.mouse.move(at(0.1 + i * 0.015, 0.65).x, at(0.1, 0.65 + 0.02 * Math.sin(i / 2)).y)
await page.mouse.up(); await wait(150)
await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.addAnnotation({ type: 'highlight', pageNumber: 1, geometry: { rects: [{ x: 0.6, y: 0.62, width: 0.3, height: 0.06 }] }, content: { quote: 'x' } })); await wait(200)
await tool('Text'); await wait(150); await page.mouse.click(at(0.1, 0.38).x, at(0.1, 0.38).y); await wait(250); console.log('page box', b, 'active:', await page.evaluate(() => document.activeElement?.className)); await page.keyboard.type('Note'); await page.keyboard.press('Escape'); await wait(150)
await tool('Select'); await wait(200)

const list = await json()
const idOf = (type) => list.find((a) => a.type === type).id
console.log('drawn:', list.map((a) => a.type).join(', '))
const freehandPoint = list.find((a) => a.type === 'freehand').geometry.points[3]
const textBox = list.find((a) => a.type === 'text').geometry

const cases = [
  ['inside rectangle', at(0.2, 0.5), 'rectangle'],
  ['inside ellipse', at(0.45, 0.5), 'ellipse'],
  ['on arrow line', at(0.75, 0.5), 'arrow'],
  ['on arrowhead', at(0.885, 0.545), 'arrow'],
  ['on freehand stroke', at(freehandPoint.x, freehandPoint.y), 'freehand'],
  ['inside highlight', at(0.75, 0.65), 'highlight'],
  ['on text', at(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2), 'text'],
  ['empty page', at(0.6, 0.3), null],
  ['empty, near arrow (20px off)', { x: at(0.75, 0.5).x, y: at(0.75, 0.5).y + 20 }, null],
  ['inside rectangle again', at(0.15, 0.47), 'rectangle'],
]
let failures = 0
for (const [label, p, type] of cases) {
  await page.mouse.click(p.x, p.y); await wait(120)
  const selected = await page.$eval('.pdfpv-annot-item.is-selected strong', (e) => e.textContent).catch(() => null)
  const ok = type === null ? selected === null : selected?.toLowerCase() === type
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(30)} -> ${selected ?? 'nothing selected'}`)
}
console.log(`\n${failures} failure(s)`)
await browser.close()
