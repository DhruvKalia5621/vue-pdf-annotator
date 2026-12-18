// Before-hooks: cancel, change, async, errors.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const consoleLines = []
page.on('console', (m) => consoleLines.push(`[${m.type()}] ${m.text()}`))
page.on('pageerror', (e) => consoleLines.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 700))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + extra}`) }

// ---------------- HEADLESS (no viewer) ----------------
const results = await page.evaluate(async () => {
  const base = window.__SRC
  const { createPdfAnnotator, HOOKS } = await import(base + 'index.js')
  const { INTERNAL } = await import(base + 'core/createPdfAnnotator.js')
  const out = {}
  const rect = (extra = {}) => ({ type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 }, ...extra })
  const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))
  const make = (opts) => {
    const p = createPdfAnnotator(opts)
    const events = []
    p.on('*', (name, payload, meta) => events.push({ name, payload, source: meta.source }))
    return { p, events }
  }
  out.HOOKS = HOOKS

  // 1. No hooks: Promise returned, change already applied synchronously
  { const { p, events } = make()
    const promise = p.addAnnotation(rect())
    out.noHookIsPromise = promise instanceof Promise
    out.noHookSyncApplied = p.state.annotations.length === 1 && events.some((e) => e.name === 'annotation-created')
    out.noHookResult = (await promise)?.type
    p.destroy() }

  // 2-4. before-create: cancel, mutate, replace, invalid replace
  { const { p, events } = make()
    let mode = 'cancel'
    p.addHook('before-create', (a, ctx) => {
      out.createCtx = { source: ctx.source, user: ctx.user }
      if (mode === 'cancel') return false
      if (mode === 'mutate') { a.custom.tag = 'round-2' }
      if (mode === 'replace') return { ...a, appearance: { strokeColor: '#00ff00' } }
      if (mode === 'invalid') return { type: 'nope' }
    })
    p.setUser({ id: 'u1', name: 'A' })
    out.cancelResult = await p.addAnnotation(rect())
    out.cancelNoChange = p.state.annotations.length === 0 && !events.some((e) => e.name.startsWith('annotation'))
    mode = 'mutate'; out.mutateTag = (await p.addAnnotation(rect()))?.custom.tag
    mode = 'replace'; out.replaceColor = (await p.addAnnotation(rect()))?.appearance.strokeColor
    const origWarn = console.warn; console.warn = () => {}
    mode = 'invalid'; out.invalidResult = await p.addAnnotation(rect())
    console.warn = origWarn
    out.countAfterCreate = p.state.annotations.length
    p.destroy() }

  // 5. async before-create: not applied until resolved; source kept
  { const { p, events } = make()
    p.addHook('before-create', async (a) => { await tick(50); a.custom.serverId = 'srv1' })
    const promise = p.addAnnotation(rect())
    out.asyncNotYet = p.state.annotations.length === 0
    const created = await promise
    out.asyncApplied = p.state.annotations.length === 1 && created.custom.serverId === 'srv1'
    out.asyncSource = events.find((e) => e.name === 'annotation-created')?.source
    // user source via INTERNAL act
    const created2 = await p[INTERNAL].act('user', () => p.addAnnotation(rect()))
    out.asyncUserSource = events.filter((e) => e.name === 'annotation-created')[1]?.source
    p.destroy() }

  // 6. chain order and stop at first false
  { const { p } = make()
    const calls = []
    p.addHook('before-create', (a) => { calls.push('A'); a.custom.order = ['A'] })
    const removeB = p.addHook('before-create', (a) => { calls.push('B:' + a.custom.order.join()); a.custom.order.push('B') })
    out.chainOrder = (await p.addAnnotation(rect()))?.custom.order
    out.chainCalls = calls.join(' ')
    removeB()
    out.afterRemove = (await p.addAnnotation(rect()))?.custom.order
    const stop = createPdfAnnotator(); let secondRan = false
    stop.addHook('before-create', () => false); stop.addHook('before-create', () => { secondRan = true })
    await stop.addAnnotation(rect()); out.stopAtFalse = !secondRan
    stop.destroy(); p.destroy() }

  // 7-8. before-update
  { const { p, events } = make()
    const a = await p.addAnnotation(rect())
    let mode = 'inspect'
    p.addHook('before-update', async (next, ctx) => {
      if (mode === 'inspect') out.updateCtx = { nextX: next.geometry.x, prevX: ctx.previous.geometry.x, patch: ctx.patch, source: ctx.source }
      if (mode === 'cancel') return false
      if (mode === 'clamp') { next.geometry.x = Math.min(next.geometry.x, 0.5); next.id = 'hacked'; next.type = 'ellipse' }
      if (mode === 'slow') await tick(50)
    })
    out.updateResult = (await p.updateAnnotation(a.id, { geometry: { x: 0.3 } }))?.geometry.x
    mode = 'cancel'
    out.updateCancel = await p.updateAnnotation(a.id, { geometry: { x: 0.4 } })
    out.updateCancelKept = p.getAnnotation(a.id).geometry.x
    mode = 'clamp'
    const clamped = await p.updateAnnotation(a.id, { geometry: { x: 0.7 } })
    out.updateClamp = { x: clamped?.geometry.x, id: clamped?.id === a.id, type: clamped?.type }
    mode = 'slow'
    const pending = p.updateAnnotation(a.id, { geometry: { x: 0.2 } })
    await p.deleteAnnotation(a.id)
    out.updateAfterDelete = await pending
    out.updateNoResurrect = p.state.annotations.length === 0
    out.updateEvents = events.filter((e) => e.name === 'annotation-updated').length
    p.destroy() }

  // 9-10. before-delete and clearAnnotations
  { const { p, events } = make()
    const keep = await p.addAnnotation(rect({ custom: { keep: true } }))
    await p.addAnnotation(rect()); await p.addAnnotation(rect())
    p.addHook('before-delete', (a, ctx) => { out.deleteCtxSource = ctx.source; return a.custom.keep ? false : undefined })
    out.deleteRefused = await p.deleteAnnotation(keep.id)
    out.deleteRefusedKept = !!p.getAnnotation(keep.id)
    out.clearCount = await p.clearAnnotations()
    out.clearRemaining = p.state.annotations.map((x) => x.custom.keep)
    out.clearDeletedEvents = events.filter((e) => e.name === 'annotation-deleted').length
    // async clear
    await p.addAnnotation(rect()); await p.addAnnotation(rect())
    const removeAsync = p.addHook('before-delete', async () => { await tick(30) })
    const clearing = p.clearAnnotations()
    out.asyncClearNotYet = p.state.annotations.length === 3
    out.asyncClearCount = await clearing
    removeAsync()
    out.emptyClear = await p.clearAnnotations()
    p.destroy() }

  // 11. throwing / rejecting hooks
  { const { p, events } = make()
    const origErr = console.error; console.error = () => {}
    const remove = p.addHook('before-create', () => { throw new Error('boom') })
    out.throwResult = await p.addAnnotation(rect())
    remove()
    p.addHook('before-create', async () => { throw new Error('async boom') })
    out.rejectResult = await p.addAnnotation(rect())
    console.error = origErr
    const errs = events.filter((e) => e.name === 'error')
    out.hookErrors = errs.map((e) => ({ code: e.payload.code, hook: e.payload.hook, msg: e.payload.error?.message, source: e.source }))
    out.throwNothingAdded = p.state.annotations.length === 0
    p.destroy() }

  // 12-14. validation and options
  { const p = createPdfAnnotator()
    try { p.addHook('before-explode', () => {}); out.unknownThrows = false } catch (e) { out.unknownThrows = e instanceof TypeError }
    try { p.addHook('before-create', 'nope'); out.nonFnThrows = false } catch (e) { out.nonFnThrows = e instanceof TypeError }
    p.destroy()
    const warns = []; const origWarn = console.warn; console.warn = (...a) => warns.push(a.join(' '))
    const q = createPdfAnnotator({ hooks: { beforeCreate: (a) => { a.custom.fromOption = true }, beforeDelete: () => false, beforeSomething: () => {} } })
    console.warn = origWarn
    out.optionWarn = warns.some((w) => w.includes('beforeSomething'))
    const made = await q.addAnnotation(rect())
    out.optionCreate = made?.custom.fromOption
    out.optionDelete = await q.deleteAnnotation(made.id)
    // 16. setAnnotations bypasses hooks
    q.setAnnotations([rect({ id: 'x1' })])
    out.setBypass = q.state.annotations.length === 1 && q.state.annotations[0].custom.fromOption === undefined
    q.destroy() }

  // 15. destroy while pending
  { const { p, events } = make()
    p.addHook('before-create', async () => { await tick(40) })
    const pending = p.addAnnotation(rect())
    p.destroy()
    out.destroyPending = await pending
    out.destroyNoEvents = !events.some((e) => e.name === 'annotation-created') }

  return out
})
const r = results
check('HOOKS exported', JSON.stringify(r.HOOKS) === '["before-create","before-update","before-delete"]', r.HOOKS)
check('no hooks: method returns a Promise', r.noHookIsPromise)
check('no hooks: change applied before the method returns', r.noHookSyncApplied)
check('no hooks: resolves with the copy', r.noHookResult === 'rectangle')
check('before-create false cancels (null, no events, no change)', r.cancelResult === null && r.cancelNoChange)
check('before-create context has source + user', r.createCtx.source === 'api' && r.createCtx.user?.id === 'u1', JSON.stringify(r.createCtx))
check('before-create: changing the argument is kept', r.mutateTag === 'round-2', r.mutateTag)
check('before-create: returning an object replaces it', r.replaceColor === '#00ff00', r.replaceColor)
check('before-create: invalid replacement creates nothing', r.invalidResult === null && r.countAfterCreate === 2, `${r.invalidResult} ${r.countAfterCreate}`)
check('async before-create: waits (not applied yet)', r.asyncNotYet)
check('async before-create: applied after, with hook change', r.asyncApplied)
check('async: event keeps the original source (api / user)', r.asyncSource === 'api' && r.asyncUserSource === 'user', `${r.asyncSource} ${r.asyncUserSource}`)
check('hooks run in order, each sees the previous result', JSON.stringify(r.chainOrder) === '["A","B"]' && r.chainCalls === 'A B:A', `${r.chainOrder} ${r.chainCalls}`)
check('remove function removes the hook', JSON.stringify(r.afterRemove) === '["A"]', r.afterRemove)
check('first false stops the chain', r.stopAtFalse)
check('before-update gets result, previous and patch', r.updateCtx?.nextX === 0.3 && r.updateCtx.prevX === 0.1 && r.updateCtx.patch.geometry.x === 0.3 && r.updateCtx.source === 'api', JSON.stringify(r.updateCtx))
check('before-update result applied', r.updateResult === 0.3, r.updateResult)
check('before-update false cancels, old value kept', r.updateCancel === null && r.updateCancelKept === 0.3, `${r.updateCancel} ${r.updateCancelKept}`)
check('before-update may change values, never id/type', r.updateClamp.x === 0.5 && r.updateClamp.id && r.updateClamp.type === 'rectangle', JSON.stringify(r.updateClamp))
check('async update of an annotation deleted meanwhile -> null, not re-added', r.updateAfterDelete === null && r.updateNoResurrect, `${r.updateAfterDelete} ${r.updateNoResurrect}`)
check('before-delete false refuses', r.deleteRefused === false && r.deleteRefusedKept)
check('clearAnnotations: refused ones stay, count returned', r.clearCount === 2 && JSON.stringify(r.clearRemaining) === '[true]' && r.clearDeletedEvents === 2, `${r.clearCount} ${r.clearRemaining} ${r.clearDeletedEvents}`)
check('clearAnnotations with async hook waits, then clears', r.asyncClearNotYet && r.asyncClearCount === 2, `${r.asyncClearNotYet} ${r.asyncClearCount}`)
check('clearAnnotations on empty list -> 0', r.emptyClear === 0)
check('throwing / rejecting hook cancels', r.throwResult === null && r.rejectResult === null && r.throwNothingAdded)
check("failing hook emits error with code 'hook-failed'", r.hookErrors.length === 2 && r.hookErrors.every((e) => e.code === 'hook-failed' && e.hook === 'before-create' && e.source === 'api'), JSON.stringify(r.hookErrors))
check('unknown hook name / non-function throw TypeError', r.unknownThrows && r.nonFnThrows)
check('options.hooks works; unknown option warns', r.optionCreate === true && r.optionDelete === false && r.optionWarn, `${r.optionCreate} ${r.optionDelete} ${r.optionWarn}`)
check('setAnnotations does not run hooks', r.setBypass)
check('destroy while a hook is pending -> null, no events', r.destroyPending === null && r.destroyNoEvents)

// ---------------- UI (playground switches) ----------------
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await page.$eval('.pdfpv-page[data-page-number="1"]', (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const at = (fx, fy) => ({ x: b.x + b.w * fx, y: b.y + b.h * fy })
async function drag(a, c) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(c.x, c.y, { steps: 6 }); await page.mouse.up(); await wait(120) }
const list = async () => JSON.parse(await page.$eval('.demo__json', (e) => e.textContent))
const clickButton = (text) => page.evaluate((t) => [...document.querySelectorAll('button')].find((x) => x.textContent.includes(t)).click(), text)
const instance = 'document.querySelector("#app").__vue_app__._instance.refs.viewer.instance'

await clickButton('Only delete my own')
await page.evaluate(`${instance}.addAnnotation({ id: 'other', type: 'rectangle', pageNumber: 1, author: { id: 'someone-else' }, geometry: { x: 0.1, y: 0.3, width: 0.2, height: 0.1 } })`)
await page.click('.pdfpv-tool[aria-label="Rectangle"]'); await drag(at(0.5, 0.3), at(0.7, 0.4))
await page.click('.pdfpv-tool[aria-label="Select"]'); await wait(100)
await page.mouse.click(at(0.2, 0.35).x, at(0.2, 0.35).y); await wait(100); await page.keyboard.press('Delete'); await wait(150)
check("UI: can't delete someone else's markup", (await list()).some((a) => a.id === 'other'))
const logText = await page.evaluate(() => document.body.innerText)
check('UI: refusal logged by the hook', logText.includes('before-delete refused'))
await page.mouse.click(at(0.6, 0.35).x, at(0.6, 0.35).y); await wait(100); await page.keyboard.press('Delete'); await wait(150)
check('UI: can delete my own markup', (await list()).length === 1)
await page.evaluate(`${instance}.deleteAnnotation('other')`); await wait(100)
check('API delete is not blocked by a user-only rule', (await list()).length === 0)
await clickButton('Only delete my own')

await clickButton('Fake server save')
await page.click('.pdfpv-tool[aria-label="Ellipse"]'); await drag(at(0.3, 0.3), at(0.5, 0.4))
const right = (await list()).length
await wait(800)
const after = await list()
check('UI: async create waits for the "server"', right === 0 && after.length === 1 && /^srv_/.test(after[0].custom.serverId), `${right} ${JSON.stringify(after.map((a) => a.custom))}`)

const errors = consoleLines.filter((l) => l.startsWith('[error]') || l.startsWith('[pageerror]'))
check('no console errors', errors.length === 0, errors.join('\n'))
console.log(`\n${failures} failure(s)`)
await browser.close()
