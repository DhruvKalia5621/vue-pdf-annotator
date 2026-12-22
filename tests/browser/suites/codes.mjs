// Error codes, and the events and methods of the headless core.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' }); await wait(500)

const r = await page.evaluate(async () => {
  const base = window.__SRC
  const { createPdfAnnotator, ERROR_CODES, SCHEMA_VERSION } = await import(base + 'index.js')
  const { describeLoadError } = await import(base + 'pdf/pdfLoader.js')
  const { INTERNAL } = await import(base + 'core/createPdfAnnotator.js')
  const out = { SCHEMA_VERSION, codes: Object.keys(ERROR_CODES) }

  // ===== #4 error codes =====
  const p = createPdfAnnotator()
  const errors = []
  p.on('error', (payload, meta) => errors.push({ code: payload.code, status: payload.status, message: payload.message, pageNumber: payload.pageNumber, source: meta.source }))
  const loadCase = async (name, input) => {
    errors.length = 0
    const ok = await p.load(input)
    out[name] = { ok, ...errors[0], count: errors.length, state: p.state.errorMessage }
  }
  await loadCase('notFound', '/does-not-exist.pdf')
  await loadCase('forbidden', window.__FORBIDDEN_FILE)
  await loadCase('network', 'http://localhost:1/x.pdf')
  await loadCase('invalidUrl', '/not-a-pdf.pdf')
  await loadCase('invalidBytes', new TextEncoder().encode('not a pdf at all'))
  await loadCase('badInput', 42)
  await loadCase('ok', '/sample.pdf')

  errors.length = 0
  p[Object.getOwnPropertySymbols(p)[0]].reportRenderError({ error: new Error('boom'), pageNumber: 3 })
  out.render = errors[0]

  out.unit = {
    status500: describeLoadError({ name: 'ResponseException', status: 500 }),
    status401: describeLoadError({ name: 'ResponseException', status: 401 }),
    password: describeLoadError({ name: 'PasswordException' }).code,
    mismatch: describeLoadError({ message: 'The API version "6.4.299" does not match the Worker version "5.4.1".' }).code,
    unreadable: describeLoadError({ name: 'NotReadableError' }).code,
    fetchFailed: describeLoadError(new TypeError('Failed to fetch')).code,
    unknown: describeLoadError(new Error('?')).code,
    legacyMissing: describeLoadError({ name: 'MissingPDFException' }).code,
  }

  // ===== #5 schema version =====
  const warnings = []
  const origWarn = console.warn
  console.warn = (...a) => warnings.push(a.join(' '))
  const created = await p.addAnnotation({ type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 } })
  out.newHasVersion = created.schemaVersion === 2 && Object.keys(created)[0] === 'schemaVersion'
  out.exportHasVersion = p.exportAnnotations().every((a) => a.schemaVersion === 2)

  // version 0, flat
  const flat = await p.addAnnotation({ id: 'flat', type: 'rectangle', pageNumber: 1, x: 0.2, y: 0.3, width: 0.1, height: 0.1, color: '#00ff00', strokeWidth: 5 })
  out.flat = flat && { v: flat.schemaVersion, g: flat.geometry, stroke: flat.appearance.strokeColor, fill: flat.appearance.fillColor, w: flat.appearance.strokeWidth, hasTopX: 'x' in flat }
  // version 0, flat, appearance wins
  const flat2 = await p.addAnnotation({ id: 'flat2', type: 'ellipse', pageNumber: 1, x: 0.2, y: 0.3, width: 0.1, height: 0.1, color: '#00ff00', appearance: { strokeColor: '#0000ff' } })
  out.flatAppearanceWins = flat2.appearance.strokeColor === '#0000ff' && flat2.appearance.fillColor === '#00ff00'
  // version 0, current shape without a number
  const nov = await p.addAnnotation({ id: 'nov', type: 'arrow', pageNumber: 1, geometry: { points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }] } })
  out.noVersionShape = nov?.schemaVersion === 2 && nov.geometry.points.length === 2
  // newer and invalid versions
  out.newer = await p.addAnnotation({ schemaVersion: 3, type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.1, height: 0.1 } })
  const before = p.state.annotations.length
  p.setAnnotations([
    ...p.exportAnnotations(),
    { schemaVersion: 7, id: 'n1', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.1, height: 0.1 } },
    { schemaVersion: 7, id: 'n2', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.1, height: 0.1 } },
    { schemaVersion: '1', id: 's1', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.1, height: 0.1 } },
    { schemaVersion: -1, id: 's2', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.1, height: 0.1 } },
  ])
  out.setDropsUnreadable = p.state.annotations.length === before && !p.getAnnotation('n1') && !p.getAnnotation('s1')
  out.newerWarnings = warnings.filter((w) => w.includes('schemaVersion 7')).length
  out.newerWarning2 = warnings.some((w) => w.includes('schemaVersion 3') && w.includes('update vue-pdf-annotator'))
  out.invalidWarnings = warnings.filter((w) => w.includes('invalid schemaVersion')).length
  console.warn = origWarn

  // round trip
  const saved = JSON.parse(JSON.stringify(p.exportAnnotations()))
  const q = createPdfAnnotator({ annotations: saved })
  out.roundTrip = JSON.stringify(q.exportAnnotations()) === JSON.stringify(saved)
  q.destroy()

  // patch + hook cannot change the version
  const patched = await p.updateAnnotation('flat', { geometry: { x: 0.5 } })
  out.patchKeepsVersion = patched.schemaVersion === 2
  p.addHook('before-update', (next) => { next.schemaVersion = 5 })
  const hooked = await p.updateAnnotation('flat', { geometry: { x: 0.6 } })
  out.hookCannotChangeVersion = hooked?.schemaVersion === 2 && hooked.geometry.x === 0.6

  p.destroy()
  return out
})

