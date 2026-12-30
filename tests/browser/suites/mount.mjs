// mountPages(): the pages in a plain div, without a Vue template.
import { readFileSync } from 'node:fs'
import { BASE, FILES, LOCKED_PDF, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1200, height: 900 })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

/** A fresh mount.html. `page.problems` collects warnings and errors. */
async function open() {
  const page = await browser.newPage()
  page.problems = []
  page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) page.problems.push(m.text()) })
  page.on('pageerror', (e) => page.problems.push(`[pageerror] ${e.message}`))
  await page.goto(`${BASE}/mount.html`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('.pdfpv-page[data-page-number="1"] canvas')
  await wait(500)
  return page
}
/**
 * A fresh page with an empty #pages (600px), and in the window: lib, div, mk(options) (a loaded
 * instance) and later(ms).
 */
async function empty(height = '600px') {
  const page = await open()
  await page.evaluate(async (h) => {
    window.annotator.destroy()
    window.lib = await import(/* @vite-ignore */ `${window.__SRC}index.js`)
    window.div = document.querySelector('#pages')
    div.style.height = h
    window.later = (ms) => new Promise((r) => setTimeout(r, ms))
    window.mk = (options) => lib.createPdfAnnotator({ src: '/sample.pdf', ...options })
    window.box = (id, more) => ({ id, type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.3, height: 0.1 }, ...more })
  }, height)
  page.problems.length = 0
  return page
}
const shown = (page) => page.waitForSelector('#pages .pdfpv-page canvas').then(() => wait(400))
const pageBox = (page) => page.$eval('.pdfpv-page[data-page-number="1"]', (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
async function drag(page, x1, y1, x2, y2) { await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 6 }); await page.mouse.up(); await wait(200) }

// ===================== The demo page =====================
{
  const page = await open()
  check('all pages are in the div, on canvases', (await page.$$eval('#pages .pdfpv-page', (l) => l.length)) === 5 && (await page.$$('#pages canvas')).length > 0)
  check('fit width: measured', await page.evaluate(() => annotator.state.zoomMode === 'fit-width' && annotator.state.scale > 1.2), await page.evaluate(() => annotator.state.scale))
  await page.click('[data-do="next"]'); await wait(400)
  check('nextPage() scrolls', (await page.$eval('.pdfpv-scroll', (e) => e.scrollTop)) > 300 && (await page.$eval('#where', (e) => e.textContent)) === '2 / 5')
  await page.$eval('.pdfpv-scroll', (e) => (e.scrollTop = 0)); await wait(400)
  check('scrolling by hand changes the current page', (await page.evaluate(() => annotator.state.currentPage)) === 1)
  const before = (await pageBox(page)).w
  await page.evaluate(() => annotator.setZoom(1)); await wait(400)
  check('setZoom(1) makes the pages smaller', (await pageBox(page)).w < before)
  await page.evaluate(() => { window.ev = []; annotator.on('annotation-created', (a, m) => ev.push([a.type, m.source, a.author?.name])) })
  await page.click('[data-tool="rectangle"]')
  const b = await pageBox(page)
  await drag(page, b.x + 60, b.y + 250, b.x + 200, b.y + 330)
  check('drawing: source user, author filled in', JSON.stringify(await page.evaluate(() => ev)) === '[["rectangle","user","Ana"]]', await page.evaluate(() => ev))
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control'); await wait(100)
  check('Ctrl+Z works in the pages', (await page.evaluate(() => annotator.state.annotations.length)) === 0)
  await page.click('[data-tool="text-select"]'); await page.waitForSelector('.pdfpv-text-layer span'); await wait(300)
  const w = await page.evaluate(() => { const r = [...document.querySelectorAll('.pdfpv-text-layer span')].find((e) => e.textContent.startsWith('Placeholder') && !e.children.length).getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width } })
  await drag(page, w.x + 2, w.y, w.x + w.w * 0.6, w.y)
  check('real words: our menu appears', (await page.$eval('.pdfpv-selmenu', (e) => e.innerText)).includes('Strikeout'))
  await page.evaluate(() => [...document.querySelectorAll('.pdfpv-selmenu button')].find((e) => e.textContent.includes('Highlight')).click()); await wait(200)
  check('real words: highlighted', (await page.evaluate(() => annotator.state.annotations[0]?.content.quote ?? '')).startsWith('laceholder') || (await page.evaluate(() => annotator.state.annotations[0]?.content.quote ?? '')).startsWith('Placeholder'), await page.evaluate(() => annotator.state.annotations))
  check('no warnings or errors', !page.problems.length, page.problems)
  await page.close()
}

