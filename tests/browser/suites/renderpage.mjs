// renderPage(): ONE page in a box of yours, with drawing, marks and menus. It has its own page
// and size: it never changes the annotator's current page or zoom, and they never move it.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASE, LOCKED_PDF, ROOT, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1300, height: 950 })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

/**
 * mount.html with its own pages taken away, and in the window: lib, mk(options) (an annotator
 * on sample.pdf), and makeBox(id, width, height) (an empty box of that size in a row).
 */
async function open() {
  const page = await browser.newPage()
  page.problems = []
  page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) page.problems.push(m.text()) })
  page.on('pageerror', (e) => page.problems.push(`[pageerror] ${e.message}`))
  await page.goto(`${BASE}/mount.html`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.pdfpv-page[data-page-number="1"] canvas')
  await page.evaluate(async () => {
    window.annotator.destroy()
    document.querySelector('#pages').remove()
    window.lib = await import(/* @vite-ignore */ `${window.__SRC}index.js`)
    window.mk = (options) => lib.createPdfAnnotator({ src: '/sample.pdf', user: { id: '7', name: 'Ana' }, ...options })
    const row = document.createElement('div')
    row.id = 'row'
    row.style.cssText = 'display: flex; gap: 16px; padding: 16px; align-items: flex-start'
    document.body.append(row)
    window.makeBox = (id, width = 420, height = 560) => {
      const box = document.createElement('div')
      box.id = id
      box.style.cssText = `width: ${width}px; height: ${height}px; border: 1px solid #999; flex: none`
      row.append(box)
      return box
    }
  })
  page.problems.length = 0
  return page
}
const drawn = (page, selector) => page.waitForFunction((s) => { const c = document.querySelector(`${s} .pdfpv-page canvas`); return c && c.width > 0 }, { timeout: 8000 }, selector).then(() => wait(300))
const rectOf = (page, selector) => page.$eval(selector, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom } })
const shownPages = (page, selector) => page.$$eval(`${selector} .pdfpv-page`, (l) => l.map((e) => Number(e.dataset.pageNumber)))
async function drag(page, x1, y1, x2, y2) { await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 8 }); await page.mouse.up(); await wait(350) }
const inside = (r, box, slack = 1) => r.x >= box.x - slack && r.y >= box.y - slack && r.right <= box.right + slack && r.bottom <= box.bottom + slack

