// Text tools on rotated pages and sideways text; unsafe colors.
import { join } from 'node:path'
import { BASE, ROOT, launchBrowser } from '../support/setup.mjs'
import fs from 'node:fs'
const src = fs.readFileSync(join(ROOT, 'public', 'sample.pdf'), 'latin1')
const stream = 'BT /F1 14 Tf 0 1 -1 0 300 200 Tm (Placeholder text so you can read sideways) Tj ET'
const sideways = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj\n4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`
const browser = await launchBrowser({ width: 1500, height: 1100 })
const page = await browser.newPage()
const problems = []; page.on('pageerror', (e) => problems.push(e.message)); 
// (PDF.js remarks on the hand-made PDFs below start with "Warning:".)
page.on('console', (m) => ['error', 'warn'].includes(m.type()) && !m.text().startsWith('Warning: ') && problems.push(m.text()))
let outside = 0; await page.setRequestInterception(true); page.on('request', (r) => r.url().includes('tracker.invalid') ? (outside++, r.abort()) : r.continue())
let failures = 0
const check = (l, ok, x = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}${ok ? '' : ' -> ' + JSON.stringify(x)}`) }
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(900)
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const cases = [[0, src, 0], [90, src, 90], [180, src, 180], [270, src, 270], ['sideways text', sideways, 270]]
for (const [name, data, want] of cases) {
  const b64 = Buffer.from(typeof name === 'number' && name ? data.replace(/\/Type\s*\/Page(?!s)/g, (m) => `${m} /Rotate ${name}`) : data, 'latin1').toString('base64')
  await page.evaluate(`(async () => { const p = ${P}; p.setAnnotations([]); await p.load(Uint8Array.from(atob('${b64}'), (c) => c.charCodeAt(0))); p.setTool('text-select'); p.setZoom('fit-page'); p.goToPage(1) })()`)
  await wait(1200)
  const b = await page.evaluate(() => {
    const layer = document.querySelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer')
    const e = [...layer.querySelectorAll('span')].find((x) => x.textContent.startsWith('Placeholder') && x.firstChild.nodeType === 3)
    const R = (i) => { const r = document.createRange(); r.setStart(e.firstChild, i); r.setEnd(e.firstChild, i + 1); const q = r.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } }
    // Is there ink on the canvas under the text layer's words?
    const c = document.querySelector('.pdfpv-page[data-page-number="1"] canvas'); const cr = c.getBoundingClientRect(); const s = e.getBoundingClientRect(); const k = c.width / cr.width
    const d = c.getContext('2d').getImageData((s.x - cr.x) * k, (s.y - cr.y) * k, s.width * k, s.height * k).data
    let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128 && d[i + 3] > 128) ink++
    return { a: R(12), b: R(15), gap: R(16), ink: ink / (d.length / 4) }
  })
  check(`${name}: the text layer lies on the visible words`, b.ink > 0.05, b)
  const len = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y); const ux = (b.b.x - b.a.x) / len; const uy = (b.b.y - b.a.y) / len
  // Start and end 1px inside the first and last letter. (Starting in the space before
  // the word can fail in Chrome on the first drag after a load, at some sizes.)
  const half = len / 6 - 1
  await page.mouse.move(b.a.x - ux * half, b.a.y - uy * half); await page.mouse.down(); await page.mouse.move(b.b.x + ux * half, b.b.y + uy * half, { steps: 10 }); await page.mouse.up(); await wait(400)
  await page.click('[data-text-action="replace"]'); await wait(200); await page.keyboard.type('words'); await page.keyboard.press('Enter'); await wait(300)
  const far = await page.evaluate(() => { const e = [...document.querySelectorAll('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span')].find((x) => x.textContent.startsWith('Placeholder') && x.firstChild.nodeType === 3); const r = document.createRange(); r.setStart(e.firstChild, 23); r.setEnd(e.firstChild, 24); const q = r.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } })
  await page.mouse.click(far.x, far.y); await wait(300); await page.click('[data-text-action="insert"]'); await wait(200); await page.keyboard.type('new'); await page.keyboard.press('Enter'); await wait(300)
  const r = await page.evaluate(`(() => { const list = ${P}.getState().annotations; const bar = document.querySelector('.pdfpv-shape--mark rect:not(.pdfpv-hit)').getBoundingClientRect(); const tags = [...document.querySelectorAll('.pdfpv-edit__tag')].map((t) => t.getBoundingClientRect().toJSON()); const caret = document.querySelector('.pdfpv-edit__caret').getBoundingClientRect(); return { list, bar: bar.toJSON(), tags, caret: caret.toJSON() } })()`)
  const [rep, ins] = r.list
  check(`${name}: quote and rotation saved`, rep?.content.quote === 'text' && rep.geometry.rects.length === 1 && (rep.geometry.rotation ?? 0) === want && (ins?.geometry.rotation ?? 0) === want, r.list)
  check(`${name}: the line runs along the word, through its middle`, (want % 180 ? r.bar.height > r.bar.width * 4 : r.bar.width > r.bar.height * 4) && Math.hypot(r.bar.x + r.bar.width / 2 - (b.a.x + b.b.x) / 2, r.bar.y + r.bar.height / 2 - (b.a.y + b.b.y) / 2) < 3, { bar: r.bar, b })
  const cx = r.caret.x + r.caret.width / 2 - far.x; const cy = r.caret.y + r.caret.height / 2 - far.y
  check(`${name}: caret at the word end, tags within 2 lines`, Math.abs(cx * ux + cy * uy) < 12 && Math.abs(-cx * uy + cy * ux) < 14 && ins.content.before.endsWith('can') | ins.content.before.endsWith('you'), { cx, cy, ins })
  const a = await page.evaluate(`(async () => { const p = ${P}; const s = p.getState().annotations; p.setAnnotations(JSON.parse(JSON.stringify(s))); return JSON.stringify(p.getState().annotations) === JSON.stringify(s) })()`)
  check(`${name}: save + load identical`, a)
}
// Colors and limits
const c = await page.evaluate(`(async () => { const p = ${P}; p.setAnnotations([]); const out = {}
  const g = { x: .2, y: .2, width: .2, height: .02, rects: [{ x: .2, y: .2, width: .2, height: .02 }], points: [{ x: .1, y: .1 }, { x: .3, y: .3 }] }
  for (const u of ['url(https://tracker.invalid/a.png)', 'image-set("https://tracker.invalid/a.png" 1x)', 'var(--x, url(https://tracker.invalid/a))', 'red; background: url(https://tracker.invalid/a)', '\\\\75rl(https://tracker.invalid/a)', 'banana', 5, {}])
    for (const type of ['rectangle','ellipse','arrow','freehand','highlight','underline','strikeout','replace','insert','text','comment']) {
      const a = await p.addAnnotation({ type, pageNumber: 1, geometry: g, content: { text: 'a' }, appearance: { fillColor: u, strokeColor: u, textColor: u } }); p.selectAnnotation(a.id)
      for (const k of ['fillColor', 'strokeColor', 'textColor']) if (a.appearance[k] === u) out.bad = [type, u] }
  p.setToolStyle('comment', { fillColor: 'url(https://tracker.invalid/t)' }); out.tool = p.state.toolStyles.comment.fillColor
  out.good = []; for (const v of ['#abc', '#AABBCC', '#aabbccdd', 'red', 'transparent', 'rgb(1, 2, 3)', 'rgba(1,2,3,.5)', 'hsl(120deg 50% 50%)', 'oklch(60% 0.1 200)', 'var(--brand)']) { const a = await p.addAnnotation({ type: 'rectangle', pageNumber: 1, geometry: g, appearance: { strokeColor: v, strokeWidth: 1e9 } }); if (a.appearance.strokeColor !== v) out.good.push(v); out.w = a.appearance.strokeWidth }
  return out })()`)
await wait(600)
check('bad colors fall back for every type, no outside request', !c.bad && c.tool === '#f59e0b' && outside === 0, { c, outside })
check('real colors are kept; width limited to 100', c.good.length === 0 && c.w === 100, c)
check('no errors or warnings', problems.length === 0, problems)
console.log(failures ? `${failures} FAILED` : 'ALL PASS'); await browser.close()