// ===================== Wrong arguments =====================
{
  const page = await empty()
  const errors = await page.evaluate(() => {
    const a = mk({ src: '' }), gone = mk({ src: '' }); gone.destroy()
    const tries = {
      'no options': () => lib.mountPages(a),
      'null container': () => lib.mountPages(a, { container: null }),
      'a selector': () => lib.mountPages(a, { container: '#pages' }),
      'a text node': () => lib.mountPages(a, { container: document.createTextNode('x') }),
      'no annotator': () => lib.mountPages(null, { container: div }),
      'a fake annotator': () => lib.mountPages({}, { container: div }),
      'a destroyed annotator': () => lib.mountPages(gone, { container: div }),
      'a wrong part': () => lib.mountPages(a, { container: div, parts: { loading: 5 } }),
    }
    return Object.fromEntries(Object.entries(tries).map(([name, run]) => { try { run(); return [name, ''] } catch (e) { return [name, e.message] } }))
  })
  const expected = {
    'no options': /container/, 'null container': /container element, but got null.*exist/, 'a selector': /querySelector\('#pages'\)/, 'a text node': /container element/,
    'no annotator': /createPdfAnnotator/, 'a fake annotator': /createPdfAnnotator/, 'a destroyed annotator': /destroyed/, 'a wrong part': /loading/,
  }
  for (const [name, pattern] of Object.entries(expected)) check(`refused: ${name}`, pattern.test(errors[name]) && errors[name].startsWith('[vue-pdf-annotator] mountPages()'), errors[name])
  check('a refused call leaves the div empty', (await page.evaluate(() => div.childNodes.length)) === 0)
  page.problems.length = 0
  await page.evaluate(() => lib.mountPages(mk({ src: '' }), { container: div, parts: { selectionMenus: 'x' }, colour: 'red' }))
  check('a misspelled part or option warns', page.problems.some((t) => t.includes('selectionMenus')) && page.problems.some((t) => t.includes('colour')), page.problems)
  await page.close()
}

// ===================== The height of the div, the styles =====================
{
  let page = await empty('auto')
  await page.evaluate(() => { lib.mountPages(mk(), { container: div }) }); await shown(page)
  check('no height: works, all pages below each other', (await page.evaluate(() => div.offsetHeight)) > 3000)
  check('no height: one warning', page.problems.length === 1 && /height/.test(page.problems[0]), page.problems)
  await page.close()

  page = await empty()
  await page.evaluate(() => { div.style.display = 'none'; window.a = mk(); lib.mountPages(a, { container: div }) }); await wait(900)
  await page.evaluate(() => (div.style.display = '')); await shown(page)
  check('hidden at first: fits when it is shown, no warning', (await page.evaluate(() => a.state.scale)) > 1.2 && !page.problems.length, page.problems)
  await page.close()

  page = await empty('auto')
  await page.evaluate(() => { document.body.style.cssText = 'margin:0;display:flex;flex-direction:column;height:100vh'; div.style.cssText = 'flex:1;min-height:0;height:auto'; lib.mountPages(mk(), { container: div }) }); await shown(page)
  check('a height from a flex layout is fine', (await page.evaluate(() => div.offsetHeight)) < 900 && !page.problems.length, page.problems)
  await page.close()

  page = await empty()
  await page.evaluate(() => { document.querySelectorAll('style, link[rel=stylesheet]').forEach((s) => s.textContent.includes('--pdfpv-bg') && s.remove()); lib.mountPages(mk(), { container: div }) }); await wait(800)
  check('style.css missing: a warning', page.problems.some((t) => t.includes('style.css')), page.problems)
  await page.close()
}