// ===================== One page, fitted to the box =====================
{
  const page = await open()
  s = await page.evaluate(async () => {
    window.a = mk()
    makeBox('one')
    window.view = lib.renderPage(a, { container: document.querySelector('#one'), pageNumber: 3 })
    return { methods: Object.keys(view).sort(), type: typeof lib.renderPage }
  })
  check('renderPage() is exported and returns update() and unmount()', s.type === 'function' && JSON.stringify(s.methods) === '["unmount","update"]', s)
  await drawn(page, '#one')
  check('only that page is in the box, drawn on a canvas', JSON.stringify(await shownPages(page, '#one')) === '[3]')
  s = await page.$eval('#one .pdfpv-scroll', (e) => `${e.getAttribute('role')} "${e.getAttribute('aria-label')}"`)
  check('its scroll area is a region, "Document page" (a label needs a role that allows one)', s === 'region "Document page"', s)
  let box = await rectOf(page, '#one')
  let p = await rectOf(page, '#one .pdfpv-page')
  check("fit 'page' (the default): the whole page is inside the box", inside(p, box), { p, box })
  check('… as large as the box allows: it touches the top and bottom (less the padding)', box.h - p.h < 60 && box.h - p.h > 0, { p, box })
  check('… and sits in the middle', Math.abs((p.x + p.w / 2) - (box.x + box.w / 2)) < 12, { p, box })

  s = await page.evaluate(() => ({ current: a.state.currentPage, zoom: a.state.zoomMode, scale: a.state.scale }))
  const zoomBefore = s
  check("the annotator's current page is still 1", s.current === 1, s)

  // Its own page: update() changes it, the annotator does not
  await page.evaluate(() => { window.ev = []; a.on('page-change', (n) => ev.push(n)); a.on('zoom-change', (z) => ev.push(`zoom ${z?.mode ?? z}`)) })
  await page.evaluate(() => view.update({ pageNumber: 4 })); await drawn(page, '#one')
  s = { pages: await shownPages(page, '#one'), current: await page.evaluate(() => a.state.currentPage), ev: await page.evaluate(() => ev) }
  check('update({ pageNumber: 4 }): page 4; no page-change, the current page stays 1', JSON.stringify(s.pages) === '[4]' && s.current === 1 && s.ev.length === 0, s)
  await page.evaluate(() => a.goToPage(2)); await wait(400)
  check('annotator.goToPage(2) does not move it', JSON.stringify(await shownPages(page, '#one')) === '[4]')
  const w1 = (await rectOf(page, '#one .pdfpv-page')).w
  await page.evaluate(() => a.setZoom(2)); await wait(400)
  check("annotator.setZoom(2) does not change its size", Math.abs((await rectOf(page, '#one .pdfpv-page')).w - w1) < 1)
  await page.evaluate(() => a.setZoom('fit-width'))
  p = await rectOf(page, '#one .pdfpv-page')
  box = await rectOf(page, '#one')
  check("page 4 is wider than tall (A4 turned): fit 'page' makes it as wide as the box", p.w > p.h && box.w - p.w < 60 && inside(p, box), { p, box })

  // fit 'width' and a number, on a page taller than wide
  await page.evaluate(() => (document.querySelector('#one').style.height = '400px')) // shorter than the page at full width
  await page.evaluate(() => view.update({ pageNumber: 3, fit: 'width' })); await drawn(page, '#one')
  box = await rectOf(page, '#one')
  p = await rectOf(page, '#one .pdfpv-page')
  s = await page.$eval('#one .pdfpv-scroll', (e) => ({ sh: e.scrollHeight, ch: e.clientHeight }))
  check("fit 'width': as wide as the box (less the padding), and it scrolls inside the box", box.w - p.w < 60 && box.w - p.w > 0 && s.sh > s.ch + 50, { p, box, s })
  await page.evaluate(() => view.update({ fit: 1 })); await wait(500)
  const at1 = await rectOf(page, '#one .pdfpv-page')
  await page.evaluate(() => view.update({ fit: 1.5 })); await wait(500)
  const at15 = await rectOf(page, '#one .pdfpv-page')
  check('fit 1.5: one and a half times the size at fit 1', Math.abs(at15.w - at1.w * 1.5) < 3, { at1: at1.w, at15: at15.w })
  await page.evaluate(() => { view.update({ fit: 'page' }); document.querySelector('#one').style.height = '560px' }); await wait(500)

  // The box changes size: the page follows
  const before = (await rectOf(page, '#one .pdfpv-page')).h
  await page.evaluate(() => (document.querySelector('#one').style.height = '400px')); await wait(600)
  const after = await rectOf(page, '#one .pdfpv-page')
  check('a smaller box: the page fits again', after.h < before - 100 && inside(after, await rectOf(page, '#one')), { before, after: after.h })

  // Wrong numbers
  page.problems.length = 0
  await page.evaluate(() => view.update({ pageNumber: 99 })); await drawn(page, '#one')
  s = { pages: await shownPages(page, '#one'), warned: page.problems.filter((t) => t.includes('renderPage()')) }
  check('page 99 of 5: the last page, and a warning', JSON.stringify(s.pages) === '[5]' && s.warned.length === 1 && /99/.test(s.warned[0]), s)
  page.problems.length = 0
  await page.evaluate(() => view.update({ pageNumber: 0 })); await drawn(page, '#one')
  check('page 0: page 1, and a warning', JSON.stringify(await shownPages(page, '#one')) === '[1]' && page.problems.length === 1, page.problems)
  page.problems.length = 0
  s = await page.evaluate(() => { try { view.update({ pageNumber: 'three' }); return 'no error' } catch (e) { return `${e.name}: ${e.message}` } })
  check('a page number that is not a number: a clear TypeError, the page stays', /^TypeError: .*renderPage\(\).*pageNumber/.test(s) && JSON.stringify(await shownPages(page, '#one')) === '[1]', s)
  await page.evaluate(() => view.update({ fit: 'banana' })); await wait(300)
  check("fit 'banana': a warning, and 'page' is used", page.problems.length === 1 && /fit/.test(page.problems[0]) && inside(await rectOf(page, '#one .pdfpv-page'), await rectOf(page, '#one')), page.problems)
  page.problems.length = 0
  s = await page.evaluate(() => { try { lib.renderPage(a, { container: '#one', pageNumber: 1 }); return 'no error' } catch (e) { return `${e.name}: ${e.message}` } })
  check('a container given as text: a clear TypeError', /^TypeError: .*renderPage\(\).*document\.querySelector\('#one'\)/.test(s), s)
  s = await page.evaluate(() => { try { lib.renderPage(a, { container: document.querySelector('#one') }); return document.querySelectorAll('#one .pdfpv-pages').length } catch (e) { return `${e.name}: ${e.message}` } })
  await drawn(page, '#one')
  check('no pageNumber: page 1; a second renderPage() in the same box replaces the first', s === 1 && JSON.stringify(await shownPages(page, '#one')) === '[1]', s)
  page.problems.length = 0

  // A box with a width and no height: the page at that width, the box as tall as the page
  s = await page.evaluate(async () => {
    const free = makeBox('free', 300, 0)
    free.style.height = 'auto'
    lib.renderPage(a, { container: free, pageNumber: 2 })
    await new Promise((r) => setTimeout(r, 900))
    const box = free.getBoundingClientRect(), p = free.querySelector('.pdfpv-page')?.getBoundingClientRect()
    return p && { boxW: box.width, boxH: box.height, w: p.width, h: p.height }
  })
  check('a box with no height: the page at the box width, and the box as tall as the page', s && s.boxW - s.w < 60 && s.h > s.w && s.boxH - s.h > 0 && s.boxH - s.h < 60, s)
  check('… without a warning', page.problems.length === 0, page.problems)
  await page.evaluate(() => document.querySelector('#free').remove())

  // getAnnotationRect / scrollToAnnotation stay with the scrolling pages
  s = await page.evaluate(async () => {
    await a.addAnnotation({ id: 'far', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 } })
    return { rect: a.getAnnotationRect('far'), scrolled: await a.scrollToAnnotation('far', { select: false }) }
  })
  check('only renderPage() boxes: getAnnotationRect() is null and scrollToAnnotation() false', s.rect === null && s.scrolled === false, s)

  // unmount, destroy
  s = await page.evaluate(() => { const v = lib.renderPage(a, { container: document.querySelector('#one'), pageNumber: 2 }); v.unmount(); v.unmount(); return { left: document.querySelector('#one').children.length, alive: !a.isDestroyed() } })
  check('unmount(): the box is empty, the annotator stays; twice is fine', s.left === 0 && s.alive, s)
  s = await page.evaluate(async () => { lib.renderPage(a, { container: document.querySelector('#one'), pageNumber: 2 }); await new Promise((r) => setTimeout(r, 300)); a.destroy(); return document.querySelector('#one').children.length })
  check('annotator.destroy() unmounts it too', s === 0, s)
  check('no other warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== Drawing, the menu, two boxes, the scrolling pages =====================
{
  const page = await open()
  await page.evaluate(() => {
    window.a = mk()
    makeBox('left'); makeBox('right'); makeBox('all', 380, 560)
    window.left = lib.renderPage(a, { container: document.querySelector('#left'), pageNumber: 2 })
    window.right = lib.renderPage(a, { container: document.querySelector('#right'), pageNumber: 2 })
    window.all = lib.mountPages(a, { container: document.querySelector('#all') })
    window.ev = []; a.on('annotation-created', (x, m) => ev.push([x.type, x.pageNumber, m.source]))
  })
  await drawn(page, '#left'); await drawn(page, '#right'); await drawn(page, '#all')
  await page.evaluate(() => a.setTool('rectangle'))
  let p = await rectOf(page, '#left .pdfpv-page')
  await drag(page, p.x + p.w * 0.2, p.y + p.h * 0.3, p.x + p.w * 0.6, p.y + p.h * 0.4)
  s = await page.evaluate(() => ({ ev, id: a.state.annotations.at(-1)?.id }))
  check('drawing in the box: a rectangle on ITS page (2), made by the user', JSON.stringify(s.ev) === '[["rectangle",2,"user"]]', s)
  const id = s.id
  s = await page.evaluate((i) => ['#left', '#right', '#all'].map((b) => !!document.querySelector(`${b} [data-annotation-id="${i}"]`)), id)
  check('it shows in both boxes and in the scrolling pages', s.every(Boolean), s)

  // Select it in the left box: the menu there, not in the right one
  await page.evaluate(() => a.setTool('select'))
  await page.mouse.click(p.x + p.w * 0.4, p.y + p.h * 0.35); await wait(400)
  const menus = () => page.evaluate(() => ({ left: document.querySelectorAll('#left .pdfpv-selmenu').length, right: document.querySelectorAll('#right .pdfpv-selmenu').length, all: document.querySelectorAll('#all .pdfpv-selmenu').length }))
  s = { sel: await page.evaluate(() => a.state.selectedId), menus: await menus() }
  check('clicked in the left box: selected; its menu only there', s.sel === id && s.menus.left === 1 && s.menus.right === 0 && s.menus.all === 0, s)
  const m = await rectOf(page, '#left .pdfpv-selmenu')
  check('… next to it, inside the box', inside(m, await rectOf(page, '#left')) && /Color/.test(await page.$eval('#left .pdfpv-selmenu', (e) => e.textContent)), m)
  const q = await rectOf(page, '#right .pdfpv-page')
  await page.mouse.click(q.x + q.w * 0.4, q.y + q.h * 0.35); await wait(400)
  s = await menus()
  check('clicked in the right box: the menu moves there', s.left === 0 && s.right === 1 && s.all === 0, s)
  await page.evaluate(() => { a.selectAnnotation(null); a.selectAnnotation(a.state.annotations.at(-1).id) }); await wait(400)
  s = await menus()
  check('selected by code: one menu, in the box clicked last', s.left + s.right + s.all === 1 && s.right === 1, s)

  // Delete with the keyboard in the box
  await page.mouse.click(q.x + q.w * 0.4, q.y + q.h * 0.35); await wait(300)
  await page.keyboard.press('Delete'); await wait(300)
  check('Delete in the box deletes it', await page.evaluate((i) => !a.getAnnotation(i), id))
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await wait(300)
  check('Ctrl+Z in the box brings it back', await page.evaluate((i) => !!a.getAnnotation(i), id))

  // A selected mark on another page: no menu in the boxes (they show page 2)
  await page.evaluate(async () => { await a.addAnnotation({ id: 'p1', type: 'ellipse', pageNumber: 1, geometry: { x: 0.2, y: 0.2, width: 0.2, height: 0.1 } }); a.selectAnnotation('p1') }); await wait(400)
  s = await menus()
  check('a mark on page 1 selected: no menu in the page 2 boxes; the scrolling pages show it', s.left === 0 && s.right === 0 && s.all === 1, s)
  await page.evaluate(() => a.selectAnnotation(null)); await wait(200)

  // The scrolling pages keep their own page and zoom
  await page.evaluate(() => a.goToPage(4)); await wait(500)
  s = { left: await shownPages(page, '#left'), current: await page.evaluate(() => a.state.currentPage), rect: await page.evaluate(() => a.getAnnotationRect('p1')) }
  check('goToPage(4) moves the scrolling pages only; getAnnotationRect() uses them', JSON.stringify(s.left) === '[2]' && s.current === 4 && s.rect !== null, s)

  // Select text in a box
  await page.evaluate(() => a.setTool('text-select'))
  await page.waitForSelector('#left .pdfpv-text-layer span'); await wait(300)
  const span = await page.evaluate(() => { const e = [...document.querySelectorAll('#left .pdfpv-text-layer span')].filter((x) => x.textContent.trim().length > 6)[1]; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
  await drag(page, span.x + 2, span.y + span.h / 2, span.x + span.w * 0.8, span.y + span.h / 2)
  s = await page.evaluate(() => ({ left: document.querySelectorAll('#left [data-text-action]').length, right: document.querySelectorAll('#right [data-text-action]').length }))
  check('words picked in the left box: the text menu there', s.left === 4 && s.right === 0, s)
  await page.click('#left [data-text-action="highlight"]'); await wait(400)
  s = await page.evaluate(() => { const x = a.state.annotations.at(-1); return { type: x?.type, page: x?.pageNumber } })
  check('Highlight: a highlight on page 2', s.type === 'highlight' && s.page === 2, s)
  await page.evaluate(() => a.setTool('select'))

  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== A comment being typed when the page changes =====================
{
  const page = await open()
  await page.evaluate(() => { window.a = mk(); makeBox('one'); window.view = lib.renderPage(a, { container: document.querySelector('#one'), pageNumber: 2, commentAfterDraw: true, keepTool: false }) })
  await drawn(page, '#one')
  await page.evaluate(() => a.setTool('rectangle'))
  const p = await rectOf(page, '#one .pdfpv-page')
  await drag(page, p.x + p.w * 0.2, p.y + p.h * 0.5, p.x + p.w * 0.6, p.y + p.h * 0.6)
  s = await page.evaluate(() => ({ box: !!document.querySelector('#one .pdfpv-note'), tool: a.state.activeTool }))
  check('options like commentAfterDraw and keepTool work: the comment box opens, back to Select', s.box && s.tool === 'select', s)
  await page.keyboard.type('Check this')
  await page.evaluate(() => view.update({ pageNumber: 3 })); await drawn(page, '#one')
  s = await page.evaluate(() => ({ replies: a.state.annotations.at(-1)?.replies.map((r) => r.text), box: !!document.querySelector('#one .pdfpv-note'), pages: [...document.querySelectorAll('#one .pdfpv-page')].map((e) => e.dataset.pageNumber) }))
  check('another page while typing: the comment is saved first, the box closes', JSON.stringify(s.replies) === '["Check this"]' && !s.box && JSON.stringify(s.pages) === '["3"]', s)
  await page.evaluate(() => view.update({ theme: 'dark' })); await wait(200)
  check("update({ theme: 'dark' })", await page.$eval('#one .pdfpv-pages', (e) => e.getAttribute('data-theme')) === 'dark')
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== Rotated pages, errors, passwords =====================
{
  const page = await open()
  const sample = readFileSync(join(ROOT, 'public', 'sample.pdf'), 'latin1')
  const rotated = [...Buffer.from(sample.replace(/\/Type\s*\/Page(?!s)/g, (t) => `${t} /Rotate 90`), 'latin1')]
  await page.evaluate((bytes) => { window.a = mk({ src: new Uint8Array(bytes) }); makeBox('one', 520, 420); window.view = lib.renderPage(a, { container: document.querySelector('#one'), pageNumber: 2 }) }, rotated)
  await drawn(page, '#one')
  let p = await rectOf(page, '#one .pdfpv-page')
  check('a page turned sideways: wider than tall, and it fits', p.w > p.h && inside(p, await rectOf(page, '#one')), p)
  await page.evaluate(() => a.setTool('rectangle'))
  await drag(page, p.x + p.w * 0.2, p.y + p.h * 0.3, p.x + p.w * 0.5, p.y + p.h * 0.5)
  s = await page.evaluate(() => { const x = a.state.annotations.at(-1); const el = document.querySelector(`#one [data-annotation-id="${x.id}"]`).getBoundingClientRect(); return { page: x.pageNumber, el: { x: el.x, y: el.y } } })
  check('drawing on it: on page 2, where the mouse was', s.page === 2 && Math.abs(s.el.x - (p.x + p.w * 0.2)) < 6 && Math.abs(s.el.y - (p.y + p.h * 0.3)) < 6, { s, p })

  await page.evaluate(() => { window.b = mk({ src: '/does-not-exist.pdf' }); makeBox('missing', 300, 200); lib.renderPage(b, { container: document.querySelector('#missing') }) }); await wait(1200)
  check('a missing file: the error in the box', /could not be found/.test(await page.$eval('#missing', (e) => e.textContent)))
  const locked = [...readFileSync(LOCKED_PDF)]
  await page.evaluate((bytes) => { window.c = mk({ src: new Uint8Array(bytes) }); makeBox('locked', 320, 300); lib.renderPage(c, { container: document.querySelector('#locked') }) }, locked); await wait(1200)
  check('a protected PDF: the password box in the box', !!(await page.$('#locked .pdfpv__status input[type="password"]')))
  page.problems = page.problems.filter((t) => !/could not be found|Warning:|password/i.test(t))
  check('no other warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
