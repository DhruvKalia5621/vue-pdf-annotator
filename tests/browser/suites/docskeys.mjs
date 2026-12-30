// The docs website with the keyboard only: the skip link, every Tab stop of the home page can be
// seen and shows its focus, Tab never gets stuck, search opens with Ctrl+K, and the zoom menu of
// the full viewer demo works with Enter, the arrows and Esc.
import { openBrowser, openPage } from '../support/docs.mjs'

const { browser, page } = await openBrowser()
let failures = 0
const check = (label, ok, extra = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`)
}
const wait = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms))

/** Open a page without animations, so that a focus ring is read at its end. */
async function open(url, demo) {
  await openPage(page, { url, demo })
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' })
  await page.evaluate(() => {
    window.__stops = []
    document.activeElement?.blur()
  })
}

/**
 * Press Tab, and note what got the focus: what it is, whether it can be seen, and how it, its
 * parent and its label look (a hidden radio button shows its focus on its label). How they look
 * without the focus is read at the next Tab (when it has moved on).
 */
const tab = async () => {
  await page.keyboard.press('Tab')
  return page.evaluate(() => {
    const look = (el) => {
      if (!el) return ''
      const s = getComputedStyle(el)
      return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.borderTopColor, s.borderBottomColor, s.backgroundColor, s.color, s.textDecorationLine].join('|')
    }
    const seen = (el) => {
      if (!el) return false
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return r.width >= 1 && r.height >= 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && s.visibility !== 'hidden' && Number(s.opacity) > 0
    }
    const stops = window.__stops
    const last = stops.at(-1)
    const looks = (el) => [look(el), look(el.parentElement), look(el.labels?.[0])]
    if (last && !last.after) last.after = looks(last.el)
    const el = document.activeElement
    if (!el || el === document.body) return null
    const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    const what = `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : ''} "${name}"`
    stops.push({
      el,
      what,
      visible: seen(el) || seen(el.closest('label')) || seen(el.parentElement),
      inViewer: !!el.closest('.pdfpv'),
      before: looks(el),
    })
    return { what, index: stops.length - 1, same: last?.el === el }
  })
}
/** Every Tab stop so far: does it show its focus? */
const rings = () =>
  page.evaluate(() =>
    window.__stops
      .filter((stop) => stop.after)
      .map((stop) => ({ what: stop.what, visible: stop.visible, inViewer: stop.inViewer, ring: stop.before.some((b, i) => b !== stop.after[i]) })),
  )

// ----- The home page: skip link -----
await open('/', true)
let stop = await tab()
const skip = await page.evaluate(() => {
  const el = document.activeElement
  const r = el.getBoundingClientRect()
  return { link: el.classList.contains('VPSkipLink'), text: el.textContent.trim(), visible: r.width > 1 && r.height > 1 && r.top >= 0 }
})
check('home: the first Tab reaches "Skip to content", and it shows', skip.link && skip.visible, skip)
await page.keyboard.press('Enter')
await wait(300)
check(
  'home: Enter on it moves the focus to the content',
  await page.evaluate(() => document.activeElement?.id === 'VPContent' || !!document.activeElement?.closest('#VPContent')),
  await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)),
)

// ----- The home page: every Tab stop, to the end -----
await open('/', true)
let stuck = null
let end = false
for (let i = 0; i < 400; i++) {
  stop = await tab()
  if (!stop) { end = true; break } // past the last stop: the focus leaves the page
  if (stop.same) { stuck = stop.what; break }
  if (stop.index > 0 && (await page.evaluate(() => window.__stops[0].el === document.activeElement))) { end = true; break }
}
const homeStops = await rings() // (each stop was read again at the next Tab, without the focus)
check('home: Tab goes through the whole page without getting stuck', end && !stuck, { stuck, stops: homeStops.length })
check('home: every Tab stop can be seen', homeStops.every((s) => s.visible), homeStops.filter((s) => !s.visible).map((s) => s.what))
check('home: every Tab stop shows that it has the focus', homeStops.every((s) => s.ring), homeStops.filter((s) => !s.ring).map((s) => s.what))
check('home: Tab reaches the viewer of the demo', homeStops.some((s) => s.inViewer), homeStops.length)

// ----- Search with the keyboard -----
await open('/', true)
await page.keyboard.down('Control')
await page.keyboard.press('k')
await page.keyboard.up('Control')
await wait(500)
const search = await page.evaluate(() => ({
  open: !!document.querySelector('.VPLocalSearchBox'),
  typing: document.activeElement?.tagName === 'INPUT' && !!document.activeElement.closest('.VPLocalSearchBox'),
}))
check('Ctrl+K opens the search box, ready to type', search.open && search.typing, search)
await page.keyboard.press('Escape')
await wait(300)
check('Esc closes the search box', !(await page.$('.VPLocalSearchBox')))

// ----- The full viewer demo: its zoom menu -----
await open('/demo/full-viewer', true)
let zoom = null
for (let i = 0; i < 80 && !zoom; i++) {
  await tab()
  zoom = await page.evaluate(() => (document.activeElement?.matches('.pdfpv-menu__button[aria-label^="Zoom level"]') ? document.activeElement.getAttribute('aria-label') : null))
}
check('full viewer demo: Tab reaches the zoom menu', !!zoom, zoom)
await page.keyboard.press('Enter')
await wait(200)
const first = await page.evaluate(() => ({
  list: !!document.querySelector('.pdfpv-menu__list[role="listbox"]'),
  option: document.activeElement?.getAttribute('role') === 'option' ? document.activeElement.textContent.trim() : null,
}))
check('full viewer demo: Enter opens the zoom menu, with the focus on an option', first.list && !!first.option, first)
await page.keyboard.press('ArrowDown')
await wait(100)
const next = await page.evaluate(() => (document.activeElement?.getAttribute('role') === 'option' ? document.activeElement.textContent.trim() : null))
check('full viewer demo: the down arrow goes to the next option', !!next && next !== first.option, { first: first.option, next })
await page.keyboard.press('Escape')
await wait(200)
const closed = await page.evaluate(() => ({
  list: !!document.querySelector('.pdfpv-menu__list[role="listbox"]'),
  back: !!document.activeElement?.matches('.pdfpv-menu__button[aria-label^="Zoom level"]'),
}))
check('full viewer demo: Esc closes it, and the focus goes back to its button', !closed.list && closed.back, closed)

await browser.close()
process.exit(failures ? 1 : 0)