// ===================== Cleaning up =====================
{
  let page = await empty()
  const typeText = async (y) => { await page.evaluate(() => a.setTool('text')); await wait(100); const b = await pageBox(page); await page.mouse.click(b.x + 200, b.y + y); await wait(250); await page.keyboard.type('half') }
  await page.evaluate(() => { div.innerHTML = '<p id="mine">mine</p>'; window.a = mk({ annotations: [box('one')] }); window.m = lib.mountPages(a, { container: div }) }); await shown(page)
  check('what was in the div stays', Boolean(await page.$('#mine')))
  await typeText(300)
  let r = await page.evaluate(async () => { m.unmount(); m.unmount(); m.update({ theme: 'dark' }); await later(100); return [div.innerHTML, a.isDestroyed(), a.state.totalPages, a.state.annotations.length, a.state.annotations.at(-1).content?.text] })
  check('unmount(): only our part goes; annotator, PDF and typed text stay', r[0] === '<p id="mine">mine</p>' && r[1] === false && r[2] === 5 && r[3] === 2 && r[4] === 'half', r)
  await page.evaluate(() => { window.m = lib.mountPages(a, { container: div }) }); await shown(page)
  check('mounted again: the pages and annotations are back', (await page.$$('[data-annotation-id]')).length >= 1)
  await typeText(500)
  r = await page.evaluate(async () => { window.ev = []; a.on('annotation-created', (x) => ev.push(x.content.text)); a.destroy(); await later(100); return [div.innerHTML, ev, a.isDestroyed()] })
  check('destroy(): unmounts first, so typed text is saved', r[0] === '<p id="mine">mine</p>' && r[1][0] === 'half' && r[2], r)
  r = await page.evaluate(() => { const b = mk({ src: '' }); lib.mountPages(b, { container: div }); b.on('annotation-created', () => b.destroy()); let n = 0; const c = mk({ src: '' }); lib.mountPages(c, { container: div }).unmount(); c.destroy(); c.destroy(); b.destroy(); return [div.innerHTML, n] })
  check('destroy() after unmount(), and twice', r[0] === '<p id="mine">mine</p>', r)
  check('cleaning up: no warnings or errors', !page.problems.length, page.problems)
  await page.close()

  page = await empty()
  await page.evaluate(() => { window.a = mk(); window.m1 = lib.mountPages(a, { container: div }) }); await shown(page)
  await page.evaluate(() => { window.m2 = lib.mountPages(a, { container: div }) }); await shown(page)
  check('mounting twice in one div: the new one replaces the old one', (await page.$$('#pages .pdfpv-pages')).length === 1)
  await page.evaluate(() => m1.unmount()); await wait(100)
  check('unmounting the old one does nothing', (await page.$$('#pages .pdfpv-pages')).length === 1)
  check('and goToPage() scrolls', await page.evaluate(async () => { a.goToPage(3); await later(400); return document.querySelector('.pdfpv-scroll').scrollTop > 500 }))
  await page.evaluate(() => { window.b = mk({ src: '/sample.pdf' }); lib.mountPages(b, { container: div }) }); await shown(page)
  r = await page.evaluate(async () => { a.destroy(); await later(100); return document.querySelectorAll('#pages .pdfpv-page').length })
  check('another annotator in the same div; destroying the first leaves it alone', r === 5, r)
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'two'; d.style.height = '250px'; document.body.append(d); window.c = mk({ annotations: [box('x')] }); lib.mountPages(c, { container: d }) })
  await page.waitForSelector('#two canvas'); await wait(300)
  r = await page.evaluate(async () => { c.goToPage(2); await later(300); return [b.state.currentPage, c.state.currentPage, document.querySelectorAll('#pages [data-annotation-id]').length] })
  check('two PDFs on one page do not mix', r[0] === 1 && r[1] === 2 && r[2] === 0, r)
  check('mounting twice: no warnings or errors', !page.problems.length, page.problems)
  await page.close()

  page = await empty()
  r = await page.evaluate(async () => {
    const vue = await import(/* @vite-ignore */ performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/vue\.js/.test(n)))
    const own = mk(), app = vue.createApp({ render: () => vue.h('i'), mounted() { lib.mountPages(own, { container: div }) } })
    app.mount(document.createElement('div')); await later(50)
    const during = div.childNodes.length; app.unmount(); return [during, div.childNodes.length, own.isDestroyed()]
  })
  check('mounted inside a Vue component: goes away with it', r[0] === 1 && r[1] === 0 && r[2] === false, r)
  await page.close()
}

