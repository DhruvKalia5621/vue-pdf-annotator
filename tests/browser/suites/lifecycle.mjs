// An instance on its own (no component): start, listeners that fail, copies, destroy.
import { BASE, launchBrowser } from '../support/setup.mjs'

const browser = await launchBrowser()
const page = await browser.newPage()
const logs = []
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
const check = (label, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`)
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })

const r = await page.evaluate(async () => {
  const { createPdfAnnotator } = await import(`${window.__SRC}index.js`)
  const p = createPdfAnnotator({ src: '/sample.pdf', initialPage: 2 })
  const heard = []
  p.on('annotation-create', () => {}) // misspelled
  p.on('document-loaded', () => { throw new Error('boom') })
  p.on('*', (name, payload, meta) => heard.push(`${name}:${meta.source}`))
  await new Promise((resolve) => p.once('document-loaded', resolve))
  const pageAfterLoad = p.state.currentPage
  const added = await p.addAnnotation({ type: 'ellipse', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 } })
  added.geometry.x = 0.9 // changing the returned copy
  const stored = p.getAnnotation(added.id).geometry.x
  const invalid = await p.addAnnotation({ type: 'triangle', pageNumber: 1 })
  p.destroy()
  p.destroy()
  return { heard, pageAfterLoad, stored, invalid, afterDestroy: p.goToPage(3) ?? null, destroyed: p.isDestroyed() }
})
check('works without a component and starts at initialPage', r.pageAfterLoad === 2, r)
check('a listener that throws does not stop the others; the error is logged', r.heard.includes('document-loaded:system') && logs.some((l) => l.startsWith('[error]') && l.includes('A listener for "document-loaded" threw')), { heard: r.heard, logs })
check('calls from code have the source api', r.heard.includes('annotation-created:api'), r.heard)
check('a misspelled event name warns', logs.some((l) => l.includes('Unknown event "annotation-create"')), logs)
check('changing a returned annotation does not change the stored one', r.stored === 0.1, r)
check('an unknown type gives null', r.invalid === null, r)
check('destroy() twice is safe; later calls are ignored with a warning', r.destroyed && r.afterDestroy === null && logs.some((l) => l.includes('This instance was destroyed')), { r, logs })
await browser.close()
