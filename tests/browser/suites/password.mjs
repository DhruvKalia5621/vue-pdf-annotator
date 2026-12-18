// Password-protected PDFs: the box, wrong passwords, cancel and retry, slots, headless.
import { BASE, LOCKED_PDF, launchBrowser } from '../support/setup.mjs'
import { readFileSync } from 'node:fs'
const lockedB64 = readFileSync(LOCKED_PDF).toString('base64')
const browser = await launchBrowser({ width: 1400, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 800))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${P})`)
await page.evaluate((b64) => { window.__locked = () => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }, lockedB64)
const ui = () => page.evaluate(() => ({
  prompt: !!document.querySelector('[data-password-prompt]'),
  error: document.querySelector('[data-password-error]')?.textContent.trim() ?? null,
  focused: document.activeElement?.hasAttribute('data-password-field') ?? false,
  status: document.querySelector('.pdfpv__status--error')?.textContent.trim() ?? null,
  pages: document.querySelectorAll('.pdfpv-page').length,
}))
const waitFor = (fn, timeout = 6000) => page.waitForFunction(`(${fn})(${P})`, { timeout }).then(() => true, () => false)
const typeAndEnter = async (text) => { await page.click('[data-password-field]'); await page.keyboard.type(text); await page.keyboard.press('Enter') }

await run((p) => { window.__ev = []; p.on('*', (n, payload, m) => { if (['error', 'document-loaded', 'document-loading'].includes(n)) window.__ev.push({ n, code: payload?.code, source: m.source, json: JSON.stringify(payload ?? null) }) }) })
const events = () => page.evaluate(() => window.__ev.splice(0))

// ----- Full viewer: no password given -----
await run((p) => { window.__loadResult = 'pending'; p.load(window.__locked()).then((r) => (window.__loadResult = r)) })
check('asks: passwordPrompt = required', await waitFor((p) => p.state.passwordPrompt === 'required'))
await wait()
let s = await run((p) => ({ loading: p.state.isLoading, err: p.state.errorMessage, snap: p.getState().passwordPrompt, pages: p.state.totalPages }))
check('while asking: not loading, no error message, getState() has it, no document', !s.loading && s.err === '' && s.snap === 'required' && s.pages === 0, s)
let ev = await events()
check('error event: code password-required (source api)', ev.some((e) => e.n === 'error' && e.code === 'password-required' && e.source === 'api'), ev)
let u = await ui()
check('our box is shown, the field has focus', u.prompt && u.focused && !u.error, u)
check('toolbar disabled while asking', await page.$$eval('.pdfpv-tool', (b) => b.every((x) => x.disabled)))
check('load() promise still pending while asking', (await page.evaluate(() => window.__loadResult)) === 'pending')
check('Open is disabled while the field is empty', await page.$eval('[data-password-action="open"]', (b) => b.disabled))

await typeAndEnter('wrong')
check('wrong password: passwordPrompt = incorrect', await waitFor((p) => p.state.passwordPrompt === 'incorrect'))
await wait()
u = await ui()
check('box shown again with "Incorrect password", field emptied and focused', u.prompt && /Incorrect/.test(u.error) && u.focused && (await page.$eval('[data-password-field]', (i) => i.value)) === '', u)
ev = await events()
check('error event: password-incorrect (source user), no password in it', ev.some((e) => e.code === 'password-incorrect' && e.source === 'user') && !ev.some((e) => e.json.includes('wrong')), ev)

await typeAndEnter('secret')
check('right password: the PDF opens', await waitFor((p) => p.state.totalPages === 2 && p.state.isReady))
await wait(400)
u = await ui()
s = await run((p) => ({ prompt: p.state.passwordPrompt, err: p.state.errorMessage }))
check('box gone, 2 pages rendered, state clean', !u.prompt && u.pages === 2 && s.prompt === null && s.err === '', { u, s })
check('load() promise resolved true', (await page.evaluate(() => window.__loadResult)) === true)
ev = await events()
check('document-loaded once, password never in state / events', ev.filter((e) => e.n === 'document-loaded').length === 1 && !JSON.stringify(await run((p) => p.getState())).includes('secret') && !ev.some((e) => e.json.includes('secret')), ev)

// ----- Password given up front -----
s = await run(async (p) => { const ok = await p.load(window.__locked(), { password: 'secret' }); return { ok, pages: p.state.totalPages } })
ev = await events()
check('load(bytes, { password }): opens without asking', s.ok === true && s.pages === 2 && !ev.some((e) => e.n === 'error'), { s, ev })
await run((p) => { p.load(window.__locked(), { password: 'nope' }) })
check('load(bytes, { password: wrong }): asks with incorrect', await waitFor((p) => p.state.passwordPrompt === 'incorrect'))
await events()

// ----- Cancel -----
await page.focus('[data-password-field]'); await page.keyboard.press('Escape'); await wait()
u = await ui()
s = await run((p) => ({ prompt: p.state.passwordPrompt, err: p.state.errorMessage, loading: p.state.isLoading, pages: p.state.totalPages }))
check('Esc cancels: box gone, error message shown, PDF closed', !u.prompt && /password protected/.test(u.status) && s.prompt === null && !s.loading && s.pages === 0, { u, s })
check('after cancel: state.passwordCancelled = true', (await run((p) => p.state.passwordCancelled)) === true)
let btn = await page.$eval('[data-password-action="retry"]', (b) => b.textContent.trim()).catch(() => null)
check('"Enter password" button under the message', btn === 'Enter password', btn)
await page.click('[data-password-action="retry"]')
check('button: the box comes back (required)', await waitFor((p) => p.state.passwordPrompt === 'required'))
await wait()
u = await ui()
s = await run((p) => p.state.passwordCancelled)
check('box shown and focused, passwordCancelled back to false', u.prompt && u.focused && !u.error && s === false, { u, s })
ev = await events()
check('retry events come from the user', ev.some((e) => e.n === 'error' && e.code === 'password-required' && e.source === 'user'), ev)
await typeAndEnter('secret')
check('button -> right password: the PDF opens', await waitFor((p) => p.state.totalPages === 2 && p.state.isReady))
await events()

// ----- API only -----
s = await run(async (p) => {
  const loading = p.load(window.__locked())
  await new Promise((r) => { const t = setInterval(() => { if (p.state.passwordPrompt) { clearInterval(t); r() } }, 20) })
  const wrong = await p.submitPassword('bad')
  const after = p.state.passwordPrompt
  const right = await p.submitPassword('secret')
  return { wrong, after, right, loaded: await loading, pages: p.state.totalPages }
})
check('submitPassword(wrong) -> false (prompt incorrect); submitPassword(right) -> true; load() -> true', s.wrong === false && s.after === 'incorrect' && s.right === true && s.loaded === true && s.pages === 2, s)
s = await run(async (p) => ({ submit: await p.submitPassword('x'), cancel: p.cancelPassword() }))
check('nothing asked: submitPassword -> false, cancelPassword -> false', s.submit === false && s.cancel === false, s)
s = await run(async (p) => {
  const loading = p.load(window.__locked())
  await new Promise((r) => { const t = setInterval(() => { if (p.state.passwordPrompt) { clearInterval(t); r() } }, 20) })
  const cancelled = p.cancelPassword()
  return { cancelled, loaded: await loading, prompt: p.state.passwordPrompt }
})
check('cancelPassword() -> true, load() resolves false', s.cancelled === true && s.loaded === false && s.prompt === null, s)
s = await run(async (p) => {
  const retrying = p.retryPassword()
  await new Promise((r) => { const t = setInterval(() => { if (p.state.passwordPrompt) { clearInterval(t); r() } }, 20) })
  const asked = p.state.passwordPrompt
  const right = await p.submitPassword('secret')
  return { asked, right, retried: await retrying, pages: p.state.totalPages, cancelledFlag: p.state.passwordCancelled }
})
check('headless retryPassword() after cancel: asks again, opens, resolves true', s.asked === 'required' && s.right === true && s.retried === true && s.pages === 2 && s.cancelledFlag === false, s)
s = await run(async (p) => p.retryPassword())
check('retryPassword() when nothing was cancelled -> false', s === false, s)
s = await run(async (p) => {
  p.load(window.__locked())
  await new Promise((r) => { const t = setInterval(() => { if (p.state.passwordPrompt) { clearInterval(t); r() } }, 20) })
  p.cancelPassword()
  await p.load('/sample.pdf')
  return { flag: p.state.passwordCancelled, retry: await p.retryPassword() }
})
check('another load clears passwordCancelled (retry -> false)', s.flag === false && s.retry === false, s)
await events()
s = await run(async (p) => {
  p.load(window.__locked())
  await new Promise((r) => { const t = setInterval(() => { if (p.state.passwordPrompt) { clearInterval(t); r() } }, 20) })
  const ok = await p.load('/sample.pdf')
  return { ok, prompt: p.state.passwordPrompt, pages: p.state.totalPages }
})
check('opening another PDF while asking: question dropped, new PDF opens', s.ok === true && s.prompt === null && s.pages === 5, s)
await events()

// ----- Viewer slot + password prop -----
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h, ref } = await import(vueUrl)
  const lib = await import(`${window.__SRC}index.js`)
  window.__lib = lib; window.__vue = { createApp, h, ref }
  const host = document.createElement('div'); host.id = 'host1'; host.style.height = '700px'; document.body.append(host)
  const viewer = ref(null)
  const password = ref('')
  window.__viewer = viewer; window.__password = password
  createApp({
    render: () => h(lib.PdfAnnotatorViewer, { ref: viewer, src: window.__locked(), password: password.value }, {
      'password-prompt': (m) => [h('div', { class: 'my-prompt' }, m.incorrect ? 'WRONG' : 'ASK'), h('button', { class: 'my-try', onClick: () => m.submit('bad') }, 'try')],
      error: (e) => [h('span', { class: 'my-error' }, e.message), e.passwordCancelled ? h('button', { class: 'my-unlock', onClick: e.retryPassword }, 'Unlock PDF') : null],
    }),
  }).mount(host)
})
P = 'window.__viewer.value.instance'
await page.waitForSelector('.my-prompt', { timeout: 6000 }).catch(() => {})
u = await page.evaluate(() => ({ mine: document.querySelector('.my-prompt')?.textContent, ours: !!document.querySelector('[data-password-prompt]') }))
check('#password-prompt slot replaces our box', u.mine === 'ASK' && !u.ours, u)
await page.click('.my-try')
await page.waitForFunction(() => document.querySelector('.my-prompt')?.textContent === 'WRONG', { timeout: 5000 }).catch(() => {})
check('slot submit(wrong) -> incorrect: true', (await page.$eval('.my-prompt', (e) => e.textContent).catch(() => null)) === 'WRONG')
await page.evaluate(() => window.__viewer.value.instance.cancelPassword()); await wait()
u = await page.evaluate(() => ({ mine: document.querySelector('.my-unlock')?.textContent, ours: !!document.querySelector('[data-password-action="retry"]') }))
check('#error slot gets passwordCancelled + retryPassword (own "Unlock PDF" button)', u.mine === 'Unlock PDF' && !u.ours, u)
await page.click('.my-unlock')
await page.waitForSelector('.my-prompt', { timeout: 5000 }).catch(() => {})
check('slot retryPassword(): asks again', (await page.$eval('.my-prompt', (e) => e.textContent).catch(() => null)) === 'ASK')
await page.evaluate(() => { window.__password.value = 'secret' })
check('password prop given while asking: tried, PDF opens', await waitFor((p) => p.state.totalPages === 2 && p.state.isReady))

// ----- Building blocks: createPdfAnnotator + PdfPages -----
await page.evaluate(() => {
  const { createApp, h } = window.__vue
  const lib = window.__lib
  const annotator = lib.createPdfAnnotator({ src: window.__locked() })
  window.__blocks = annotator
  const host = document.createElement('div'); host.id = 'host2'; host.style.height = '600px'; document.body.append(host)
  createApp({ setup() { lib.provideAnnotator(annotator) }, render: () => h('div', { style: 'height:600px;display:flex' }, [h(lib.PdfPages, { theme: 'dark' })]) }).mount(host)
})
P = 'window.__blocks'
check('building blocks: PdfPages shows our box', await waitFor(() => !!document.querySelector('#host2 [data-password-prompt]')))
await page.focus('#host2 [data-password-field]'); await page.keyboard.type('secret'); await page.keyboard.press('Enter')
check('building blocks: right password opens it', await waitFor((p) => p.state.totalPages === 2 && p.state.isReady))
s = await run(async (p) => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('pdf.worker')) + '?again'; const ok = await p.setWorkerSrc(url); return { ok, prompt: p.state.passwordPrompt } })
check('reload (setWorkerSrc) reuses the password: no new question', s.ok === true && s.prompt === null, s)

// ----- Headless: option -----
s = await page.evaluate(async () => {
  const p = window.__lib.createPdfAnnotator({ src: window.__locked(), password: 'secret' })
  await new Promise((r) => p.once('document-loaded', r))
  const out = { pages: p.state.totalPages, prompt: p.state.passwordPrompt }
  p.destroy()
  return out
})
check('createPdfAnnotator({ password }): opens without asking', s.pages === 2 && s.prompt === null, s)

// Screenshot of the box (dark theme, building blocks)
await page.evaluate(() => { window.__blocks.load(window.__locked()) })
await page.waitForSelector('#host2 [data-password-prompt]')
await page.focus('#host2 [data-password-field]'); await page.keyboard.type('x'); await page.keyboard.press('Enter')
await page.waitForSelector('#host2 [data-password-error]')
const box = await page.$('#host2')

await page.evaluate(() => window.__blocks.cancelPassword()); await wait()

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