// ===================== update() =====================
{
  const page = await empty()
  await page.evaluate(() => { window.a = mk({ annotations: [box('one')] }); window.m = lib.mountPages(a, { container: div, theme: 'amber', colors: ['#123456'] }) }); await shown(page)
  const theme = () => page.$eval('#pages .pdfpv-pages', (e) => e.dataset.theme)
  check('theme', (await theme()) === 'amber')
  await page.evaluate(() => { a.goToPage(3) }); await wait(400)
  await page.evaluate(() => m.update({ theme: 'dark' })); await wait(200)
  check('update({ theme }) keeps the place', (await theme()) === 'dark' && (await page.$eval('.pdfpv-scroll', (e) => e.scrollTop)) > 500)
  await page.evaluate(() => { a.goToPage(1); a.selectAnnotation('one') }); await wait(400)
  check('our menu shows', Boolean(await page.$('.pdfpv-selmenu')))
  await page.evaluate(() => m.update({ selectionMenu: false })); await wait(200)
  check('update({ selectionMenu: false }) hides it', !(await page.$('.pdfpv-selmenu')))
  await page.evaluate(() => m.update({ selectionMenu: true, parts: { selectionMenu: 'Hello' } })); await wait(900)
  check('update({ parts }) puts a part in', (await page.$eval('.pdfpv-selmenu', (e) => e.innerText)) === 'Hello')
  await page.evaluate(() => m.update({ parts: { selectionMenu: null } })); await wait(900)
  check('null: our own again', (await page.$eval('.pdfpv-selmenu', (e) => e.innerText)).includes('Delete'))
  check('update(): no warnings or errors', !page.problems.length, page.problems)
  await page.evaluate(() => m.update({ container: document.body })); await wait(50)
  check('update({ container }) is refused with a warning', page.problems.some((t) => t.includes('container')) && (await page.$$('#pages .pdfpv-pages')).length === 1, page.problems)
  await page.close()
}

