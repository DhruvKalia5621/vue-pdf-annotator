// The floating menu next to the selected annotation, its panel and its slots.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1100 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 900))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
let P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${P})`)
const menuInfo = () => page.evaluate(() => {
  const anchor = document.querySelector('.pdfpv-selmenu-anchor')
  const shape = document.querySelector('.pdfpv-annot-layer [data-annotation-id]')
  const vis = anchor && getComputedStyle(anchor).opacity !== '0'
  const r = anchor?.getBoundingClientRect()
  const s = shape?.getBoundingClientRect()
  return {
    shown: !!anchor && vis, placement: anchor?.getAttribute('data-placement'),
    menu: r && { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
    shape: s && { top: s.top, bottom: s.bottom, left: s.left, right: s.right },
    text: anchor?.textContent.replace(/\s+/g, ' ').trim(),
    hasDelete: !!anchor?.querySelector('[data-menu-action="delete"]'),
  }
})

await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select'); p.setZoom?.(1)
  window.__ev = []; p.on('*', (n, payload, m) => window.__ev.push({ n, payload, source: m.source }))
})
await wait()
let s = await menuInfo()
check('no menu without a selection', !s.shown, s)

await run(async (p) => {
  await p.addAnnotation({ id: 'r1', type: 'rectangle', pageNumber: 1, geometry: { x: 0.3, y: 0.15, width: 0.2, height: 0.1 }, appearance: { strokeColor: '#e11d48', fillColor: '#e11d48' } })
  p.selectAnnotation('r1')
})
await wait(300)
s = await menuInfo()
check('menu shown below the selected rectangle', s.shown && s.placement === 'below' && s.menu.top > s.shape.bottom && s.menu.top - s.shape.bottom < 40, s)
check('menu shows Color and Delete', /Color/.test(s.text) && /Delete/.test(s.text) && s.hasDelete, s)

// ----- getAnnotationRect / trackAnnotationRect -----
s = await run((p) => {
  const r = p.getAnnotationRect('r1')
  const e = document.querySelector('[data-annotation-id="r1"]').getBoundingClientRect()
  return { r, e: { left: e.left, top: e.top, width: e.width, height: e.height }, missing: p.getAnnotationRect('nope') }
})
const close = (a, b) => Math.abs(a - b) < 3
check('getAnnotationRect matches the drawn shape', s.r && s.r.pageNumber === 1 && s.r.visible && close(s.r.left, s.e.left) && close(s.r.top, s.e.top) && close(s.r.width, s.e.width) && close(s.r.height, s.e.height), s)
check('getAnnotationRect(unknown) -> null', s.missing === null, s)
await run((p) => { window.__rects = []; window.__stop = p.trackAnnotationRect('r1', (r) => window.__rects.push(r && Math.round(r.top))) })
await wait(150)
await run((p) => { p.getAnnotationRect('r1'); document.querySelector('.pdfpv-annot-layer').closest('[class*="scroll"]') })
await page.evaluate(() => { const el = document.querySelector('[data-annotation-id="r1"]'); let n = el; while (n && !(n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement; window.__scroller = n; n.scrollTop += 40 })
await wait(250)
s = await run(() => window.__rects)
check('trackAnnotationRect: called now and again after scrolling', s.length >= 2 && s.at(-1) === s[0] - 40, s)
await run(() => { window.__stop(); window.__rects.length = 0 })
await page.evaluate(() => { window.__scroller.scrollTop -= 40 })
await wait(250)
s = await run(() => window.__rects.length)
check('stop() ends tracking', s === 0, s)

// ===================== The style panel =====================
const undoCount = () => run(() => window.__ev.filter((e) => e.n === 'history-change').at(-1)?.payload.undoCount ?? 0)
const updates = () => run(() => window.__ev.filter((e) => e.n === 'annotation-updated').length)
const shapeAttr = (id, name) => page.evaluate((id, name) => { const el = document.querySelector(`[data-annotation-id="${id}"]`); const t = el?.hasAttribute(name) ? el : el?.querySelector(`[${name}]`); return t?.getAttribute(name) ?? null }, id, name)
const panelControls = () => page.evaluate(() => [...document.querySelectorAll('.pdfpv-selpanel :is([data-style-control], [data-strength], [data-font-step], [data-font], [data-align], [data-border-width])')]
  .map((e) => e.dataset.styleControl ?? (e.dataset.strength ? 'strength' : e.dataset.fontStep ? 'size' : e.dataset.font ? 'font' : e.dataset.align ? 'align' : 'border-width'))
  .filter((v, i, a) => a.indexOf(v) === i))
const ctrlZ = async () => { await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await wait() }

let undo0 = await undoCount()
await page.click('.pdfpv-selmenu [data-style-control="color"]')
await wait()
s = await page.evaluate(() => ({ panel: !!document.querySelector('.pdfpv-selpanel'), del: !!document.querySelector('[data-menu-action="delete"]'), focus: document.activeElement?.dataset.menuAction, title: document.querySelector('.pdfpv-selpanel__title')?.textContent }))
check('Color opens the panel (Delete row replaced, focus on Back)', s.panel && !s.del && s.focus === 'back' && s.title === 'Color and style', s)
s = await panelControls()
check('rectangle panel: stroke, fill strength, opacity', JSON.stringify(s) === '["stroke","fill-opacity","opacity"]', s)

await page.click('.pdfpv-selpanel [data-color="#2563eb"]')
await wait()
s = await run((p) => ({ a: p.getSelectedAnnotation()?.appearance, src: window.__ev.filter((e) => e.n === 'annotation-updated').at(-1)?.source, panel: !!document.querySelector('.pdfpv-selpanel'), cur: document.querySelector('.pdfpv-selpanel .is-current')?.dataset.color }))
check('swatch: stroke + fill blue, source user, panel stays open, swatch marked', s.a?.strokeColor === '#2563eb' && s.a?.fillColor === '#2563eb' && s.src === 'user' && s.panel && s.cur === '#2563eb', s)
check('one undo step', (await undoCount()) === undo0 + 1)

// Stroke slider drag: live preview, nothing saved until release, then ONE step
undo0 = await undoCount()
let upd0 = await updates()
const range = await page.$eval('.pdfpv-selpanel [data-style-control="stroke"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width } })
await page.mouse.move(range.x + 4, range.y)
await page.mouse.down()
await page.mouse.move(range.x + range.w * 0.45, range.y, { steps: 6 })
await page.mouse.move(range.x + range.w * 0.65, range.y, { steps: 6 })
await wait(80)
const mid = { dom: await shapeAttr('r1', 'stroke-width'), data: await run((p) => p.getSelectedAnnotation().appearance.strokeWidth), label: await page.$eval('[data-value="strokeWidth"]', (e) => e.textContent), upd: await updates() }
await page.mouse.up()
await wait()
const after = { dom: await shapeAttr('r1', 'stroke-width'), data: await run((p) => p.getSelectedAnnotation().appearance.strokeWidth), undo: await undoCount(), upd: await updates() }
check('while dragging: shape shows the new width, data unchanged, no events', Number(mid.dom) > 2 && mid.data === 2 && mid.upd === upd0 && mid.label === `${mid.dom}px`, mid)
check('on release: saved once (one update, one undo step)', after.data === Number(after.dom) && after.data > 2 && after.upd === upd0 + 1 && after.undo === undo0 + 1, after)
s = await page.evaluate(() => document.querySelector('.pdfpv-stylebar [aria-pressed="true"][data-width]')?.dataset.width ?? 'none')
check('no comment yet, so the style bar shows it too: the same width (or none pressed if not one of its presets)', s === String(after.data) || (![1, 2, 4, 6].includes(after.data) && s === 'none'), { bar: s, data: after.data })

// Opacity with the keyboard: each arrow = one step
undo0 = await undoCount()
await page.focus('.pdfpv-selpanel [data-style-control="opacity"]')
await page.keyboard.press('ArrowLeft')
await page.keyboard.press('ArrowLeft')
await wait()
s = await run((p) => ({ o: p.getSelectedAnnotation().appearance.opacity, sel: p.state.selectedId, exists: !!p.getAnnotation('r1') }))
check('keyboard: two ArrowLeft = 0.9, two undo steps, annotation kept', Math.abs(s.o - 0.9) < 1e-9 && (await undoCount()) === undo0 + 2 && s.exists, s)
await page.keyboard.press('Backspace'); await page.keyboard.press('Delete'); await wait()
check('Delete/Backspace on a slider does not delete the annotation', await run((p) => !!p.getAnnotation('r1')))

// Fill: None, then a colour again (the Fill tab)
await page.click('.pdfpv-selpanel [data-color-part="fillColor"]'); await wait()
await page.click('.pdfpv-selpanel [data-color="none"]'); await wait()
s = await run((p) => ({ fill: p.getSelectedAnnotation().appearance.fillColor, cur: document.querySelector('.pdfpv-selpanel .is-current')?.dataset.color }))
check('Fill "None" -> fillColor null, None marked', s.fill === null && s.cur === 'none', s)
await page.click('.pdfpv-selpanel [data-color="#2563eb"]'); await wait()
s = await run((p) => p.getSelectedAnnotation().appearance.fillColor)
check('a fill colour again -> that colour', s === '#2563eb', s)

// Ctrl+Z from inside the panel (focus on a button) undoes the last change
await page.focus('.pdfpv-selpanel [data-menu-action="back"]')
await ctrlZ()
s = await run((p) => p.getSelectedAnnotation().appearance.fillColor)
check('Ctrl+Z in the panel undoes (no fill again)', s === null, s)
await ctrlZ()
await page.click('.pdfpv-selpanel [data-color-part="strokeColor"]'); await wait()

// Custom color: input = preview, change = save
upd0 = await updates()
await page.$eval('.pdfpv-selpanel [data-color="custom"]', (e) => { e.value = '#123456'; e.dispatchEvent(new Event('input', { bubbles: true })) })
await wait(80)
const cmid = { dom: await shapeAttr('r1', 'stroke'), data: await run((p) => p.getSelectedAnnotation().appearance.strokeColor), upd: await updates() }
await page.$eval('.pdfpv-selpanel [data-color="custom"]', (e) => e.dispatchEvent(new Event('change', { bubbles: true })))
await wait()
const cafter = { data: await run((p) => p.getSelectedAnnotation().appearance.strokeColor), upd: await updates() }
check('custom color: previewed while choosing, saved once on change', cmid.dom === '#123456' && cmid.data === '#2563eb' && cmid.upd === upd0 && cafter.data === '#123456' && cafter.upd === upd0 + 1, { cmid, cafter })

// Escape: panel -> main (selection kept, focus on Color); Escape again deselects
await page.focus('.pdfpv-selpanel [data-style-control="opacity"]')
await page.keyboard.press('Escape')
await wait()
s = await page.evaluate(() => ({ panel: !!document.querySelector('.pdfpv-selpanel'), del: !!document.querySelector('[data-menu-action="delete"]'), focus: document.activeElement?.dataset.styleControl }))
const sel1 = await run((p) => p.state.selectedId)
check('Escape in the panel -> back to Color/Delete, selection kept, focus on Color', !s.panel && s.del && s.focus === 'color' && sel1 === 'r1', { ...s, sel1 })

// Back button and click outside
await page.click('.pdfpv-selmenu [data-style-control="color"]'); await wait()
await page.click('.pdfpv-selpanel [data-menu-action="back"]'); await wait()
check('Back button -> main view', await page.evaluate(() => !document.querySelector('.pdfpv-selpanel') && !!document.querySelector('[data-menu-action="delete"]')))
await page.click('.pdfpv-selmenu [data-style-control="color"]'); await wait()
await page.click('.pdfpv-tool[aria-label="Select"]'); await wait()
s = await run((p) => ({ panel: !!document.querySelector('.pdfpv-selpanel'), sel: p.state.selectedId }))
check('click outside (toolbar) -> main view, still selected', !s.panel && s.sel === 'r1', s)

// Panel left open with an unsaved drag, then another selection: preview gone
await page.click('.pdfpv-selmenu [data-style-control="color"]'); await wait()
await page.$eval('.pdfpv-selpanel [data-style-control="opacity"]', (e) => { e.value = '0.3'; e.dispatchEvent(new Event('input', { bubbles: true })) })
await wait(80)
const pv = await shapeAttr('r1', 'opacity')
await run((p) => p.selectAnnotation(null)); await wait(150)
s = { dom: await shapeAttr('r1', 'opacity'), data: await run((p) => p.getAnnotation('r1').appearance.opacity) }
check('unsaved preview disappears when the selection changes', pv === '0.3' && s.dom === String(s.data) && s.data !== 0.3, { pv, ...s })

// Other types
for (const [input, expected, key, color] of [
  [{ id: 'a1', type: 'arrow', pageNumber: 1, geometry: { points: [{ x: 0.6, y: 0.4 }, { x: 0.8, y: 0.45 }] } }, '["stroke","start","end","opacity"]', 'strokeColor', '#f97316'],
  [{ id: 'h1', type: 'highlight', pageNumber: 1, geometry: { rects: [{ x: 0.1, y: 0.4, width: 0.3, height: 0.03 }] } }, '["strength"]', 'fillColor', '#16a34a'],
  [{ id: 't1', type: 'text', pageNumber: 1, geometry: { x: 0.1, y: 0.5, width: 0.2, height: 0.04 }, content: { text: 'Hello' } }, '["font","size","bold","italic","align","opacity"]', 'textColor', '#9333ea'],
]) {
  await run(`async (p) => { await p.addAnnotation(${JSON.stringify(input)}); p.selectAnnotation('${input.id}') }`)
  await wait(300)
  await page.click('.pdfpv-selmenu [data-style-control="color"]'); await wait()
  s = await panelControls()
  check(`${input.type} panel: ${expected}`, JSON.stringify(s) === expected, s)
  await page.click(`.pdfpv-selpanel [data-color="${color}"]`); await wait()
  s = await run(`(p) => ({ sel: p.state.selectedId, v: p.getSelectedAnnotation()?.appearance.${key}, r1: p.getAnnotation('r1').appearance.strokeColor })`)
  check(`${input.type} colour = ${key} (rectangle untouched)`, s.sel === input.id && s.v === color && s.r1 === '#123456', s)
  if (input.type === 'highlight') {
    s = await page.$eval('.pdfpv-selpanel [aria-pressed="true"][data-strength]', (e) => e.dataset.strength).catch(() => null)
    await page.click('.pdfpv-selpanel [data-strength="strong"]'); await wait()
    const v = await run((p) => p.getSelectedAnnotation().appearance.fillOpacity)
    check('highlight: Medium pressed by default, Strong -> 0.75', s === 'medium' && v === 0.75, { s, v })
  }
  if (input.type === 'text') {
    undo0 = await undoCount()
    await page.click('.pdfpv-selpanel [data-font-step="1"]'); await wait(300)
    s = await run((p) => ({ size: p.getSelectedAnnotation().appearance.fontSize, h: p.getSelectedAnnotation().geometry.height, label: document.querySelector('[data-value="fontSize"]').textContent }))
    const steps = (await undoCount()) - undo0
    await page.click('.pdfpv-selpanel [data-font-step="-1"]'); await wait(300)
    const h14 = await run((p) => p.getSelectedAnnotation().geometry.height)
    check('text: + makes 14 -> 18 (one undo step), box taller than at 14', s.size === 18 && s.label === '18' && steps === 1 && s.h > h14, { ...s, steps, h14 })
    await page.click('.pdfpv-selpanel [data-font-step="1"]'); await wait(300)
  }
}
await run((p) => { p.deleteAnnotation('a1'); p.deleteAnnotation('h1'); p.deleteAnnotation('t1'); p.updateAnnotation('r1', { appearance: { strokeColor: '#e11d48', fillColor: '#e11d48' } }) })
await run((p) => p.selectAnnotation('r1'))
await wait(300)

// ----- Hidden while dragging -----
s = await menuInfo()
const cx = (s.shape.left + s.shape.right) / 2, cy = (s.shape.top + s.shape.bottom) / 2
await page.mouse.move(cx, cy)
await page.mouse.down()
await page.mouse.move(cx + 20, cy + 20, { steps: 4 })
await wait(100)
const during = await menuInfo()
await page.mouse.move(cx + 40, cy + 30, { steps: 4 })
await page.mouse.up()
await wait(300)
s = await menuInfo()
check('menu hidden while dragging, back below the moved shape after', !during.shown && s.shown && s.menu.top > s.shape.bottom, { during, after: s })

// ----- Flip above near the bottom of the view -----
// A shorter window for this part: the playground's viewer fills the window, and in
// a tall one all of page 1 fits, so the shape could not be scrolled to the bottom.
await page.setViewport({ width: 1500, height: 800 }); await wait(400)
await run((p) => p.updateAnnotation('r1', { geometry: { x: 0.3, y: 0.8, width: 0.2, height: 0.1 } }))
await wait(250)
await page.evaluate(() => {
  const sc = window.__scroller.getBoundingClientRect()
  const r = document.querySelector('[data-annotation-id="r1"]').getBoundingClientRect()
  window.__scroller.scrollTop += r.bottom - (sc.bottom - 25)
})
await wait(350)
s = await menuInfo()
check('near the bottom: menu flips above', s.shown && s.placement === 'above' && s.menu.bottom < s.shape.top, s)

// ----- Out of view: hidden -----
await page.evaluate(() => { window.__scroller.scrollTop += 2000 })
await wait(350)
s = await menuInfo()
const rect = await run((p) => p.getAnnotationRect('r1'))
check('scrolled away: menu hidden, rect.visible false', !s.shown && (rect === null || rect.visible === false), { s, rect })
await page.evaluate(() => { window.__scroller.scrollTop = 0 })
await page.setViewport({ width: 1500, height: 1100 })
await wait(400)

// ----- Locked -----
await run((p) => p.updateAnnotation('r1', { readOnly: true }))
await wait(250)
s = await menuInfo()
check('locked: shows "Locked", no Delete', s.shown && /Locked/.test(s.text) && !s.hasDelete, s)
await run((p) => p.updateAnnotation('r1', { readOnly: false }))
await wait(250)

// ----- Read-only -----
await run((p) => p.setReadOnly(true))
await wait(250)
s = await menuInfo()
check('read-only: built-in menu hidden', !s.shown, s)
await run((p) => p.setReadOnly(false))
await wait(250)

// ----- Delete -----
await page.click('.pdfpv-selmenu [data-menu-action="delete"]')
await wait(250)
s = await run((p) => ({ gone: !p.state.annotations.some((a) => a.id === 'r1'), src: window.__ev.filter((e) => e.n === 'annotation-deleted').at(-1)?.source, menu: !!document.querySelector('.pdfpv-selmenu-anchor') }))
check('Delete removes it (source user) and the menu goes', s.gone && s.src === 'user' && !s.menu, s)

// ===================== Slots / prop (a fresh viewer) =====================
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h, ref } = await import(vueUrl)
  const { PdfAnnotatorViewer } = await import(`${window.__SRC}index.js`)
  window.__mount = (slots, props = {}) => {
    if (window.__app) { window.__app.unmount(); window.__host.remove() }
    const host = document.createElement('div')
    host.style.height = '1000px'
    document.body.append(host)
    window.__host = host
    const viewer = ref(null)
    window.__app = createApp({ render: () => h(PdfAnnotatorViewer, { ref: viewer, src: '/sample.pdf', ...props }, slots) })
    window.__app.mount(host)
    window.__viewer = viewer
  }
  window.__slotSets = {
    menu: () => ({
      'selection-menu': (m) => [
        h('button', { class: 'my-fade', onClick: () => m.update({ appearance: { opacity: 0.5 } }) }, `Fade ${m.annotation.type}`),
        h('input', { class: 'my-input' }),
        h('button', { class: 'my-preview', onClick: () => m.preview({ opacity: 0.2 }) }, 'Preview'),
        h('span', { class: 'my-state' }, `${m.placement}|${m.locked}|${m.readOnly}`),
      ],
    }),
    popover: () => ({
      'selection-popover': (m) => h('div', { class: 'my-pop' }, [h('button', { class: 'my-close', onClick: m.close }, 'x'), h('button', { class: 'my-del', onClick: m.remove }, 'del')]),
    }),
  }
})
P = 'window.__viewer.value.instance'
const mount = async (slotsKey, props = {}) => {
  await page.evaluate((k, pr) => window.__mount(k ? window.__slotSets[k]() : undefined, pr), slotsKey, props)
  await page.waitForFunction(() => window.__viewer.value?.instance?.state.status === 'ready' || window.__viewer.value?.instance?.state.pageCount > 0, { timeout: 8000 }).catch(() => {})
  await wait(600)
  await run(async (p) => { await p.addAnnotation({ id: 's1', type: 'ellipse', pageNumber: 1, geometry: { x: 0.3, y: 0.15, width: 0.2, height: 0.1 } }); p.selectAnnotation('s1') })
  await wait(350)
}

await mount(null, { showSelectionMenu: false })
s = await menuInfo()
check(':show-selection-menu="false" -> no menu', !s.shown && !(await page.evaluate(() => !!document.querySelector('.pdfpv-selmenu-anchor'))), s)

await mount('menu')
s = await page.evaluate(() => ({ inBox: !!document.querySelector('.pdfpv-selmenu .my-fade'), builtIn: !!document.querySelector('.pdfpv-selmenu [data-menu-action="delete"]'), text: document.querySelector('.my-fade')?.textContent, state: document.querySelector('.my-state')?.textContent }))
check('#selection-menu: our box, your buttons, built-in replaced, props right', s.inBox && !s.builtIn && s.text === 'Fade ellipse' && s.state === 'below|false|false', s)
await page.click('.my-fade')
await wait()
s = await run((p) => ({ o: p.getSelectedAnnotation()?.appearance.opacity, canUndo: p.state.canUndo }))
check('slot update() changes it as the user (undoable)', s.o === 0.5 && s.canUndo, s)
await page.click('.my-preview')
await wait()
s = { dom: await shapeAttr('s1', 'opacity'), data: await run((p) => p.getAnnotation('s1').appearance.opacity) }
await run((p) => { p.selectAnnotation(null); p.selectAnnotation('s1') })
await wait(300)
const cleared = await shapeAttr('s1', 'opacity')
check('slot preview(): shown on the page, not saved, cleared when reselected', s.dom === '0.2' && s.data === 0.5 && cleared === '0.5', { ...s, cleared })
await page.click('.my-preview'); await wait()
await page.click('.my-fade'); await wait()
s = await shapeAttr('s1', 'opacity')
check('slot update() ends the preview', s === '0.5', s)
await page.click('.my-input')
await page.keyboard.type('hi')
await page.keyboard.press('Backspace')
await page.keyboard.press('Delete')
await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control')
await wait()
s = await run((p) => ({ still: p.state.annotations.some((a) => a.id === 's1'), o: p.getAnnotation?.('s1')?.appearance.opacity ?? p.state.annotations.find((a) => a.id === 's1')?.appearance.opacity, sel: p.state.selectedId, val: document.querySelector('.my-input')?.value }))
check('typing in a slot input: no delete, no undo, selection kept', s.still && s.o === 0.5 && s.sel === 's1', s)
await run((p) => p.setReadOnly(true))
await wait(250)
s = await page.evaluate(() => ({ shown: !!document.querySelector('.my-fade'), state: document.querySelector('.my-state')?.textContent }))
check('read-only: custom slot still shown, with locked/readOnly true', s.shown && s.state === 'below|true|true', s)
await run((p) => p.setReadOnly(false))

await mount('popover')
s = await page.evaluate(() => ({ pop: !!document.querySelector('.pdfpv-selmenu-anchor .my-pop'), box: !!document.querySelector('.pdfpv-selmenu') }))
const mi = await menuInfo()
check('#selection-popover: your component, no dark box, placed below', s.pop && !s.box && mi.shown && mi.menu.top > mi.shape.bottom, { s, mi })
await page.click('.my-close')
await wait()
s = await run((p) => ({ sel: p.state.selectedId, pop: !!document.querySelector('.my-pop') }))
check('close() deselects and hides it', s.sel === null && !s.pop, s)
await run((p) => p.selectAnnotation('s1'))
await wait(300)
await page.click('.my-del')
await wait()
s = await run((p) => p.state.annotations.length)
check('remove() deletes it', s === 0, s)

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
