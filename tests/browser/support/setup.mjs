// tests/browser/support/setup.mjs
// ---------------------------------------------------------------------------
// What every browser suite shares: addresses, files, and how Chrome is started.
// (run.mjs starts the two servers before any suite runs.)
// ---------------------------------------------------------------------------
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import puppeteer from 'puppeteer-core'

/**
 * The project folder, by its real path. On Windows a terminal may say "c:\" where Vite says
 * "C:\"; the browser would then load some files of the library twice.
 */
export const ROOT = join(realpathSync.native(fileURLToPath(new URL('../../../', import.meta.url))), '/')

export const PLAYGROUND_PORT = 5199
export const FILES_PORT = 5299
export const DOCS_PORT = 5198
/** The playground (Vite's dev server). */
export const BASE = `http://localhost:${PLAYGROUND_PORT}`
/** A slow file server that logs every request: see range-server.mjs. */
export const FILES = `http://localhost:${FILES_PORT}`
/** The docs website, built for the docs suites (see docs-server.mjs). */
export const DOCS = `http://localhost:${DOCS_PORT}`

/** PDFs made on the first run (not worth keeping in the project: one is 9 MB). */
export const FIXTURES = join(ROOT, 'node_modules', '.cache', 'vue-pdf-annotator-tests')
/** 100 pages, 9 MB. */
export const BIG_PDF = join(FIXTURES, 'big.pdf')
/** 2 pages; the password is "secret". */
export const LOCKED_PDF = join(FIXTURES, 'locked.pdf')
/** run.mjs builds the docs website here when a docs suite runs (not in website/.vitepress/dist). */
export const DOCS_DIR = join(FIXTURES, 'docs')

/**
 * Start Chrome: the installed one, or the one in CHROME_PATH.
 * Pages get two values for code that runs inside them:
 *   window.__SRC             where Vite serves src/ ('.../src/'), to import the library
 *   window.__FORBIDDEN_FILE  an address that answers 403
 * @param {object} [defaultViewport]
 * @param {{ waitForPdf?: boolean }} [options] - waitForPdf: false for pages without a PDF (the docs website)
 */
export async function launchBrowser(defaultViewport = { width: 1400, height: 1000 }, { waitForPdf = true } = {}) {
  const browser = await puppeteer.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    defaultViewport,
  })
  const newPage = browser.newPage.bind(browser)
  browser.newPage = async () => {
    const page = await newPage()
    const src = `/@fs/${ROOT.replaceAll('\\', '/').replace(/^\//, '')}src/`
    const forbidden = process.platform === 'win32' ? '/@fs/C:/Windows/win.ini' : '/@fs/etc/hosts'
    await page.evaluateOnNewDocument((s, f) => Object.assign(window, { __SRC: s, __FORBIDDEN_FILE: f }), src, forbidden)
    if (!waitForPdf) return page
    // Every playground page shows a PDF. On a slow moment that takes longer than a fixed wait, so wait for its first page.
    const goto = page.goto.bind(page)
    page.goto = async (...args) => {
      const response = await goto(...args)
      await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-annot-layer')
      return response
    }
    return page
  }
  return browser
}
