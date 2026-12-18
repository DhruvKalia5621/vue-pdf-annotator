// Everything src accepts: addresses, File, Blob, bytes, headers; fast switching.
import { join } from 'node:path'
import { BASE, ROOT, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
const seenHeaders = []
page.on('request', (r) => { if (r.url().includes('/sample.pdf')) seenHeaders.push(r.headers()['x-proof-token'] ?? null) })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' }); await wait(800)

// ---------------- HEADLESS: every kind of input ----------------
const r = await page.evaluate(async () => {
  const base = window.__SRC
  const { createPdfAnnotator } = await import(base + 'index.js')
  const { normalizeSource, isSameSource } = await import(base + 'pdf/pdfSource.js')
  const bytes = new Uint8Array(await (await fetch('/sample.pdf')).arrayBuffer())
  const out = { size: bytes.byteLength }
  const p = createPdfAnnotator()
  const log = []
  p.on('*', (name, payload, meta) => {
    if (name === 'document-loading') log.push(`loading:${payload.src}`)
    if (name === 'document-loaded') log.push(`loaded:${payload.totalPages}`)
    if (name === 'error') log.push(`error:${payload.code ?? ''}:${payload.message}`)
  })
  const tryLoad = async (label, input) => {
    log.length = 0
    const ok = await p.load(input)
    out[label] = { ok, pages: p.state.totalPages, src: p.state.src, error: p.state.errorMessage, log: [...log] }
  }

  await tryLoad('url', '/sample.pdf')
  await tryLoad('urlObject', new URL('/sample.pdf', location.href))
  const mine = bytes.slice()
  await tryLoad('uint8', mine)
  out.callerArrayIntact = mine.byteLength === bytes.byteLength && mine[0] === 0x25 // '%'
  await tryLoad('arrayBuffer', bytes.slice().buffer)
  await tryLoad('dataView', new DataView(bytes.slice().buffer))
  // subarray view: only the PDF part of a bigger buffer
  const padded = new Uint8Array(bytes.byteLength + 20); padded.set(bytes, 10)
  await tryLoad('subarray', padded.subarray(10, 10 + bytes.byteLength))
  await tryLoad('file', new File([bytes], 'brochure.pdf', { type: 'application/pdf' }))
  await tryLoad('blob', new Blob([bytes], { type: 'application/pdf' }))
  await tryLoad('dataObject', { data: bytes.slice() })
  await tryLoad('urlHeaders', { url: '/sample.pdf', httpHeaders: { 'X-Proof-Token': 'abc123' }, withCredentials: true })
  out.stateHasNoSecrets = !JSON.stringify(p.getState()).includes('abc123')

  // closing
  await tryLoad('empty', '')
  await tryLoad('nul', null)

  // errors
  const warn = console.warn; const warnings = []; console.warn = (...a) => warnings.push(a.join(' '))
  await tryLoad('number', 42)
  await tryLoad('emptyBytes', new Uint8Array(0))
  await tryLoad('both', { url: '/sample.pdf', data: bytes.slice() })
  await tryLoad('badHeaders', { url: '/sample.pdf', httpHeaders: { a: 1 } })
  await tryLoad('notPdf', new TextEncoder().encode('hello, I am not a PDF'))
  await tryLoad('emptyFile', new File([], 'empty.pdf'))
  await tryLoad('unknownKey', { url: '/sample.pdf', password: 'x' })
  console.warn = warn
  out.unknownKeyWarned = warnings.some((w) => w.includes('password'))

  // the copy: later changes to the caller's array do not matter, every load gets full bytes
  const live = bytes.slice()
  const source = normalizeSource(live)
  live.fill(0)
  const a = await source.getParams(); const b = await source.getParams()
  out.copyIndependent = a.data[0] === 0x25 && b.data[0] === 0x25 && a.data !== b.data

  // rapid switching: only the last one wins
  log.length = 0
  const first = p.load(new File([bytes], 'first.pdf'))
  const second = p.load('/sample.pdf')
  out.race = { first: await first, second: await second, src: p.state.src, loadedEvents: log.filter((l) => l.startsWith('loaded')).length }

  // initial src as bytes, and initial invalid src does not throw
  const q = createPdfAnnotator({ src: bytes.slice() })
  out.initialSrcLabel = q.state.src
  out.initialLoaded = await new Promise((res) => q.once('document-loaded', ({ totalPages }) => res(totalPages)))
  q.destroy()
  let threw = false; let initialError = null
  try {
    const bad = createPdfAnnotator({ src: 42 })
    initialError = await new Promise((res) => bad.once('error', (e) => res(e.code)))
    bad.destroy()
  } catch { threw = true }
  out.initialInvalid = { threw, initialError }

  out.same = [
    isSameSource('/a.pdf', ' /a.pdf'),
    isSameSource({ url: '/a.pdf', httpHeaders: { A: '1' } }, { url: '/a.pdf', httpHeaders: { A: '1' } }),
    !isSameSource({ url: '/a.pdf', httpHeaders: { A: '1' } }, { url: '/a.pdf', httpHeaders: { A: '2' } }),
    !isSameSource(bytes, bytes.slice()),
    isSameSource(bytes, bytes),
    isSameSource('', null),
  ]
  p.destroy()
  return out
})

const loadedOk = (x, label) => x.ok === true && x.pages === 5 && x.error === '' && x.src === label && x.log[0] === `loading:${label}` && x.log.at(-1) === 'loaded:5'
const kb = `(data, ${Math.round(r.size / 1024)} KB)`
check('URL string', loadedOk(r.url, '/sample.pdf'), r.url)
check('URL object', loadedOk(r.urlObject, `${BASE}/sample.pdf`), r.urlObject)
check('Uint8Array', loadedOk(r.uint8, kb), r.uint8)
check("caller's Uint8Array NOT emptied", r.callerArrayIntact)
check('ArrayBuffer', loadedOk(r.arrayBuffer, kb), r.arrayBuffer)
check('DataView', loadedOk(r.dataView, kb), r.dataView)
check('subarray (view into a bigger buffer)', loadedOk(r.subarray, kb), r.subarray)
check('File (label = file name)', loadedOk(r.file, 'brochure.pdf'), r.file)
check('Blob without name', loadedOk(r.blob, `(file, ${Math.round(r.size / 1024)} KB)`), r.blob)
check('{ data }', loadedOk(r.dataObject, kb), r.dataObject)
check('{ url, httpHeaders, withCredentials }', loadedOk(r.urlHeaders, '/sample.pdf'), r.urlHeaders)
check('header really sent to the server', seenHeaders.includes('abc123'), seenHeaders)
check('headers never in state', r.stateHasNoSecrets)
check("'' closes the document", r.empty.ok === false && r.empty.pages === 0 && r.empty.src === '' && r.empty.error === '', r.empty)
check('null closes the document', r.nul.ok === false && r.nul.pages === 0 && r.nul.error === '', r.nul)
const isErr = (x, code, text) => x.ok === false && x.pages === 0 && x.error.includes(text) && x.log.some((l) => l.startsWith(`error:${code}:`))
check('number -> invalid-options', isErr(r.number, 'invalid-options', 'Unsupported PDF source'), r.number)
check('empty bytes -> "The PDF data is empty."', isErr(r.emptyBytes, 'invalid-options', 'The PDF data is empty.'), r.emptyBytes)
check('url + data -> invalid-options', isErr(r.both, 'invalid-options', 'exactly one'), r.both)
check('bad headers -> invalid-options', isErr(r.badHeaders, 'invalid-options', 'httpHeaders'), r.badHeaders)
check('not a PDF -> friendly message', isErr(r.notPdf, 'invalid-pdf', 'not a valid PDF'), r.notPdf)
check('empty file -> invalid-options', isErr(r.emptyFile, 'invalid-options', 'The PDF file is empty.'), r.emptyFile)
check('unknown option: warns, still loads', r.unknownKeyWarned && r.unknownKey.ok === true, r.unknownKey)
check('bytes copied: caller changes later do not matter, each load gets fresh bytes', r.copyIndependent)
check('rapid switching: last load wins, only one loaded event', r.race.first === false && r.race.second === true && r.race.src === '/sample.pdf' && r.race.loadedEvents === 1, r.race)
check('initial src as bytes', r.initialSrcLabel === kb && r.initialLoaded === 5, [r.initialSrcLabel, r.initialLoaded])
check('invalid initial src: no throw, error event', !r.initialInvalid.threw && r.initialInvalid.initialError === 'invalid-options', r.initialInvalid)
check('isSameSource rules', r.same.every(Boolean), r.same)

// ---------------- VIEWER: playground file inputs ----------------
const fileOnDisk = join(ROOT, 'public', 'sample.pdf')
const P = 'document.querySelector("#app").__vue_app__._instance.refs.viewer.instance'
await page.evaluate(`window.__loads = []; ${P}.on('document-loading', ({ src }, m) => window.__loads.push(src + '|' + m.source))`)
const fileInput = await page.$('input[data-test="open-file"]')
await fileInput.uploadFile(fileOnDisk); await wait(1500)
check('viewer :src = File (picked)', (await page.evaluate(`${P}.state.src`)) === 'sample.pdf' && (await page.$$('.pdfpv-page')).length === 5, await page.evaluate('window.__loads'))
const bytesInput = await page.$('input[data-test="open-bytes"]')
await bytesInput.uploadFile(fileOnDisk); await wait(1500)
check('viewer :src = Uint8Array (picked)', (await page.evaluate(`${P}.state.src`)).startsWith('(data,') && (await page.$$('.pdfpv-page')).length === 5, await page.evaluate('window.__loads'))
check('loads reported with source "sync"', (await page.evaluate('window.__loads')).every((l) => l.endsWith('|sync')), await page.evaluate('window.__loads'))
const thumbs = await page.$$eval('.pdfpv-sidebar .pdfpv-thumb img', (i) => i.length)
check('thumbnails work for bytes', thumbs >= 3, thumbs)

// ---------------- VIEWER: inline { url, httpHeaders } is not reloaded on every render ----------------
const reloads = await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h, ref } = await import(vueUrl)
  const { PdfAnnotatorViewer } = await import(`${window.__SRC}index.js`)
  const host = document.createElement('div'); host.style.height = '800px'; document.body.append(host)
  const tick = ref(0)
  const token = ref('t1')
  let loads = 0
  createApp({
    render: () => h('div', [h('span', tick.value), h(PdfAnnotatorViewer, {
      src: { url: '/sample.pdf', httpHeaders: { 'X-Proof-Token': token.value } }, // NEW object each render
      onDocumentLoading: () => loads++,
    })]),
  }).mount(host)
  await new Promise((res) => setTimeout(res, 1200))
  for (let i = 0; i < 5; i++) { tick.value++; await new Promise((res) => setTimeout(res, 50)) }
  const afterRerenders = loads
  token.value = 't2' // a REAL change: must reload
  await new Promise((res) => setTimeout(res, 1200))
  return { afterRerenders, afterTokenChange: loads }
})
check('inline :src object: no reload on re-render', reloads.afterRerenders === 1, reloads)
check('inline :src object: reloads when headers change', reloads.afterTokenChange === 2, reloads)

check('no console errors / warnings (except expected)', problems.filter((p) => !p.includes('Unknown source option') && !p.includes('Indexing all PDF objects')).length === 0, problems)
console.log(`\n${failures} failure(s)`)
await browser.close()
