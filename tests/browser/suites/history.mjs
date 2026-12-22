// Undo and redo.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const consoleLines = []
page.on('console', (m) => consoleLines.push(`[${m.type()}] ${m.text()}`))
page.on('pageerror', (e) => consoleLines.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 900))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

// ================= HEADLESS =================
const r = await page.evaluate(async () => {
  const base = window.__SRC
  const { createPdfAnnotator, EVENTS } = await import(base + 'index.js')
  const out = { EVENTS }
  const rect = (x = 0.1, extra = {}) => ({ type: 'rectangle', pageNumber: 1, geometry: { x, y: 0.1, width: 0.1, height: 0.1 }, ...extra })
  const tick = (ms = 0) => new Promise((res) => setTimeout(res, ms))
  const snap = (p) => JSON.stringify(p.exportAnnotations())
  const make = (opts) => {
    const p = createPdfAnnotator(opts)
    const events = []
    p.on('*', (name, payload, meta) => events.push({ name, payload, meta }))
    return { p, events }
  }

  // 1. add / update / delete, then undo x3 and redo x3 restore exact states
  { const { p, events } = make()
    const s0 = snap(p)
    const a = await p.addAnnotation(rect(0.1, { id: 'A' }))
    const s1 = snap(p)
    await tick(5)
    await p.updateAnnotation('A', { geometry: { x: 0.5 } })
    const s2 = snap(p)
    await p.deleteAnnotation('A')
    const s3 = snap(p)
    out.t1counts = p.state.canUndo && !p.state.canRedo
    const lastHistory = events.filter((e) => e.name === 'history-change').at(-1)
    out.t1history = lastHistory.payload
    events.length = 0
    out.t1undo1 = p.undo() && snap(p) === s2
    out.t1undoEvents = events.map((e) => `${e.name}:${e.meta.source}:${e.meta.cause}`)
    out.t1undo2 = p.undo() && snap(p) === s1
    out.t1undo3 = p.undo() && snap(p) === s0
    out.t1undoEmpty = p.undo() === false && !p.state.canUndo && p.state.canRedo
    out.t1redo1 = p.redo() && snap(p) === s1
    out.t1redo2 = p.redo() && snap(p) === s2
    out.t1redo3 = p.redo() && snap(p) === s3
    out.t1redoEmpty = p.redo() === false && p.state.canUndo && !p.state.canRedo
    out.t1state = { canUndo: p.getState().canUndo, canRedo: p.getState().canRedo }
    p.destroy() }

  // 2. undo of a delete restores same place, same dates; drawing order kept
  { const { p } = make()
    await p.addAnnotation(rect(0.1, { id: 'A' }))
    await p.addAnnotation(rect(0.3, { id: 'B' }))
    await p.addAnnotation(rect(0.5, { id: 'C' }))
    const before = snap(p)
    await p.deleteAnnotation('B')
    p.undo()
    out.t2same = snap(p) === before
    p.destroy() }

  // 3. clearAnnotations = ONE step; undo restores all in order
  { const { p, events } = make()
    for (const id of ['A', 'B', 'C', 'D']) await p.addAnnotation(rect(0.1, { id }))
    const before = snap(p)
    const removed = await p.clearAnnotations()
    events.length = 0
    p.undo()
    out.t3 = { removed, same: snap(p) === before, created: events.filter((e) => e.name === 'annotation-created').length, lists: events.filter((e) => e.name === 'annotations-change').length }
    p.redo()
    out.t3redoEmpty = p.state.annotations.length === 0
    p.undo()
    // a clear where a hook keeps some: only the removed ones come back
    p.addHook('before-delete', (a) => a.id !== 'B')
    const beforeClear2 = snap(p)
    await p.clearAnnotations()
    out.t3keptB = p.state.annotations.map((a) => a.id).join(',')
    p.undo()
    out.t3partial = snap(p) === beforeClear2
    p.destroy() }

  // 4. a new action after undo drops the redo branch
  { const { p } = make()
    await p.addAnnotation(rect(0.1, { id: 'A' }))
    await p.addAnnotation(rect(0.2, { id: 'B' }))
    p.undo()
    await p.addAnnotation(rect(0.3, { id: 'C' }))
    out.t4 = { canRedo: p.state.canRedo, redo: p.redo() }
    p.destroy() }

  // 5. limit, and history: false
  { const { p, events } = make({ history: { limit: 2 } })
    for (const id of ['A', 'B', 'C']) await p.addAnnotation(rect(0.1, { id }))
    out.t5limit = events.filter((e) => e.name === 'history-change').at(-1).payload.undoCount
    p.undo(); p.undo()
    out.t5limitAfter = { undoMore: p.undo(), ids: p.state.annotations.map((a) => a.id).join(',') }
    p.destroy() }
  { const { p, events } = make({ history: false })
    await p.addAnnotation(rect())
    out.t5off = { canUndo: p.state.canUndo, undo: p.undo(), historyEvents: events.filter((e) => e.name === 'history-change').length }
    p.destroy() }

  // 6. setAnnotations and load() clear the history; clearHistory()
  { const { p, events } = make()
    await p.addAnnotation(rect(0.1, { id: 'A' }))
    p.setAnnotations([rect(0.4, { id: 'Z' })])
    out.t6set = { canUndo: p.state.canUndo, undo: p.undo(), ids: p.state.annotations.map((a) => a.id).join(','), lastHistory: events.filter((e) => e.name === 'history-change').at(-1).payload }
    await p.addAnnotation(rect(0.1, { id: 'B' }))
    p.load('')
    out.t6load = p.state.canUndo
    await p.addAnnotation(rect(0.1, { id: 'C' }))
    p.clearHistory()
    out.t6clear = p.state.canUndo
    events.length = 0
    p.clearHistory() // nothing to clear: no event
    out.t6clearTwiceEvents = events.length
    p.destroy() }

  // 7. a no-op update is not a step
  { const { p } = make()
    await p.addAnnotation(rect(0.1, { id: 'A' }))
    p.clearHistory()
    await p.updateAnnotation('A', {})
    await p.updateAnnotation('A', { geometry: { x: 0.1 } })
    out.t7 = p.state.canUndo
    p.destroy() }

  // 8. stale steps are skipped (annotation removed by a non-recorded change)
  { const { p } = make()
    const internal = p[Object.getOwnPropertySymbols(p)[0]]
    await p.addAnnotation(rect(0.1, { id: 'A' }))
    await p.addAnnotation(rect(0.2, { id: 'B' }))
    await internal.act('sync', () => p.deleteAnnotation('B')) // not recorded
    out.t8 = { undo: p.undo(), ids: p.state.annotations.map((a) => a.id).join(','), canUndo: p.state.canUndo }
    p.destroy() }

  // 9. hooks do not run on undo / redo
  { const { p } = make()
    await p.addAnnotation(rect(0.1, { id: 'A' }))
    let calls = 0
    p.addHook('before-delete', () => { calls++; return false })
    p.addHook('before-create', () => { calls++; return false })
    p.undo(); p.redo()
    out.t9 = { calls, ids: p.state.annotations.map((a) => a.id).join(',') }
    p.destroy() }

  // 10. locks: user undo refused on a locked annotation, api undo allowed
  { const { p } = make()
    const internal = p[Object.getOwnPropertySymbols(p)[0]]
    await p.addAnnotation(rect(0.1, { id: 'A' }))
    await internal.act('user', () => p.updateAnnotation('A', { geometry: { x: 0.4 } }))
    await internal.act('sync', () => p.updateAnnotation('A', { readOnly: true })) // locked elsewhere, not recorded
    out.t10user = internal.userUndo()
    out.t10x = p.getAnnotation('A').geometry.x
    out.t10api = p.undo()
    out.t10xApi = p.getAnnotation('A').geometry.x
    p.setReadOnly(true)
    out.t10readOnlyUser = internal.userUndo()
    p.destroy() }

  // 11. async hook: recorded when applied, with the final version
  { const { p } = make()
    p.addHook('before-create', async (a) => { await tick(30); a.custom.serverId = 's1' })
    const promise = p.addAnnotation(rect(0.1, { id: 'A' }))
    out.t11before = p.state.canUndo
    await promise
    out.t11after = p.state.canUndo
    p.undo(); p.redo()
    out.t11redoKeepsServerId = p.getAnnotation('A')?.custom.serverId
    p.destroy() }

  // 12. selection: undoing a delete of the selected one; deleting the selected by undo clears selection
  { const { p } = make()
    await p.addAnnotation(rect(0.1, { id: 'A' }))
    p.selectAnnotation('A')
    p.undo()
    out.t12 = p.state.selectedId
    p.destroy() }

  // 13. destroyed
  { const { p } = make()
    p.destroy()
    const w = console.warn; console.warn = () => {}
    out.t13 = p.undo()
    console.warn = w }
  return out
})