// ===================== parts =====================
{
  let page = await empty()
  await page.evaluate(() => { window.a = mk({ src: '' }); window.m = lib.mountPages(a, { container: div, parts: { empty: '<b>Choose</b> a file', loading: 'One moment', error: (b, { message }) => { b.textContent = `Sorry: ${message}` } } }) })
  await wait(150)
  check('empty: a text, never HTML', (await page.$eval('.pdfpv__status', (e) => e.innerText)) === '<b>Choose</b> a file' && !(await page.$('.pdfpv__status b')))
  const during = await page.evaluate(async () => { const loading = a.load('/sample.pdf'); await later(0); const t = document.querySelector('.pdfpv__status')?.innerText; await loading; return t })
  check('loading: a text', during === 'One moment', during)
  await page.evaluate(() => a.load('/nothing-here.pdf')); await wait(300)
  check('error: a function', (await page.$eval('.pdfpv__status', (e) => e.innerText)).startsWith('Sorry: '))
  await page.close()

  // ----- An empty text: nothing there, and ours does not come back -----
  page = await empty()
  await page.evaluate(() => { window.a = mk({ src: '' }); window.m = lib.mountPages(a, { container: div, parts: { empty: '' } }) })
  await wait(150)
  const status = await page.$eval('.pdfpv__status', (e) => e.innerText)
  check("empty: '' shows no message", status.trim() === '', status)
  await page.evaluate(() => { m.unmount(); a.destroy(); window.a = mk({ annotations: [box('one')] }); lib.mountPages(a, { container: div, parts: { selectionMenu: '' } }) }); await shown(page)
  await page.evaluate(() => a.selectAnnotation('one')); await wait(300)
  check("selectionMenu: '' shows no menu", !(await page.$('.pdfpv-selmenu')) && (await page.evaluate(() => a.state.selectedId)) === 'one', await page.evaluate(() => a.state.selectedId))
  check("empty texts: no warnings or errors", !page.problems.length, page.problems)
  await page.close()

  // ----- Password -----
  page = await empty()
  const bytes = [...readFileSync(LOCKED_PDF)]
  await page.evaluate((data) => {
    window.log = []
    window.a = mk({ src: new Uint8Array(data) })
    lib.mountPages(a, {
      container: div,
      parts: {
        passwordPrompt(b, { incorrect, submit, cancel }) {
          log.push(incorrect); b.innerHTML = '<input id="pw"><button id="ok">OK</button><button id="no">No</button>'
          b.querySelector('#ok').onclick = () => submit(b.querySelector('#pw').value); b.querySelector('#no').onclick = cancel
        },
        error(b, { passwordCancelled, retryPassword }) { b.innerHTML = '<button id="again">Again</button>'; b.firstChild.hidden = !passwordCancelled; b.firstChild.onclick = retryPassword },
      },
    })
  }, bytes)
  await page.waitForSelector('#pw'); await page.click('#no'); await page.waitForSelector('#again'); await page.click('#again')
  await page.waitForSelector('#pw'); await page.type('#pw', 'nope'); await page.click('#ok'); await page.waitForFunction(() => log.includes(true))
  await page.type('#pw', 'secret'); await page.click('#ok')
  check('passwordPrompt and error: cancel, again, wrong, right', Boolean(await page.waitForSelector('#pages canvas', { timeout: 8000 }).catch(() => null)), await page.evaluate(() => log))
  await page.close()

  // ----- Without parts: our own password box -----
  page = await empty()
  await page.evaluate((data) => { window.a = mk({ src: new Uint8Array(data) }); lib.mountPages(a, { container: div }) }, bytes)
  await page.waitForSelector('#pages input[type=password]'); await page.type('#pages input[type=password]', 'secret'); await page.keyboard.press('Enter')
  check('our own password box works', Boolean(await page.waitForSelector('#pages canvas', { timeout: 8000 }).catch(() => null)))
  await page.close()

  // ----- The menu of an annotation: a function -----
  page = await empty()
  await page.evaluate(() => {
    window.log = []
    window.a = mk({ annotations: [box('one'), box('two', { geometry: { x: 0.5, y: 0.1, width: 0.3, height: 0.1 } })] })
    window.ev = []; a.on('annotation-deleted', (id, m) => ev.push([id, m.source]))
    window.m = lib.mountPages(a, { container: div, parts: { selectionMenu(b, { annotation, remove, update }) {
      log.push(`open ${annotation.id}`)
      const button = (text, fn) => { const e = document.createElement('button'); e.textContent = text; e.onclick = fn; b.append(e) }
      button('Remove it', remove); button('Green', () => update({ appearance: { strokeColor: '#16a34a' } }))
      return { cleanup: () => log.push(`close ${annotation.id}`) }
    } } })
  }); await shown(page)
  await page.evaluate(() => a.selectAnnotation('one')); await page.waitForSelector('.pdfpv-selmenu button'); await wait(200)
  await page.evaluate(() => a.selectAnnotation('two')); await wait(300)
  check('a function: emptied and called again for another annotation', JSON.stringify(await page.evaluate(() => log)) === '["open one","close one","open two"]' && (await page.$$('.pdfpv-selmenu button')).length === 2, await page.evaluate(() => log))
  await page.$eval('.pdfpv-scroll', (e) => (e.scrollTop = 20)); await wait(300)
  check('scrolling does not call it again', (await page.evaluate(() => log.length)) === 3, await page.evaluate(() => log))
  const click = (text) => page.evaluate((t) => [...document.querySelectorAll('#pages button')].find((b) => b.textContent.includes(t)).click(), text)
  await click('Green'); await wait(250)
  check('update() changes it and the function gets the new data', (await page.evaluate(() => a.getAnnotation('two').appearance.strokeColor)) === '#16a34a' && (await page.evaluate(() => log.length)) === 5, await page.evaluate(() => log))
  await click('Remove it'); await wait(250)
  check('remove() is the user, and cleanup runs', JSON.stringify(await page.evaluate(() => ev)) === '[["two","user"]]' && (await page.evaluate(() => log.at(-1))) === 'close two', await page.evaluate(() => [ev, log]))
  check('function part: no warnings or errors', !page.problems.length, page.problems)
  await page.evaluate(() => { log.length = 0; a.selectAnnotation('one') }); await wait(300)
  await page.evaluate(() => m.unmount())
  check('unmount() runs cleanup', JSON.stringify(await page.evaluate(() => log)) === '["open one","close one"]', await page.evaluate(() => log))
  await page.close()

  // ----- A function with update(): keeps what the user is typing -----
  page = await empty()
  await page.evaluate(() => {
    window.log = []; window.a = mk({ annotations: [box('one'), box('two', { geometry: { x: 0.5, y: 0.1, width: 0.3, height: 0.1 } })] })
    window.m = lib.mountPages(a, { container: div, parts: { selectionPopover(b, data) {
      b.innerHTML = '<div style="background:#fff;padding:8px"><input id="note"><span id="type"></span></div>'
      const show = (d) => { b.querySelector('#type').textContent = `${d.annotation.id} ${d.annotation.appearance.strokeColor} ${d.placement}` }
      show(data); return { update: (d) => { log.push('update'); show(d) } }
    } } })
  }); await shown(page)
  await page.evaluate(() => a.selectAnnotation('one')); await page.waitForSelector('#note'); await page.type('#note', 'my text')
  await page.evaluate(() => a.updateAnnotation('one', { appearance: { strokeColor: '#16a34a' } })); await wait(250)
  check('update(): the input keeps its text, the data is new', (await page.$eval('#note', (e) => e.value)) === 'my text' && (await page.$eval('#type', (e) => e.textContent)).includes('one #16a34a'), await page.$eval('#type', (e) => e.textContent))
  check('selectionPopover replaces our whole menu', !(await page.$('.pdfpv-selmenu')))
  await page.keyboard.press('Backspace'); await wait(100)
  check('Backspace in the input deletes no annotation', (await page.evaluate(() => a.state.annotations.length)) === 2)
  await page.close()

  // ----- Other frameworks (React) put their own elements in the box and may remove them a moment after cleanup() -----
  page = await empty()
  let seen = await (async () => {
    await page.evaluate(() => {
      window.boxes = []; window.left = []
      window.a = mk({ annotations: [box('one'), box('two', { geometry: { x: 0.5, y: 0.1, width: 0.3, height: 0.1 } })] })
      lib.mountPages(a, { container: div, parts: { selectionMenu(b, { annotation }) {
        const own = document.createElement('i'); own.textContent = annotation.id; b.append(own); boxes.push(b)
        return { cleanup: () => setTimeout(() => left.push(own.parentNode === b)) }
      } } })
    }); await shown(page)
    await page.evaluate(() => a.selectAnnotation('one')); await wait(300)
    await page.evaluate(() => a.selectAnnotation('two')); await wait(300)
    const text = await page.$eval('.pdfpv-selmenu', (e) => e.innerText)
    await page.evaluate(() => a.deleteAnnotation('two')); await wait(300)
    return page.evaluate((t) => ({ t, left, fresh: boxes.length === 2 && boxes[0] !== boxes[1] }), text)
  })()
  check('we never take elements out of the box; a new call gets a new box', seen.t === 'two' && seen.fresh && JSON.stringify(seen.left) === '[true,true]', seen)
  await page.close()

  // ----- A Vue component -----
  page = await empty()
  await page.evaluate(async () => {
    const vue = await import(/* @vite-ignore */ performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/vue\.js/.test(n)))
    window.log = []; window.a = mk({ annotations: [box('one')] })
    const Menu = {
      props: ['annotation', 'update', 'remove'],
      setup(props) {
        const typed = vue.ref(''), annotator = lib.useAnnotator()
        vue.onUnmounted(() => log.push('gone'))
        return () => [vue.h('input', { id: 'typed', value: typed.value, onInput: (e) => (typed.value = e.target.value) }), vue.h('button', { id: 'green', onClick: () => props.update({ appearance: { strokeColor: '#16a34a' } }) }, `${props.annotation.appearance.strokeColor} ${annotator.state.totalPages}`)]
      },
    }
    window.m = lib.mountPages(a, { container: div, parts: { selectionMenu: Menu, empty: { template: '' , render: () => 'nothing' } } })
  }); await shown(page)
  await page.evaluate(() => a.selectAnnotation('one')); await page.waitForSelector('#green'); await page.type('#typed', 'abc')
  await page.click('#green'); await wait(250)
  check('a Vue component: gets props, updates by itself, can use useAnnotator()', (await page.$eval('#green', (e) => e.textContent)) === '#16a34a 5' && (await page.$eval('#typed', (e) => e.value)) === 'abc', await page.$eval('#green', (e) => e.textContent))
  await page.evaluate(() => a.selectAnnotation(null)); await wait(200)
  check('a Vue component: removed with the menu', (await page.evaluate(() => log[0])) === 'gone')
  check('a Vue component: no warnings about props it does not use', !page.problems.length, page.problems)
  await page.close()

  // ----- The two text menus -----
  page = await empty()
  await page.evaluate(() => {
    window.a = mk(); const add = (b, t, fn) => { const e = document.createElement('button'); e.textContent = t; e.onclick = fn; b.append(e) }
    lib.mountPages(a, { container: div, parts: { textSelectionMenu: (b, { text, underline }) => add(b, `Line under ${text.length}`, underline), textInsertMenu: (b, { insert }) => add(b, 'Comma', () => insert(',')) } })
    a.setTool('text-select')
  }); await shown(page); await page.waitForSelector('.pdfpv-text-layer span'); await wait(300)
  const w = await page.evaluate(() => { const r = [...document.querySelectorAll('.pdfpv-text-layer span')].find((e) => e.textContent.startsWith('Placeholder') && !e.children.length).getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width } })
  const press = () => page.$eval('.pdfpv-selmenu button', (e) => { const t = e.textContent; e.click(); return t })
  await drag(page, w.x + 2, w.y, w.x + w.w * 0.5, w.y); const t1 = await press(); await wait(200)
  await page.mouse.click(w.x + w.w * 0.8, w.y); await wait(300); const t2 = await press(); await wait(200)
  const made = await page.evaluate(() => a.state.annotations.map((x) => x.type))
  check('textSelectionMenu and textInsertMenu', /^Line under \d\d/.test(t1) && t2 === 'Comma' && made.join() === 'underline,insert', [t1, t2, made])

  // ----- A part that fails -----
  page.problems.length = 0
  await page.evaluate(async () => { a.destroy(); window.b = mk({ src: '' }); lib.mountPages(b, { container: div, parts: { empty() { throw new Error('my mistake') } } }); await later(100); await b.load('/sample.pdf') }); await shown(page)
  check('a part that throws is logged, the pages still work', page.problems.some((t) => t.includes('"empty"')) && (await page.$$('#pages .pdfpv-page')).length === 5, page.problems)
  await page.close()
}

// ===================== loadOnDemand =====================
{
  const page = await empty()
  const r = await page.evaluate(async (url) => {
    const a = mk({ src: url, loadOnDemand: true }); lib.mountPages(a, { container: div }); await new Promise((ok) => a.once('document-loaded', ok)); await later(1500)
    return [a.state.totalPages, document.querySelectorAll('.pdfpv-page').length, [...document.querySelectorAll('#pages canvas')].filter((c) => c.width > 300).length]
  }, `${FILES}/big.pdf`).catch((e) => e.message)
  check('loadOnDemand: 100 pages, only the near ones are drawn', r[0] === 100 && r[1] === 100 && r[2] < 10, r)
  await page.close()
}
await browser.close()