console.log('--- #4 error codes ---')
check('ERROR_CODES lists the new codes', ['not-found', 'access-denied', 'network-error', 'invalid-pdf', 'password-required', 'worker-mismatch', 'file-unreadable', 'load-failed', 'render-failed', 'hook-failed', 'invalid-options'].every((c) => r.codes.includes(c)), r.codes)
check('404 -> not-found + status 404', r.notFound.code === 'not-found' && r.notFound.status === 404 && r.notFound.ok === false, r.notFound)
check('403 -> access-denied + status 403', r.forbidden.code === 'access-denied' && r.forbidden.status === 403 && r.forbidden.state.includes('permission'), r.forbidden)
check('no answer -> network-error', r.network.code === 'network-error' && r.network.status === undefined, r.network)
check('HTML instead of PDF -> invalid-pdf', r.invalidUrl.code === 'invalid-pdf', r.invalidUrl)
check('non-PDF bytes -> invalid-pdf', r.invalidBytes.code === 'invalid-pdf', r.invalidBytes)
check('bad input -> invalid-options', r.badInput.code === 'invalid-options', r.badInput)
check('success -> no error event', r.ok.ok === true && r.ok.count === 0, r.ok)
check('one error event per failure, source api', [r.notFound, r.forbidden, r.network, r.invalidUrl].every((x) => x.count === 1 && x.source === 'api'))
check('render-failed with pageNumber', r.render.code === 'render-failed' && r.render.pageNumber === 3 && r.render.message === 'Page 3 could not be drawn.' && r.render.source === 'system', r.render)
check('other HTTP status -> load-failed + status', r.unit.status500.code === 'load-failed' && r.unit.status500.status === 500 && r.unit.status500.message.includes('500'), r.unit.status500)
check('401 -> access-denied', r.unit.status401.code === 'access-denied')
check('PasswordException -> password-required', r.unit.password === 'password-required')
check('worker version -> worker-mismatch', r.unit.mismatch === 'worker-mismatch')
check('NotReadableError -> file-unreadable', r.unit.unreadable === 'file-unreadable')
check('fetch TypeError -> network-error', r.unit.fetchFailed === 'network-error')
check('unknown -> load-failed', r.unit.unknown === 'load-failed')
check('old MissingPDFException -> not-found', r.unit.legacyMissing === 'not-found')

console.log('--- #5 schema version ---')
check('SCHEMA_VERSION exported = 2', r.SCHEMA_VERSION === 2)
check('new annotation: schemaVersion 2, first key', r.newHasVersion)
check('exportAnnotations carries the version', r.exportHasVersion)
check('version 0 flat format upgraded', r.flat && r.flat.v === 2 && r.flat.g.x === 0.2 && r.flat.g.width === 0.1 && r.flat.stroke === '#00ff00' && r.flat.fill === '#00ff00' && r.flat.w === 5 && !r.flat.hasTopX, r.flat)
check('version 0: explicit appearance wins over old color', r.flatAppearanceWins)
check('version 0 in the current shape (no number) loads', r.noVersionShape)
check('newer version refused by addAnnotation', r.newer === null)
check('setAnnotations drops newer / invalid versions', r.setDropsUnreadable)
check('newer-version warning tells to update, logged once per version', r.newerWarning2 && r.newerWarnings === 1, r.newerWarnings)
check('invalid version values warned', r.invalidWarnings === 2, r.invalidWarnings)
check('export -> import round trip is identical', r.roundTrip)
check('updates keep the version', r.patchKeepsVersion)
check('a hook cannot change the version', r.hookCannotChangeVersion)

console.log(`\n${failures} failure(s)`)
await browser.close()
