// What the docs suites share: the pages of the docs website, opening one in a theme, the
// accessibility check with axe-core, and the check with a host's badge in the corner.
// (run.mjs builds the website and serves it.)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative } from 'node:path'
import { DOCS, FIXTURES, ROOT, launchBrowser } from './setup.mjs'

const WEBSITE = join(ROOT, 'website')
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

/** The rules every page must pass: WCAG 2.2, levels A and AA. */
export const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']

/**
 * Problems we accept, each with its reason: { rule, url?: RegExp, target?: RegExp, reason }.
 * Only with the owner's OK. A problem that matches one is not counted.
 */
export const ACCEPTED = [
  {
    rule: 'label-content-name-mismatch',
    target: /^\.DocSearch$/,
    reason:
      "VitePress's search button is named \"Search\", the word it shows. axe reads its text as \"SearchK\": " +
      'VitePress puts no space between the word and the "K" of the key hint (Ctrl K). Fixing it means ' +
      "replacing VitePress's own button with a copy, which a VitePress update could break. (Accepted 2026-12-30.)",
  },
]

/** Every page of the website, from its .md files, and the 404 page. demo: it shows a live demo. */
export function docsPages() {
  const walk = (folder) =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) return entry.name.startsWith('.') || entry.name === 'node_modules' ? [] : walk(path)
      return entry.name.endsWith('.md') ? [path] : []
    })
  const pages = walk(WEBSITE).map((file) => {
    const name = relative(WEBSITE, file).replaceAll('\\', '/')
    const source = readFileSync(file, 'utf8')
    const url = `/${name.replace(/\.md$/, '')}`.replace(/\/index$/, '/') || '/'
    const demo = name === 'index.md' || /<Demo[A-Z]/.test(source) || /^demo:/m.test(source)
    return { name, url, demo }
  })
  return [...pages.sort((a, b) => a.url.localeCompare(b.url)), { name: '404', url: '/no-such-page', demo: false }]
}

/** Chrome with one tab that shows the website in the light or the dark theme. */
export async function openBrowser({ dark = false, viewport = { width: 1280, height: 800 } } = {}) {
  const browser = await launchBrowser(viewport, { waitForPdf: false })
  const page = await browser.newPage()
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }])
  await page.evaluateOnNewDocument((theme) => localStorage.setItem('vitepress-theme-appearance', theme), dark ? 'dark' : 'light')
  return { browser, page }
}

/** Open a page; with a demo, wait until each demo shows its PDF. */
export async function openPage(page, { url, demo }) {
  const response = await page.goto(DOCS + url, { waitUntil: 'networkidle0' })
  if (demo) {
    await page.waitForFunction(
      () => {
        const boxes = [...document.querySelectorAll('.live-demo, .stage .viewer')]
        const drawn = (box) =>
          [...box.querySelectorAll('.pdfpv-page canvas')].some((canvas) => canvas.width > 0) ||
          (!box.querySelector('.pdfpv') && [...box.querySelectorAll('img')].some((img) => img.complete && img.naturalWidth > 0))
        return boxes.length > 0 && boxes.every(drawn)
      },
      { timeout: 30_000 },
    )
  }
  await new Promise((resolve) => setTimeout(resolve, demo ? 600 : 150))
  return response
}

/** Run axe on the page. wcag: what fails the check; best: axe's "best practice" rules, for information. */
export async function axeCheck(page, url) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: AXE })
  const found = await page.evaluate(async (wcagTags) => {
    const rules = window.axe.getRules().filter((rule) => !rule.tags.includes('deprecated'))
    const isWcag = (rule) => rule.tags.some((tag) => wcagTags.includes(tag))
    const wcag = new Set(rules.filter(isWcag).map((rule) => rule.ruleId))
    const best = rules.filter((rule) => !isWcag(rule) && rule.tags.includes('best-practice')).map((rule) => rule.ruleId)
    const result = await window.axe.run(document, { runOnly: { type: 'rule', values: [...wcag, ...best] }, resultTypes: ['violations'] })
    return result.violations.map((v) => ({
      rule: v.id,
      wcag: wcag.has(v.id),
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((node) => ({
        target: node.target.join(' '),
        html: node.html.slice(0, 200),
        why: (node.failureSummary ?? '').split('\n').slice(1).join(' ').trim().slice(0, 300),
      })),
    }))
  }, WCAG)
  const accepted = (rule, node) =>
    ACCEPTED.some((a) => a.rule === rule && (!a.url || a.url.test(url)) && (!a.target || a.target.test(node.target)))
  const kept = found
    .map((v) => ({ ...v, nodes: v.nodes.filter((node) => !accepted(v.rule, node)) }))
    .filter((v) => v.nodes.length)
  return { wcag: kept.filter((v) => v.wcag), best: kept.filter((v) => !v.wcag) }
}

/**
 * The suites docslight and docsdark: every page in one theme, one check per page.
 * Everything found is also written to node_modules/.cache/vue-pdf-annotator-tests/docs-a11y-<theme>.json.
 */