check('history-change is an event', r.EVENTS.includes('history-change'))
check('after 3 changes: canUndo, not canRedo', r.t1counts)
check('history-change payload', JSON.stringify(r.t1history) === JSON.stringify({ canUndo: true, canRedo: false, undoCount: 3, redoCount: 0 }), r.t1history)
check('undo 1 restores exact state', r.t1undo1)
check('undo events: created + list + history, source api, cause undo', JSON.stringify(r.t1undoEvents) === JSON.stringify(['annotation-created:api:undo', 'annotations-change:api:undo', 'history-change:api:undo']), r.t1undoEvents)
check('undo 2 restores exact state', r.t1undo2)
check('undo 3 restores exact state (empty)', r.t1undo3)
check('nothing more to undo', r.t1undoEmpty)
check('redo 1/2/3 restore exact states', r.t1redo1 && r.t1redo2 && r.t1redo3)
check('nothing more to redo', r.t1redoEmpty)
check('getState has canUndo/canRedo', r.t1state.canUndo === true && r.t1state.canRedo === false, r.t1state)
check('undone delete comes back in the same place with the same dates', r.t2same)
check('clear is one step, undo restores all in order', r.t3.removed === 4 && r.t3.same && r.t3.created === 4 && r.t3.lists === 1, r.t3)
check('redo of clear empties again', r.t3redoEmpty)
check('clear with a hook keeping B', r.t3keptB === 'B', r.t3keptB)
check('undo of partial clear restores exactly', r.t3partial)
check('new action drops redo', r.t4.canRedo === false && r.t4.redo === false, r.t4)
check('limit 2 keeps 2 steps', r.t5limit === 2 && r.t5limitAfter.undoMore === false && r.t5limitAfter.ids === 'A', [r.t5limit, r.t5limitAfter])
check('history: false records nothing', r.t5off.canUndo === false && r.t5off.undo === false && r.t5off.historyEvents === 0, r.t5off)
check('setAnnotations clears history', r.t6set.canUndo === false && r.t6set.undo === false && r.t6set.ids === 'Z' && r.t6set.lastHistory.undoCount === 0, r.t6set)
check('load() clears history', r.t6load === false)
check('clearHistory()', r.t6clear === false && r.t6clearTwiceEvents === 0)
check('no-op updates are not steps', r.t7 === false)
check('stale step skipped, previous one undone', r.t8.undo === true && r.t8.ids === '' && r.t8.canUndo === false, r.t8)
check('hooks do not run on undo/redo', r.t9.calls === 0 && r.t9.ids === 'A', r.t9)
check('user undo refused on locked annotation', r.t10user === false && r.t10x === 0.4, [r.t10user, r.t10x])
check('api undo allowed on locked annotation', r.t10api === true && r.t10xApi === 0.1, [r.t10api, r.t10xApi])
check('user undo refused in read-only', r.t10readOnlyUser === false)
check('async hook: recorded only when applied', r.t11before === false && r.t11after === true)
check('redo restores hook-made version', r.t11redoKeepsServerId === 's1', r.t11redoKeepsServerId)
check('undo of the selected annotation clears selection', r.t12 === null, r.t12)
check('destroyed: undo ignored', r.t13 === undefined)

