// load(src, { annotations }): the list is replaced when the new PDF has opened, never before and never too late.
import { readFileSync } from 'node:fs'
import { BASE, LOCKED_PDF, launchBrowser } from '../support/setup.mjs'

const browser = await launchBrowser()
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404') && !m.text().includes('load() was refused')) problems.push(m.text()) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
const check = (label, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`)
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })

await page.evaluate(async (b64) => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const vue = await import(vueUrl)
  const lib = await import(`${window.__SRC}index.js`)
  const box = (id, x = 0.1) => ({ id, type: 'rectangle', pageNumber: 1, geometry: { x, y: 0.1, width: 0.3, height: 0.1 } })
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const until = async (fn, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (fn()) return true; return false }
  const locked = () => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  const ids = (p) => p.exportAnnotations().map((a) => a.id).join()

  /** A viewer whose app saves the v-model list by itself, under `fileId`. `flush`: when its watch runs. */
  async function open(flush = 'pre') {
    const host = document.createElement('div')
    host.style.height = '700px'
    document.body.append(host)
    const viewer = vue.ref(null)
    const list = vue.ref([box('old')])
    const app = { fileId: 'A', saves: [], changes: [], host, list }
    const vueApp = vue.createApp({
      setup() {
        vue.watch(list, (now) => { if (app.fileId) app.saves.push([app.fileId, now.map((a) => a.id).join()]) }, { flush })
        return () => vue.h(lib.PdfAnnotatorViewer, {
          ref: viewer, src: '/sample.pdf', annotations: list.value,
          'onUpdate:annotations': (next) => (list.value = next),
          onAnnotationsChange: (next) => app.changes.push(next.map((a) => a.id).join()),
          onDocumentLoaded: () => app.next && (app.fileId = app.next),
        })
      },
    })
    vueApp.mount(host)
    app.p = viewer.value.instance
    app.close = () => { vueApp.unmount(); host.remove() }
    app.shown = () => until(() => app.p.state.isReady && host.querySelector('.pdfpv-page canvas'))
    await app.shown()
    return app
  }
  window.__t = { vue, lib, box, sleep, until, locked, ids, open }
}, readFileSync(LOCKED_PDF).toString('base64'))

// ----- Old marks are never on the new PDF -----
let r = await page.evaluate(async () => {
  const { vue, box, ids, open, sleep, until } = window.__t
  const app = await open()
  const { p, host } = app
  // Marks are drawn inside the pages; the two lists have them at another place.
  await until(() => host.querySelector('.pdfpv-page [data-annotation-id="old"], .pdfpv-page .pdfpv-shape'))
  const marks = () => [...host.querySelectorAll('.pdfpv-page rect.pdfpv-shape, .pdfpv-page .pdfpv-shape rect, .pdfpv-page .pdfpv-shape')].map((e) => Math.round(e.getBoundingClientRect().left - e.closest('.pdfpv-page').getBoundingClientRect().left))
  const oldMarks = marks().join()
  const events = []
  p.on('*', (name, payload, meta) => ['document-loading', 'annotation-selected', 'document-loaded', 'annotations-change'].includes(name) && events.push([name, ids(p), meta.source, name === 'annotation-selected' ? payload : '']))
  p.selectAnnotation('old')
  events.length = 0

  let loading = false
  const seen = new Set()
  const look = () => { if (loading && host.querySelector('.pdfpv-page') && p.state.totalPages) seen.add(marks().join()) }
  const observer = new MutationObserver(look)
  observer.observe(host, { childList: true, subtree: true, attributes: true })
  let frame = requestAnimationFrame(function tick() { look(); frame = requestAnimationFrame(tick) })
  const atOpen = []
  const stop = vue.watch(() => p.state.totalPages, (n) => n && atOpen.push(ids(p)), { flush: 'sync' })
  const stopReady = vue.watch(() => p.state.isReady, (ready) => ready && atOpen.push(ids(p)), { flush: 'sync' })

  const opening = p.load('/sample.pdf?b', { annotations: [box('new', 0.6)] })
  const during = ids(p)
  await vue.nextTick() // the pages of the old PDF are gone
  const pagesLeft = host.querySelectorAll('.pdfpv-page').length
  loading = true
  const ok = await opening
  await app.shown()
  await sleep(300)
  look()
  observer.disconnect(); cancelAnimationFrame(frame); stop(); stopReady()
  const out = { ok, during, pagesLeft, oldMarks, newMarks: marks().join(), seen: [...seen], atOpen, events, now: ids(p), list: app.list.value.map((a) => a.id).join(), changes: app.changes }
  app.close()
  return out
})
check('load(src, { annotations }) opens the PDF with the new list', r.ok === true && r.now === 'new', r)
check('until it has opened, the old list stays', r.during === 'old', r)
check('the test sees the marks: the old and the new one are at another place', r.oldMarks !== '' && r.newMarks !== '' && r.oldMarks !== r.newMarks, r)
check('the old pages are gone before the new ones come', r.pagesLeft === 0, r)
check('the old mark is never on the new PDF, in no DOM change and no frame', r.seen.length > 0 && r.seen.every((m) => m === '' || m === r.newMarks), r)
check('the list is already the new one when the PDF appears in the state', r.atOpen.length > 0 && r.atOpen.every((m) => m === 'new'), r.atOpen)
check('events: annotation-selected(null), then document-loaded; both see the new list', JSON.stringify(r.events) === JSON.stringify([['document-loading', 'old', 'api', ''], ['annotation-selected', 'new', 'api', null], ['document-loaded', 'new', 'api', '']]), r.events)
check('no annotations-change; v-model follows', r.changes.length === 0 && r.list === 'new', r)

// ----- Autosave with v-model -----
for (const flush of ['pre', 'sync']) {
  r = await page.evaluate(async (flush) => {
    const { box, ids, open, sleep, until } = window.__t
    const app = await open(flush)
    const { p } = app
    const out = {}
    const take = () => app.saves.splice(0).map((s) => s.join(':'))
    await p.addAnnotation(box('mine')); await sleep(50)
    out.drawn = take()

    app.next = 'B'
    await p.load('/missing.pdf', { annotations: [box('b')] }); await sleep(50)
    out.failed = { saves: take(), list: ids(p), fileId: app.fileId, error: p.state.errorMessage !== '', undo: p.state.canUndo }

    await p.load('/sample.pdf?b', { annotations: [box('b')] }); await sleep(50)
    out.opened = { saves: take(), fileId: app.fileId, undo: p.undo() }
    await p.addAnnotation(box('b2')); await sleep(50)
    out.drawnOnB = take()
    p.undo(); p.undo(); await sleep(50)
    out.undone = { saves: take(), list: ids(p) }

    app.next = 'C'
    await p.load('/sample.pdf?c', { annotations: [] }); await sleep(50)
    out.empty = take()

    await p.addAnnotation(box('c')); await sleep(50); take()
    app.fileId = null
    const closed = await p.load('', { annotations: [] }); await sleep(50)
    out.closed = { closed, saves: take(), list: ids(p), model: app.list.value.length, pages: p.state.totalPages, dom: app.host.querySelectorAll('.pdfpv-page').length, error: p.state.errorMessage }
    out.changes = app.changes
    app.close()
    return out
  }, flush)
  const t = `autosave, watch flush ${flush}`
  check(`${t}: a drawing is saved under its file`, r.drawn.join() === 'A:old,mine', r.drawn)
  check(`${t}: the new PDF fails: marks stay, nothing is saved, the file id stays`, r.failed.saves.length === 0 && r.failed.list === 'old,mine' && r.failed.fileId === 'A' && r.failed.error && !r.failed.undo, r.failed)
  check(`${t}: the new list is saved under the new file, never under the old one`, r.opened.saves.join() === 'B:b' && r.opened.fileId === 'B' && r.opened.undo === false, r.opened)
  check(`${t}: then drawing and undo only touch the new file`, r.drawnOnB.join() === 'B:b,b2' && r.undone.saves.join('|') === 'B:b' && r.undone.list === 'b', r)
  check(`${t}: an empty list goes to the new file only`, r.empty.join() === 'C:', r.empty)
  check(`${t}: closing with [] saves nothing; no PDF, no marks, no error`, r.closed.closed === false && r.closed.saves.length === 0 && r.closed.list === '' && r.closed.model === 0 && r.closed.pages === 0 && r.closed.dom === 0 && r.closed.error === '', r.closed)
  check(`${t}: annotations-change came only from the drawings and the undo`, r.changes.join('|') === 'old,mine|b,b2|b|c', r.changes)
}

// ----- Refused -----
r = await page.evaluate(async () => {
  const { ids, open, sleep } = window.__t
  const app = await open()
  const { p, host } = app
  p.selectAnnotation('old')
  const canvas = host.querySelector('.pdfpv-page canvas')
  const events = []
  p.on('*', (name, payload) => events.push(`${name}:${payload?.code ?? ''}`))
  const results = []
  for (const annotations of [undefined, null, { error: 'x' }]) results.push(await p.load('/sample.pdf?b', { annotations }))
  await sleep(200)
  const out = { results, events, list: ids(p), src: p.state.src, pages: p.state.totalPages, selected: p.state.selectedId, error: p.state.errorMessage, same: host.querySelector('.pdfpv-page canvas') === canvas, saves: app.saves }
  app.close()
  return out
})
check('undefined, null or an object: refused with invalid-options', r.results.every((x) => x === false) && r.events.join() === Array(3).fill('error:invalid-options').join(), r)
check('refused: the PDF stays open and drawn, with its marks and selection; nothing is saved', r.same && r.pages === 5 && r.src === '/sample.pdf' && r.list === 'old' && r.selected === 'old' && r.error === '' && r.saves.length === 0, r)

// ----- Passwords -----
r = await page.evaluate(async () => {
  const { lib, box, ids, locked, until, sleep } = window.__t
  const p = lib.createPdfAnnotator({ src: '/sample.pdf', annotations: [box('old')] })
  await new Promise((done) => p.once('document-loaded', done))
  const asked = (why = 'required') => until(() => p.state.passwordPrompt === why)
  const out = {}
  let loading = p.load(locked(), { annotations: [box('new')] })
  await asked(); out.asking = ids(p)
  await p.submitPassword('wrong'); out.wrong = ids(p)
  p.cancelPassword(); out.cancelled = [await loading, ids(p)]
  loading = p.retryPassword()
  await asked(); await p.submitPassword('secret'); out.retried = [await loading, ids(p)]

  // Used once: a reload keeps what was drawn since.
  await p.addAnnotation(box('mine'))
  const worker = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('pdf.worker'))
  out.reload = [await p.setWorkerSrc(`${worker}?again`), ids(p)]

  // Another load() while a password is asked
  p.load(locked(), { annotations: [box('never')] })
  await asked()
  out.replaced = [await p.load('/sample.pdf'), ids(p)]

  // A change while the PDF opens belongs to the old list; undo can not bring it back.
  loading = p.load('/sample.pdf?d', { annotations: [box('d')] })
  await p.deleteAnnotation('mine')
  await loading
  out.meanwhile = [p.state.canUndo, p.undo(), ids(p)]

  // Two at once: the last one wins.
  out.race = [await Promise.all([p.load('/sample.pdf?1', { annotations: [box('first')] }), p.load('/sample.pdf?2', { annotations: [box('second')] })]), ids(p)]

  // Opening fails, then a reload of the same PDF works: it opens with ITS list.
  const file = new File([await (await fetch('/sample.pdf')).arrayBuffer()], 'e.pdf')
  const read = file.arrayBuffer.bind(file)
  let broken = true
  file.arrayBuffer = () => (broken ? Promise.reject(new DOMException('no', 'NotReadableError')) : read())
  out.broken = [await p.load(file, { annotations: [box('e')] }), ids(p)]
  broken = false
  out.repaired = [await p.setWorkerSrc(`${worker}?more`), ids(p)]

  // document-loaded destroys the instance
  p.once('document-loaded', () => p.destroy())
  await p.load('/sample.pdf?f', { annotations: [] })
  await sleep(50)
  out.destroyed = p.isDestroyed()
  return out
})
check('a password is asked: the old list stays, also after a wrong one', r.asking === 'old' && r.wrong === 'old', r)
check('cancelled: the old list stays', r.cancelled.join('|') === 'false|old', r.cancelled)
check('retryPassword() then the right password: the new list', r.retried.join('|') === 'true|new', r.retried)
check('the list is used once: a reload keeps new drawings', r.reload.join('|') === 'true|new,mine', r.reload)
check('another load() while asking: its list is never used', r.replaced.join('|') === 'true|new,mine', r.replaced)
check('undo can not bring back a mark deleted while the new PDF opened', r.meanwhile.join('|') === 'false|false|d', r.meanwhile)
check('two loads at once: the last one wins', JSON.stringify(r.race) === JSON.stringify([[false, true], 'second']), r.race)
check('opening fails: old list; a reload that works: the new list comes with its PDF', r.broken.join('|') === 'false|second' && r.repaired.join('|') === 'true|e', r)
check('destroy() inside document-loaded is safe', r.destroyed === true, r)

// ----- Text still being typed when the PDF closes or changes -----
for (const [label, src] of [['closing', ''], ['opening another PDF', '/sample.pdf?g']]) {
  await page.evaluate(async () => {
    const app = (window.__app = await window.__t.open())
    app.p.setTool('text')
    app.host.scrollIntoView()
  })
  const at = await page.evaluate(() => { const b = window.__app.host.querySelector('.pdfpv-page').getBoundingClientRect(); return { x: b.left + b.width * 0.5, y: b.top + 200 } })
  await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(at.x + 150, at.y + 60, { steps: 4 }); await page.mouse.up()
  await page.waitForFunction(() => document.activeElement?.closest('.pdfpv-text.is-editing'), { timeout: 4000 }).catch(() => {})
  await page.keyboard.type('half a sentence')
  r = await page.evaluate(async (src) => {
    const app = window.__app
    const made = []
    app.p.on('annotation-created', (a) => made.push(a.content?.text))
    await app.p.load(src, { annotations: [] })
    await window.__t.sleep(200)
    const out = { made, list: app.p.exportAnnotations().length, changes: app.changes }
    app.close()
    return out
  }, src)
  check(`${label}: text being typed is saved in the old list, and is not in the new one`, r.made.join() === 'half a sentence' && r.list === 0 && r.changes.length === 1 && r.changes[0].startsWith('old,'), r)
}

check('no console errors or Vue warnings', problems.length === 0, problems)
await browser.close()