export async function axeSuite({ dark }) {
  const theme = dark ? 'dark' : 'light'
  const { browser, page } = await openBrowser({ dark })
  const errors = []
  page.on('pageerror', (error) => errors.push(`${page.url()}: ${error.message}`))
  let failures = 0
  const check = (label, ok, extra = '') => {
    if (!ok) failures++
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`)
  }
  const report = []
  const descriptions = new Map()
  const unsized = {}
  for (const docsPage of docsPages()) {
    const response = await openPage(page, docsPage)
    const { wcag, best } = await axeCheck(page, docsPage.url)
    report.push({ url: docsPage.url, wcag, best })
    check(
      `${docsPage.url} (${theme}): no WCAG 2.2 A or AA problems`,
      wcag.length === 0,
      wcag.map((v) => `${v.rule} x${v.nodes.length}: ${v.nodes[0].target}`),
    )
    if (docsPage.name === '404') check('the 404 page answers 404', response.status() === 404, response.status())
    else descriptions.set(docsPage.url, await page.$eval('meta[name="description"]', (meta) => meta.content))
    // A picture without a size makes the page jump when it arrives
    const pictures = await page.$$eval('img', (images) => images.filter((img) => !(img.hasAttribute('width') && img.hasAttribute('height'))).map((img) => img.getAttribute('src')))
    if (pictures.length) unsized[docsPage.url] = pictures
  }
  writeFileSync(join(FIXTURES, `docs-a11y-${theme}.json`), JSON.stringify(report, null, 1))
  if (!dark) {
    const values = [...descriptions.values()]
    check('every page has its own description in its HTML', values.every(Boolean) && new Set(values).size === values.length, Object.fromEntries(descriptions))
    check('every picture has a width and height, so the page does not jump when it arrives', Object.keys(unsized).length === 0, unsized)
  }
  check(`no script errors on any page (${theme})`, errors.length === 0, errors)
  await browser.close()
  process.exit(failures ? 1 : 0)
}

/**
 * The suites docsbadge and docsbadgephone: the website on a host that puts its own badge in the
 * bottom-right corner of every page, as Netlify's free plan does ("Powered by Netlify": an iframe
 * with the id nl-badge-frame, on body). On every page, scrolled to the end, no link, button, field
 * or text stays under the badge. Without a badge, the full-screen demos reach as far down as before.
 */
export async function badgeSuite({ phone }) {
  const size = phone ? 'phone' : 'computer'
  const { browser, page } = await openBrowser({
    viewport: phone ? { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } : { width: 1280, height: 800 },
  })
  let failures = 0
  const check = (label, ok, extra = '') => {
    if (!ok) failures++
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`)
  }

  // A stand-in for the badge: the part of Netlify's that catches clicks, as measured on the live
  // site on 30 December 2026 (at most 186 x 52 pixels, 9 pixels from the right and 10 from the bottom).
  const addBadge = () =>
    page.evaluate(() => {
      const badge = document.createElement('iframe')
      badge.id = 'nl-badge-frame'
      badge.title = 'Powered by Netlify'
      badge.style.cssText = 'position: fixed; right: 9px; bottom: 10px; width: 186px; height: 52px; border: 0; z-index: 2147483645'
      document.body.appendChild(badge)
    })

  // Scroll the page, and every box that scrolls under the badge, to its end; then list what is under the badge.
  const underBadge = () =>
    page.evaluate(async () => {
      const badge = document.getElementById('nl-badge-frame')
      const area = badge.getBoundingClientRect()
      const overlaps = (el) => {
        const box = el.getBoundingClientRect()
        return box.left < area.right && box.right > area.left && box.top < area.bottom && box.bottom > area.top
      }
      window.scrollTo(0, document.documentElement.scrollHeight)
      for (const el of document.querySelectorAll('*')) {
        if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1 && overlaps(el)) el.scrollTop = el.scrollHeight
      }
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      badge.style.visibility = 'hidden'
      const found = new Set()
      const name = (text) => `"${text.trim().replace(/\s+/g, ' ').slice(0, 40)}"`
      for (let x = area.left + 1; x < area.right; x += 5) {
        for (let y = area.top + 1; y < area.bottom; y += 5) {
          const el = document.elementFromPoint(x, y)
          if (!el) continue
          const control = el.closest('a, button, input, textarea, select, [role="button"], [tabindex]:not([tabindex="-1"])')
          if (control) {
            found.add(`${control.tagName.toLowerCase()} ${name(control.getAttribute('aria-label') || control.getAttribute('placeholder') || control.textContent || '')}`)
            continue
          }
          // Text that shows there: its own element is what shows (text that a box cuts off only lies there)
          const text = document.caretRangeFromPoint(x, y)?.startContainer
          if (text?.nodeType !== Node.TEXT_NODE || !text.textContent.trim() || !text.parentElement.contains(el)) continue
          const range = document.createRange()
          range.selectNodeContents(text)
          if ([...range.getClientRects()].some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)) found.add(`text ${name(text.textContent)}`)
        }
      }
      badge.style.visibility = ''
      return [...found]
    })

  // How far above the bottom of the screen a full-screen demo ends, scrolled to its end.
  const demoGap = () =>
    page.evaluate(async () => {
      const main = document.querySelector('.demo-screen main')
      main.scrollTop = main.scrollHeight
      await new Promise((resolve) => requestAnimationFrame(resolve))
      return Math.round(innerHeight - main.lastElementChild.getBoundingClientRect().bottom)
    })

  for (const docsPage of docsPages()) {
    await openPage(page, docsPage)
    if (docsPage.url.startsWith('/demo/')) {
      const gap = await demoGap()
      check(`${docsPage.url} (${size}), no badge: the demo reaches 20 pixels from the bottom, as before`, gap === 20, gap)
    }
    await addBadge()
    const covered = await underBadge()
    check(`${docsPage.url} (${size}), with a badge: nothing stays under it`, covered.length === 0, covered)
  }
  await browser.close()
  process.exit(failures ? 1 : 0)
}