// ================= VIEWER UI =================
const ui = await page.evaluate(async () => {
  const viewer = document.querySelector('#app').__vue_app__._instance.refs.viewer.viewer // the <PdfAnnotatorViewer>
  const p = viewer.instance
  await p.clearAnnotations()
  p.clearHistory()
  p.setReadOnly(false)
  window.__events = []
  p.on('*', (name, payload, meta) => window.__events.push(`${name}:${meta.source}:${meta.cause ?? ''}`))
  return { ready: p.state.isReady, undoDisabled: document.querySelector('[data-action="undo"]').disabled, exposed: typeof viewer.undo }
})
check('viewer ready, undo disabled at start, ref exposes undo', ui.ready && ui.undoDisabled && ui.exposed === 'function', ui)

// Draw a rectangle with the mouse
await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.setTool('rectangle'))
const box = await page.evaluate(() => { const r = document.querySelector('.pdfpv-page').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
await page.mouse.move(box.x + box.w * 0.2, box.y + box.h * 0.2)
await page.mouse.down()
await page.mouse.move(box.x + box.w * 0.4, box.y + box.h * 0.3, { steps: 5 })
await page.mouse.up()
await new Promise((res) => setTimeout(res, 150))
let s = await page.evaluate(() => {
  const p = document.querySelector('#app').__vue_app__._instance.refs.viewer.instance
  return { count: p.state.annotations.length, undoEnabled: !document.querySelector('[data-action="undo"]').disabled }
})
check('drawn rectangle -> undo button enabled', s.count === 1 && s.undoEnabled, s)

// Toolbar undo / redo
await page.click('[data-action="undo"]')
await new Promise((res) => setTimeout(res, 100))
s = await page.evaluate(() => {
  const p = document.querySelector('#app').__vue_app__._instance.refs.viewer.instance
  return { count: p.state.annotations.length, redoEnabled: !document.querySelector('[data-action="redo"]').disabled, ev: window.__events.filter((e) => e.startsWith('annotation-deleted')) }
})
check('toolbar undo removes it (source user, cause undo)', s.count === 0 && s.redoEnabled && s.ev.at(-1) === 'annotation-deleted:user:undo', s)
await page.click('[data-action="redo"]')
await new Promise((res) => setTimeout(res, 100))
s = await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.state.annotations.length)
check('toolbar redo brings it back', s === 1, s)

// Keyboard: select, Delete, Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z
await page.evaluate(() => {
  const p = document.querySelector('#app').__vue_app__._instance.refs.viewer.instance
  p.setTool('select')
  p.selectAnnotation(p.state.annotations[0].id)
  document.querySelector('.pdfpv-pages').focus()
})
await page.keyboard.press('Delete')
const afterDelete = await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.state.annotations.length)
await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control')
const afterCtrlZ = await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.state.annotations.length)
await page.keyboard.down('Control'); await page.keyboard.press('y'); await page.keyboard.up('Control')
const afterCtrlY = await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.state.annotations.length)
await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control')
await page.keyboard.down('Control'); await page.keyboard.down('Shift'); await page.keyboard.press('Z'); await page.keyboard.up('Shift'); await page.keyboard.up('Control')
const afterCtrlShiftZ = await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.state.annotations.length)
check('Delete / Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z', afterDelete === 0 && afterCtrlZ === 1 && afterCtrlY === 0 && afterCtrlShiftZ === 0, { afterDelete, afterCtrlZ, afterCtrlY, afterCtrlShiftZ })

