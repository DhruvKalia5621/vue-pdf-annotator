// Choosing the tools: the tools option, the :tools prop, setTools().
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const problems = []
const warnings = []
page.on('console', (m) => {
  if (m.text().includes('404')) return
  if (m.type() === 'warn' && m.text().includes('[vue-pdf-annotator]')) warnings.push(m.text())
  else if (['error', 'warn'].includes(m.type())) problems.push(`[${m.type()}] ${m.text()}`)
})
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 800))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
let P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${P})`)
const buttons = (root = '') => page.$$eval(`${root} .pdfpv-tool`, (els) => els.map((e) => e.getAttribute('aria-label')).join(','))

// ----- Default: unchanged -----
check('default toolbar unchanged', (await buttons()) === 'Select,Rectangle,Ellipse,Arrow,Freehand,Select text,Text,Comment', await buttons())
let s = await run((p) => ({ tools: p.state.tools.join(','), hl: p.setTool('highlight'), back: p.setTool('select') }))
check('default: state.tools = toolbar tools; code-only setTool still works', s.tools === 'select,rectangle,ellipse,arrow,freehand,text-select,text,comment' && s.hl === true, s)

// ----- setTools -----
s = await run((p) => ({ ret: p.setTools(['comment', 'rectangle', 'text-select']).join(','), state: p.state.tools.join(',') }))
await wait()
check('setTools: select added first, order kept', s.ret === 'select,comment,rectangle,text-select' && s.state === s.ret, s)
check('toolbar shows only those, in that order', (await buttons()) === 'Select,Comment,Rectangle,Select text', await buttons())
s = await run((p) => ({ arrow: p.setTool('arrow'), hl: p.setTool('highlight'), rect: p.setTool('rectangle'), active: p.state.activeTool }))
check('setTool refuses left-out tools (incl. code-only), accepts listed', s.arrow === false && s.hl === false && s.rect === true && s.active === 'rectangle', s)
s = await run((p) => { window.__tc = []; const off = p.on('tool-change', (id, m) => window.__tc.push(`${id}/${m.source}`)); p.setTools(['ellipse']); off(); return { active: p.state.activeTool, tc: window.__tc } })
check('active tool left out -> Select becomes active (tool-change fires)', s.active === 'select' && s.tc.join() === 'select/api', s)

// Code-only tool listed -> gets a button and works
await run((p) => p.setTools(['select', 'underline', 'highlight']))
await wait()
check('code-only tools get a button when listed', (await buttons()) === 'Select,Underline text,Highlight text', await buttons())
await page.click('.pdfpv-tool[aria-label="Underline text"]'); await wait()
s = await run((p) => p.state.activeTool)
check('clicking that button activates it', s === 'underline', s)
check('style bar shows "New underline"', (await page.$eval('[data-style-title]', (e) => e.textContent.trim()).catch(() => null)) === 'New underline')

// Unknown ids, bad input
warnings.length = 0
s = await run((p) => p.setTools(['select', 'circle', 'arrow', 'arrow']).join(','))
check('unknown ids dropped (warned), duplicates removed', s === 'select,arrow' && warnings.some((w) => w.includes('circle')), { s, warnings })
warnings.length = 0
s = await run((p) => p.setTools('arrow').length)
check('not an array -> all tools, warned', s === 8 && warnings.length === 1, { s, warnings })
s = await run((p) => p.setTools(null).join(','))
check('setTools(null) -> all again', s === 'select,rectangle,ellipse,arrow,freehand,text-select,text,comment', s)

// Existing annotations stay usable even if their tool is left out
s = await run(async (p) => {
  await p.clearAnnotations()
  const c = await p.addAnnotation({ type: 'comment', pageNumber: 1, geometry: { x: 0.3, y: 0.3 }, content: { text: 'hi' } })
  p.setTools(['select', 'rectangle'])
  return { id: c.id, sel: p.selectAnnotation(c.id) }
})
await wait(300)
check('a comment still shows, selects and keeps Edit with the Comment tool left out', !!(await page.$('.pdfpv-pin')) && !!(await page.$('[data-menu-action="edit"]')))
await run(async (p) => { p.selectAnnotation(null); await p.clearAnnotations(); p.setTools(null) })

// getState
s = await run((p) => { p.setTools(['select', 'text']); const st = p.getState(); return Array.isArray(st.tools) && st.tools.join(',') })
check('getState().tools is a plain copy', s === 'select,text', s)
await run((p) => p.setTools(null))

// ----- Viewer prop (and option), reactive -----
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h, ref } = await import(vueUrl)
  const lib = await import(`${window.__SRC}index.js`)
  window.__lib = lib; window.__vue = { createApp, h }
  const host = document.createElement('div'); host.id = 'host1'; host.style.height = '700px'; document.body.append(host)
  const viewer = ref(null)
  const tick = ref(0)
  window.__viewer = viewer; window.__tick = tick
  window.__toolList = ref(['select', 'rectangle', 'text-select', 'comment'])
  window.__changes = 0
  createApp({
    // tick re-renders with a NEW but equal inline array: must not count as a change
    render: () => h(lib.PdfAnnotatorViewer, { ref: viewer, src: '/sample.pdf', tools: [...window.__toolList.value], 'data-tick': tick.value }),
  }).mount(host)
})
P = 'window.__viewer.value.instance'
await page.waitForFunction(() => window.__viewer.value?.instance?.state.isReady, { timeout: 8000 }); await wait(300)
check('viewer :tools prop -> toolbar', (await buttons('#host1')) === 'Select,Rectangle,Select text,Comment', await buttons('#host1'))
s = await run((p) => { window.__tc = 0; p.on('tool-change', () => window.__tc++); p.setTool('rectangle'); return p.state.activeTool })
await page.evaluate(() => { window.__tick.value++ }); await wait()
s = await run((p) => ({ active: p.state.activeTool }))
check('re-render with an equal inline array: nothing reset', s.active === 'rectangle', s)
await page.evaluate(() => { window.__toolList.value = ['select', 'arrow'] }); await wait()
s = await run((p) => ({ tools: p.state.tools.join(','), active: p.state.activeTool }))
check('changing :tools updates the toolbar; left-out active tool -> select', s.tools === 'select,arrow' && s.active === 'select' && (await buttons('#host1')) === 'Select,Arrow', s)

// ----- Building blocks: option + PdfToolbar -----
await page.evaluate(() => {
  const { createApp, h } = window.__vue
  const lib = window.__lib
  const annotator = lib.createPdfAnnotator({ src: '/sample.pdf', tools: ['freehand', 'comment'] })
  window.__blocks = annotator
  const host = document.createElement('div'); host.id = 'host2'; document.body.append(host)
  createApp({ setup() { lib.provideAnnotator(annotator) }, render: () => h('div', [h(lib.PdfToolbar), h('div', { style: 'height:300px;display:flex' }, [h(lib.PdfPages)])]) }).mount(host)
})
await page.waitForFunction(() => window.__blocks.state.isReady, { timeout: 8000 }); await wait(200)
check('createPdfAnnotator({ tools }) + <PdfToolbar>', (await buttons('#host2')) === 'Select,Freehand,Comment', await buttons('#host2'))

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
