// tests/browser/run.mjs
// ---------------------------------------------------------------------------
// Runs the browser suites (tests/browser/suites/*.mjs) in a real Chrome.
//
//   npm run test:browser                      all of them
//   npm run test:browser -- comment textsel   only these
//
// It starts the playground and the file server (for the docs suites also the
// docs website, built for them), runs the suites one after
// another (they measure timing and downloads, so they must not compete) and
// stops everything again. A suite prints one "PASS  ..." or "FAIL  ..." line
// per check. It fails when a check fails, when it crashes, when it takes too
// long, or when it checked nothing.
// ---------------------------------------------------------------------------
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { createServer } from 'vite'
import { BASE, BIG_PDF, DOCS_DIR, DOCS_PORT, FIXTURES, LOCKED_PDF, PLAYGROUND_PORT, ROOT, launchBrowser } from './support/setup.mjs'

const SUITES = fileURLToPath(new URL('./suites/', import.meta.url))
const SUPPORT = fileURLToPath(new URL('./support/', import.meta.url))
const TIMEOUT = 180_000 // per suite

/** Run a script with Node. Resolves with { code, output, timedOut }. */
function runScript(file, args = [], timeout = TIMEOUT) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [file, ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    let timedOut = false
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    const timer = setTimeout(() => {
      timedOut = true
      child.kill()
    }, timeout)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, output, timedOut })
    })
  })
}

// ----- Which suites -----
const all = readdirSync(SUITES).filter((name) => name.endsWith('.mjs')).map((name) => name.slice(0, -4)).sort()
const asked = process.argv.slice(2)
const unknown = asked.filter((name) => !all.includes(name))
if (unknown.length) {
  console.error(`Unknown suite: ${unknown.join(', ')}\nThere are: ${all.join(', ')}`)
  process.exit(1)
}
const names = asked.length ? asked : all

// ----- Test PDFs (made once) -----
mkdirSync(FIXTURES, { recursive: true })
for (const [file, script] of [[BIG_PDF, 'make-big-pdf.mjs'], [LOCKED_PDF, 'make-locked-pdf.mjs']]) {
  if (existsSync(file)) continue
  const made = await runScript(join(SUPPORT, script), [file])
  if (made.code !== 0) throw new Error(`Could not make ${file}:\n${made.output}`)
}

// ----- The docs website, for the docs suites (built every time: it must show the current pages) -----
const isDocs = (name) => name.startsWith('docs')
let docsProblem = null
if (names.some(isDocs)) {
  const vitepress = join(ROOT, 'node_modules', 'vitepress', 'bin', 'vitepress.js')
  const built = await runScript(vitepress, ['build', join(ROOT, 'website'), '--outDir', DOCS_DIR], 300_000)
  if (built.code !== 0) docsProblem = `the docs website did not build:\n${built.output.split(/\r?\n/).slice(-15).join('\n')}`
}

// ----- Servers -----
// The playground opens our Quick tour; the suites' checks know sample.pdf (see playground/pdfs.js).
process.env.PLAYGROUND_PDF = '/sample.pdf'
const vite = await createServer({
  configFile: join(ROOT, 'vite.config.js'),
  root: join(ROOT, 'playground'),
  logLevel: 'error',
  server: { port: PLAYGROUND_PORT, strictPort: true },
})
let files = null
let docs = null
const failed = []
try {
  await vite.listen()
  files = spawn(process.execPath, [join(SUPPORT, 'range-server.mjs'), BIG_PDF], { stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise((resolve, reject) => {
    files.stdout.once('data', resolve)
    files.once('exit', () => reject(new Error('The file server did not start (is its port in use?)')))
  })
  if (names.some(isDocs) && !docsProblem) {
    docs = spawn(process.execPath, [join(SUPPORT, 'docs-server.mjs'), DOCS_DIR], { stdio: ['ignore', 'pipe', 'inherit'] })
    await new Promise((resolve, reject) => {
      docs.stdout.once('data', resolve)
      docs.once('exit', () => reject(new Error(`The docs server did not start (is port ${DOCS_PORT} in use?)`)))
    })
  }

  // Open the playground once: on a first start Vite prepares the packages and reloads the page.
  const browser = await launchBrowser()
  const page = await browser.newPage()
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.pdfpv-page', { timeout: 60_000 })
  await browser.close()

  // ----- The suites -----
  let checks = 0
  const started = Date.now()
  for (const name of names) {
    const start = Date.now()
    if (isDocs(name) && docsProblem) {
      failed.push(name)
      console.log(`✗ ${name.padEnd(12)}   0 passed  ${docsProblem}`)
      continue
    }
    const { code, output, timedOut } = await runScript(join(SUITES, `${name}.mjs`))
    const lines = output.split(/\r?\n/)
    const passes = lines.filter((line) => line.startsWith('PASS')).length
    const fails = lines.filter((line) => line.startsWith('FAIL'))
    checks += passes + fails.length
    const reasons = [...fails]
    if (timedOut) reasons.push(`took longer than ${TIMEOUT / 1000} s`)
    else if (code !== 0) reasons.push(`crashed:\n${lines.slice(-20).join('\n')}`)
    else if (!passes && !fails.length) reasons.push('checked nothing')
    if (reasons.length) failed.push(name)
    console.log(`${reasons.length ? '✗' : '✓'} ${name.padEnd(12)} ${String(passes).padStart(3)} passed  ${((Date.now() - start) / 1000).toFixed(1)} s`)
    for (const reason of reasons) console.log(`    ${reason}`)
  }
  console.log(`\n${names.length} suites, ${checks} checks, ${Math.round((Date.now() - started) / 1000)} s`)
  console.log(failed.length ? `FAILED: ${failed.join(', ')}` : 'All browser tests passed.')
} finally {
  files?.kill()
  docs?.kill()
  await vite.close()
}
process.exit(failed.length ? 1 : 0)