// Typing in a field keeps its own undo
const typing = await page.evaluate(() => {
  const input = document.querySelector('.pdfpv-toolbar__page-input')
  const e = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })
  input.dispatchEvent(e)
  return { prevented: e.defaultPrevented, count: document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.state.annotations.length }
})
check('Ctrl+Z inside an input is left alone', typing.prevented === false && typing.count === 0, typing)

// Read-only: buttons disabled, keys do nothing
s = await page.evaluate(async () => {
  const p = document.querySelector('#app').__vue_app__._instance.refs.viewer.instance
  p.setReadOnly(true)
  await new Promise((res) => setTimeout(res, 50))
  return { canUndo: p.state.canUndo, undoDisabled: document.querySelector('[data-action="undo"]').disabled }
})
await page.evaluate(() => document.querySelector('.pdfpv-pages').focus())
await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control')
const roCount = await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.state.annotations.length)
check('read-only: undo button disabled, Ctrl+Z ignored', s.canUndo && s.undoDisabled && roCount === 0, { ...s, roCount })
await page.evaluate(() => document.querySelector('#app').__vue_app__._instance.refs.viewer.instance.setReadOnly(false))

// v-model: playground App keeps the list; history must survive the echo
s = await page.evaluate(async () => {
  const p = document.querySelector('#app').__vue_app__._instance.refs.viewer.instance
  await p.addAnnotation({ type: 'rectangle', pageNumber: 1, geometry: { x: 0.5, y: 0.5, width: 0.1, height: 0.1 } })
  await new Promise((res) => setTimeout(res, 100))
  return { canUndo: p.state.canUndo }
})
check('history survives the v-model round trip', s.canUndo === true, s)

const errors = consoleLines.filter((l) => /error|warn/i.test(l) && !/favicon/.test(l))
check('no console errors/warnings', errors.length === 0, errors)
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS')
await browser.close()
