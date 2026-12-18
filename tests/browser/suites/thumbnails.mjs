// renderThumbnail() and createThumbnailUrl(): sizes, cache, errors, aborting, freed URLs.
import { BASE, launchBrowser } from '../support/setup.mjs'

const browser = await launchBrowser({ width: 1400, height: 1000, deviceScaleFactor: 2 })
const page = await browser.newPage()
const check = (label, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`)
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })

const r = await page.evaluate(async () => {
  const { createPdfAnnotator, PdfAnnotatorError } = await import(`${window.__SRC}index.js`)
  const code = (promise) => promise.then(() => 'resolved', (e) => (e.name === 'AbortError' ? 'AbortError' : e.code))
  const works = (url) => fetch(url).then((a) => a.ok, () => false)
  const size = (t) => [t.width, t.height, t.pixelWidth, t.pixelHeight]
  const out = {}
  const p = createPdfAnnotator({ src: '/sample.pdf' })
  out.beforeLoad = await code(p.renderThumbnail({ pageNumber: 1 }))
  await new Promise((resolve) => p.once('document-loaded', resolve))

  out.bad = []
  for (const options of [{ pageNumber: 9 }, { pageNumber: 0 }, { pageNumber: 1, type: 'image/gif' }, { pageNumber: 1, maxWidth: -5 }, undefined]) out.bad.push(await code(p.renderThumbnail(options)))

  const options = { pageNumber: 1, maxWidth: 100, pixelRatio: 2 }
  const a = await p.renderThumbnail(options)
  const b = await p.renderThumbnail(options)
  const bitmap = await createImageBitmap(a.blob)
  out.portrait = [...size(a), a.type]
  out.realPixels = [bitmap.width, bitmap.height]
  out.cached = a.blob === b.blob
  b.width = 999
  out.cacheKept = (await p.renderThumbnail(options)).width === 100
  out.landscape = size(await p.renderThumbnail({ pageNumber: 4, maxWidth: 100, maxHeight: 100, pixelRatio: 1 }))
  out.defaults = (await p.renderThumbnail({ pageNumber: 2 })).width
  out.jpeg = (await p.renderThumbnail({ pageNumber: 2, maxWidth: 200, type: 'image/jpeg', quality: 0.6 })).blob.type
  out.huge = size(await p.renderThumbnail({ pageNumber: 3, maxWidth: 5000, pixelRatio: 4 }))
  out.many = (await Promise.all([1, 2, 3, 4, 5].map((n) => p.renderThumbnail({ pageNumber: n, maxWidth: 60 })))).map((t) => t.pageNumber).join()

  const early = new AbortController()
  early.abort()
  const late = new AbortController()
  const running = p.renderThumbnail({ pageNumber: 5, maxWidth: 130, signal: late.signal })
  late.abort()
  out.aborted = [await code(p.renderThumbnail({ pageNumber: 5, maxWidth: 120, signal: early.signal })), await code(running)]

  const managed = await p.createThumbnailUrl({ pageNumber: 1, maxWidth: 80 })
  const manual = await p.createThumbnailUrl({ pageNumber: 2, maxWidth: 80 })
  out.urlWorks = await works(managed.url)
  manual.revoke()
  manual.revoke()
  out.manualRevoked = !(await works(manual.url))

  const pending = p.renderThumbnail({ pageNumber: 3, maxWidth: 140 })
  const reload = p.load('/sample.pdf')
  out.onReload = await code(pending)
  await reload
  out.revokedOnReload = !(await works(managed.url))
  out.cacheCleared = (await p.renderThumbnail(options)).blob !== a.blob

  const last = await p.createThumbnailUrl({ pageNumber: 1, maxWidth: 70 })
  const pending2 = p.renderThumbnail({ pageNumber: 2, maxWidth: 150 })
  p.destroy()
  out.onDestroy = [await code(pending2), await code(p.renderThumbnail({ pageNumber: 1 })), !(await works(last.url))]
  out.errorClass = (await p.renderThumbnail({ pageNumber: 1 }).catch((e) => e)) instanceof PdfAnnotatorError
  return out
})
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
check('before the PDF is open: no-document', r.beforeLoad === 'no-document', r.beforeLoad)
check('bad pages and options are refused with a code', same(r.bad, ['invalid-page', 'invalid-page', 'invalid-options', 'invalid-options', 'invalid-options']), r.bad)
check('size: 100 wide, sharper bitmap, the picture really has those pixels', same(r.portrait, [100, 141, 200, 283, 'image/png']) && same(r.realPixels, [200, 283]), r)
check('landscape page fits the box', same(r.landscape.slice(0, 2), [100, 71]), r.landscape)
check('defaults (132 wide) and jpeg', r.defaults === 132 && r.jpeg === 'image/jpeg', r)
check('a huge size is limited', r.huge[0] === 5000 && r.huge[2] <= 2048 && r.huge[3] <= 2048, r.huge)
check('the second request comes from the cache, which outside code can not change', r.cached && r.cacheKept, r)
check('five at once: each gets its own page', r.many === '1,2,3,4,5', r.many)
check('abort before and during', same(r.aborted, ['AbortError', 'AbortError']), r.aborted)
check('managed URL works; revoke() twice is safe', r.urlWorks && r.manualRevoked, r)
check('another document: running ones stop, URLs and cache are freed', r.onReload === 'document-changed' && r.revokedOnReload && r.cacheCleared, r)
check('destroy: running and later ones fail with "destroyed", URLs are freed', same(r.onDestroy, ['destroyed', 'destroyed', true]) && r.errorClass, r)
await browser.close()
