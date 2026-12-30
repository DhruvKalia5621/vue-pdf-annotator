// Filter by person: a People button in the Comments panel's header (a menu: Everyone, You, then
// the others by name), the list, the counts and the arrows of one person, the teal line "Only
// Ben's comments", the strip next to the scrollbar (the others fade), the empty message, the
// person-filter prop, <PdfComments> on its own and nextOpenComment({ author }).
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

async function open(path) {
  const page = await browser.newPage()
  page.problems = []
  page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) page.problems.push(m.text()) })
  page.on('pageerror', (e) => page.problems.push(`[pageerror] ${e.message}`))
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle0' })
  await wait(600)
  return page
}

// ----- The made-up review on sample.pdf (5 pages): 7 comments. Ben started 4 (3 open), Sam 2 (1 open), Ana 1 (open) -----
// The box on page 3 was drawn by Sam, but Ben wrote its comment: it is Ben's.
const REVIEW = `(() => {
  const ANA = { id: '7', name: 'Ana' }, BEN = { id: '8', name: 'Ben' }, SAM = { id: '9', name: 'Sam' }
  const at = (d, h = 9) => '2026-12-' + String(d).padStart(2, '0') + 'T' + String(h).padStart(2, '0') + ':15:00.000Z'
  const reply = (id, author, text, d, h) => ({ id, author, text, createdAt: at(d, h), updatedAt: at(d, h) })
  const rects = (x, y) => [{ x, y, width: 0.12, height: 0.02 }]
  return [
    { id: 'c1', type: 'comment', pageNumber: 1, geometry: { x: 0.6, y: 0.15 }, content: { text: 'Can the title say what a mark is?' }, author: BEN, createdAt: at(21), replies: [reply('a1', ANA, "Good idea. I'll add a line under it.", 21, 11)] },
    { id: 'h1', type: 'highlight', pageNumber: 2, geometry: { rects: rects(0.2, 0.2) }, content: { quote: 'Thursday at 10:30' }, author: BEN, createdAt: at(21, 10), replies: [reply('a2', BEN, 'Is the time still right?', 21, 10), reply('a3', ANA, 'Yes, I checked it.', 22, 8)], resolved: { by: ANA, at: at(22, 16) } },
    { id: 'r1', type: 'replace', pageNumber: 2, geometry: { rects: rects(0.3, 0.6) }, content: { quote: 'recieve', text: 'receive' }, author: SAM, createdAt: at(21, 10) },
    { id: 'p3', type: 'page-comment', pageNumber: 3, content: { text: 'The pictures on this page are too small.' }, author: ANA, createdAt: at(22) },
    { id: 'b1', type: 'rectangle', pageNumber: 3, geometry: { x: 0.1, y: 0.3, width: 0.3, height: 0.1 }, author: SAM, createdAt: at(21, 12), replies: [reply('a4', BEN, 'This box is too small to draw in.', 21, 12)] },
    { id: 'e1', type: 'ellipse', pageNumber: 4, geometry: { x: 0.1, y: 0.5, width: 0.5, height: 0.1 }, author: SAM, createdAt: at(22, 15), replies: [reply('a5', SAM, 'Could the four ways be a picture?', 22, 15)] },
    { id: 'c5', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.2 }, content: { text: 'Show the npm install line first.' }, author: BEN, createdAt: at(23), replies: [reply('a6', SAM, 'Yes, people copy this part.', 23, 13)] },
    { id: 'c6', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.7 }, content: { text: 'Show the whole JSON?' }, author: SAM, createdAt: at(23, 10), replies: [reply('a7', ANA, "No, it's too long.", 23, 15)], resolved: { by: SAM, at: at(23, 16) } },
  ]
})()`
const BENS = ['c1', 'h1', 'b1', 'c5']

// ----- What is on screen (run in the page; `root` narrows it to one part of the page) -----
const PANEL = `(root) => {
  const c = (root ? document.querySelector(root) : document).querySelector('.pdfpv-comments')
  // The text without the faces' initials
  const text = (el) => { if (!el) return null; const copy = el.cloneNode(true); copy.querySelectorAll('.pdfpv-avatar').forEach((a) => a.remove()); return copy.textContent.replace(/\\s+/g, ' ').trim() }
  const people = c?.querySelector('.pdfpv-comments__people')
  const button = people?.querySelector('.pdfpv-menu__button')
  const header = c?.querySelector('.pdfpv-annotations__header')
  const only = c?.querySelector('.pdfpv-comments__only')
  return {
    button: button && {
      label: button.getAttribute('aria-label'), title: button.title, text: text(button), face: Boolean(button.querySelector('.pdfpv-avatar')),
      icon: Boolean(button.querySelector('.pdfpv-icon:not(.pdfpv-menu__caret)')), chosen: people.classList.contains('is-chosen'),
      beforeSummary: Boolean(header && [...header.children].indexOf(people) >= 0 && people.nextElementSibling?.dataset.action === 'summary'),
      focused: document.activeElement === button,
    },
    menu: people?.querySelector('[role="listbox"]') ? [...people.querySelectorAll('[role="option"]')].map((o) => ({
      value: o.dataset.value, text: text(o), selected: o.getAttribute('aria-selected') === 'true', face: Boolean(o.querySelector('.pdfpv-avatar')),
    })) : null,
    only: only && { text: text(only.querySelector('span')), button: text(only.querySelector('[data-action="everyone"]')) },
    cards: [...(c?.querySelectorAll('.pdfpv-thread') ?? [])].map((t) => t.dataset.conversationId),
    // "3 1 4": Open, Resolved, All; "-" where there is no number (nothing to count)
    counts: ['open', 'resolved', 'all'].map((f) => c?.querySelector('[data-filter="' + f + '"] span')?.textContent ?? '-').join(' '),
    filter: c?.querySelector('[data-filter][aria-pressed="true"]')?.dataset.filter ?? null,
    empty: c?.querySelector('.pdfpv-empty') ? { title: text(c.querySelector('.pdfpv-empty__title')), button: text(c.querySelector('.pdfpv-empty [data-action="everyone"]')) } : null,
    said: c?.querySelector('.pdfpv-sr-only[aria-live="polite"]')?.textContent.trim() ?? null,
    visible: Boolean(c && c.offsetParent),
    onlyBackground: only ? getComputedStyle(only).backgroundColor : null,
  }
}`
/** The lines next to the scrollbar: which ids each shows, and whether it faded. */
const STRIP = `(root) => [...(root ? document.querySelector(root) : document).querySelectorAll('.pdfpv-scrollmarks__mark')].map((m) => ({ ids: m.dataset.ids.split(' '), other: m.classList.contains('is-other'), opacity: Number(getComputedStyle(m).opacity) }))`
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const focusPages = (page, root = '') => page.evaluate((r) => document.querySelector(`${r} .pdfpv-scroll`).focus(), root)
const choose = (page, value, root = '') => page.evaluate(async (value, root) => {
  const people = document.querySelector(`${root} .pdfpv-comments__people`)
  people.querySelector('.pdfpv-menu__button').click()
  await new Promise((r) => setTimeout(r, 100))
  people.querySelector(`[role="option"][data-value="${value}"]`).click()
}, value, root)

// ===================== The full viewer (the playground: the user is Ana, id 7) =====================
{
  const page = await open('/')
  const run = (fn) => page.evaluate(`(${fn})(${P})`)
  const panel = () => page.evaluate(`(${PANEL})()`)
  const strip = () => page.evaluate(`(${STRIP})()`)
  const selected = () => page.evaluate(`${P}.state.selectedId`)
  await run(`async (p) => { p.setReadOnly(false); p.setTool('select'); p.setLayoutMode('continuous'); p.setAnnotations(${REVIEW}); p.clearHistory(); p.selectAnnotation(null); p.goToPage(1) }`)
  await wait(700)

  // ----- The button and its menu -----
  s = await panel()
  check('a People button in the header, before Summary: an icon, named "Whose comments"', s.button?.beforeSummary && s.button.icon && !s.button.face && s.button.text === '' &&
    s.button.title === 'Whose comments' && s.button.label === 'Whose comments: Everyone' && !s.button.chosen, s.button)
  check('everyone: all 7 comments; Open 5, Resolved 2, All 7; no teal line', s.counts === '5 2 7' && !s.only && s.cards.length === 5, s)
  await page.click('.pdfpv-comments__people .pdfpv-menu__button'); await wait(200)
  s = await panel()
  check('the menu: Everyone (chosen), You (Ana), then the others by name, each with how many comments they started', JSON.stringify(s.menu?.map((o) => [o.value, o.text, o.selected])) ===
    JSON.stringify([['everyone', 'Everyone 7', true], ['person:7', 'You (Ana) 1', false], ['person:8', 'Ben 4', false], ['person:9', 'Sam 2', false]]), s.menu)
  check('... a face for each person', s.menu?.slice(1).every((o) => o.face) && !s.menu[0].face, s.menu)
  await page.click('.pdfpv-comments__people [data-value="person:8"]'); await wait(400)
  s = await panel()
  check('Ben chosen: the menu closes; the button shows his face and name; focus on it', !s.menu && s.button.text === 'Ben' && s.button.face && s.button.chosen &&
    s.button.label === 'Whose comments: Ben' && s.button.focused, s.button)
  check('... only the comments Ben started (the box Sam drew too); the tabs count only them', JSON.stringify(s.cards) === '["c1","b1","c5"]' && s.counts === '3 1 4', s)
  check('... a teal line says so, with Show everyone', s.only?.text === 'Only Ben’s comments' && s.only.button === 'Show everyone', s.only)
  await page.click('[data-filter="resolved"]'); await wait(200)
  check('... Resolved: his resolved one', JSON.stringify((await panel()).cards) === '["h1"]', (await panel()).cards)
  await page.click('[data-filter="all"]'); await wait(200)
  check('... All: his four', JSON.stringify((await panel()).cards) === JSON.stringify(BENS), (await panel()).cards)
  await page.click('[data-filter="open"]'); await wait(200)

  // ----- The strip next to the scrollbar -----
  s = await strip()
  check("the strip: the lines of other people's marks fade; Ben's stay", s.length > 3 && s.every((l) => l.other === !l.ids.some((id) => BENS.includes(id))) && s.some((l) => l.other) &&
    s.filter((l) => l.other).every((l) => l.opacity < 0.5), s)

  // ----- The arrows and N -----
  const ids = []
  for (let i = 0; i < 4; i++) { await page.click('[data-comment-step="next"]'); await wait(700); ids.push(await selected()) }
  check("the arrows go through Ben's open comments only, round the end", JSON.stringify(ids) === '["c1","b1","c5","c1"]', ids)
  check('... screen readers hear whose', (await panel()).said === 'Open comment 1 of 3 by Ben, page 1.', (await panel()).said)
  await focusPages(page); await page.keyboard.press('n'); await wait(700)
  check('N on the pages too', (await selected()) === 'b1', await selected())
  await run(`(p) => p.selectAnnotation('e1')`); await wait(400)
  s = await panel()
  check("Sam's mark selected on the page: its card shows anyway; the counts stay Ben's", s.cards.includes('e1') && s.counts === '3 1 4', s)
  await run(`(p) => p.selectAnnotation(null)`); await wait(200)

  // ----- The Summary is the whole review -----
  await page.click('.pdfpv-comments [data-action="summary"]'); await wait(400)
  s = await page.evaluate(() => document.querySelectorAll('dialog.pdfpv-summary[open] tbody tr[data-row-id]').length)
  check('the summary still lists the whole review (8 rows)', s === 8, s)
  await page.keyboard.press('Escape'); await wait(300)

  // ----- The keyboard: you -----
  await page.focus('.pdfpv-comments__people .pdfpv-menu__button'); await page.keyboard.press('Enter'); await wait(200)
  await page.keyboard.press('Escape'); await wait(200)
  s = await panel()
  check('Esc closes the menu, nothing changes', !s.menu && s.button.text === 'Ben', s.button)
  await page.focus('.pdfpv-comments__people .pdfpv-menu__button'); await page.keyboard.press('Enter'); await wait(200)
  await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await wait(400)
  s = await panel()
  check('the keyboard: Home, Arrow down, Enter chooses You', s.button.text === 'You' && s.button.label === 'Whose comments: You (Ana)' && s.only?.text === 'Only your comments' &&
    JSON.stringify(s.cards) === '["p3"]' && s.counts === '1 - 1', s)
  await page.click('[data-comment-step="next"]'); await wait(700)
  check('... the arrow goes to your page comment', (await selected()) === 'p3' && (await panel()).said === 'Open comment 1 of 1 by you, page 3.', (await panel()).said)

  // ----- Nothing to show (nothing selected: a selected card shows anyway) -----
  await run(`(p) => p.selectAnnotation(null)`); await wait(200)
  await page.click('[data-filter="resolved"]'); await wait(200)
  s = await panel()
  check('none resolved: "You have no resolved comments", with Show everyone', s.empty?.title === 'You have no resolved comments' && s.empty.button === 'Show everyone' && !s.cards.length, s)
  await page.click('.pdfpv-empty [data-action="everyone"]'); await wait(300)
  s = await panel()
  check("Show everyone: everyone's resolved comments; the button and the line say so", JSON.stringify(s.cards) === '["h1","c6"]' && s.button.text === '' && !s.only && s.counts === '5 2 7', s)
  check('... and the strip has no faded lines', (await strip()).every((l) => !l.other))
  await page.click('[data-filter="open"]'); await wait(200)

  // ----- The panel closed: the choice stays -----
  await choose(page, 'person:9'); await wait(300)
  await page.click('.pdfpv-header [aria-label^="Toggle comments panel"]'); await wait(400)
  check('(the panel is closed)', !(await panel()).visible)
  await focusPages(page); await page.keyboard.press('n'); await wait(900)
  s = await panel()
  check("panel closed: the choice stays; N goes to Sam's open comment and opens the panel", (await selected()) === 'e1' && s.visible && s.button.text === 'Sam', s.button)

  // ----- Read-only: the same -----
  await run(`(p) => { p.setReadOnly(true); p.selectAnnotation(null) }`); await wait(300)
  await choose(page, 'person:8'); await wait(300)
  check('read-only: the People button works', (await panel()).button.text === 'Ben' && JSON.stringify((await panel()).cards) === '["c1","b1","c5"]')
  await run(`(p) => p.setReadOnly(false)`); await wait(200)

  // ----- The chosen person's comments go -----
  await run(`async (p) => { p.setAnnotations(${REVIEW}.filter((a) => a.id !== 'p3')); p.selectAnnotation(null) }`); await wait(400)
  await choose(page, 'person:9'); await wait(300)
  await run(`async (p) => { await p.deleteAnnotation('e1'); await p.deleteAnnotation('c6') }`); await wait(400)
  s = await panel()
  check("Sam's comments deleted: Sam stays chosen; the list says so", s.button?.text === 'Sam' && s.empty?.title === 'Sam has no comments' && s.counts === '- - -', s)
  await page.click('.pdfpv-empty [data-action="everyone"]'); await wait(300)
  check('Show everyone: only Ben has comments now, so there is no People button', !(await panel()).button, (await panel()).button)

  // ----- Another PDF starts with everyone -----
  await run(`async (p) => { p.setAnnotations(${REVIEW}); p.selectAnnotation(null) }`); await wait(400)
  await choose(page, 'person:8'); await wait(300)
  await run(`async (p) => { await p.load('/sample.pdf', { annotations: ${REVIEW} }) }`); await wait(1200)
  s = await panel()
  check('another PDF: everyone again', s.button?.text === '' && !s.only && s.counts === '5 2 7' && (await strip()).every((l) => !l.other), s)

  // ----- Dark -----
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'dark').click())
  await choose(page, 'person:8'); await wait(300)
  s = await panel()
  const dark = s.onlyBackground?.match(/\d+/g).slice(0, 3).map(Number) ?? [255, 255, 255]
  check('dark theme: the teal line is dark too', dark.every((c) => c < 90), s.onlyBackground)
  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

// ===================== The prop, building blocks, headless =====================
{
  const page = await open('/')
  await page.evaluate(async () => {
    document.querySelector('#app').__vue_app__.unmount()
    const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
    window.vue = await import(vueUrl)
    window.lib = await import(`${window.__SRC}index.js`)
    window.__mount = (component) => {
      if (window.__app) window.__app.unmount()
      document.querySelector('#host')?.remove()
      const host = document.createElement('div')
      host.id = 'host'
      host.style.cssText = 'height: 800px; display: flex; flex-direction: column'
      document.body.append(host)
      window.__app = window.vue.createApp(component)
      window.__app.mount(host)
    }
  })
  await page.evaluate(`window.__review = () => ${REVIEW}`)
  page.problems.length = 0
  const loaded = () => page.waitForSelector('#host .pdfpv-page[data-page-number="1"] canvas').then(() => wait(700))
  const panel = () => page.evaluate(`(${PANEL})('#host')`)
  const strip = () => page.evaluate(`(${STRIP})('#host')`)

  await page.evaluate(() => window.__mount({ render: () => window.vue.h(window.lib.PdfAnnotatorViewer, { src: '/sample.pdf', annotations: window.__review(), personFilter: false }) })); await loaded()
  check(':person-filter="false": no People button', !(await panel()).button && (await panel()).counts === '5 2 7', await panel())

  // Two tabs (Annotations, Comments): the tab names the panel, the header keeps its buttons
  await page.evaluate(() => window.__mount({ render: () => window.vue.h(window.lib.PdfAnnotatorViewer, { src: '/sample.pdf', annotations: window.__review(), panelTabs: ['annotations', 'comments'] }) })); await loaded()
  const shownIn = (selector) => page.evaluate((selector) => { const el = document.querySelector(selector); return Boolean(el && el.offsetParent && el.getBoundingClientRect().height > 0) }, selector)
  s = { listHeader: await shownIn('#host .pdfpv-rightpanel .pdfpv-annotations:not(.pdfpv-comments) .pdfpv-annotations__header') }
  await page.click('#host [data-panel-tab="comments"]'); await wait(300)
  s = { ...s, people: await shownIn('#host .pdfpv-comments__people .pdfpv-menu__button'), summary: await shownIn('#host .pdfpv-comments [data-action="summary"]'), title: await shownIn('#host .pdfpv-comments .pdfpv-annotations__title') }
  check('two tabs: the People and Summary buttons still show; no second title; the Annotations tab has no header', s.people && s.summary && !s.title && !s.listHeader, s)

  // <PdfComments> next to <PdfPages>, with its own empty message
  const blocks = (commentsProps = {}) => page.evaluate((commentsProps) => window.__mount({
    setup() {
      const { h } = window.vue
      window.__a = window.lib.provideAnnotator(window.lib.createPdfAnnotator({ src: '/sample.pdf', annotations: window.__review(), user: { id: 9, name: 'Sam' } }))
      return () => h('div', { style: 'display: flex; height: 800px' }, [
        h(window.lib.PdfPages, { style: 'flex: 1', scrollMarks: true }),
        h(window.lib.PdfComments, { style: 'width: 320px', ...commentsProps }, {
          empty: ({ filter, person }) => h('p', { id: 'mine' }, `${filter}:${person ? `${person.id} ${person.name}` : 'everyone'}`),
        }),
      ])
    },
  }), commentsProps)
  await blocks(); await loaded()
  s = await panel()
  check('<PdfComments>: the People button; the user (Sam, id 9 as a number) comes first', s.button && (await page.evaluate(async () => {
    document.querySelector('#host .pdfpv-comments__people .pdfpv-menu__button').click()
    await new Promise((r) => setTimeout(r, 100))
    const texts = [...document.querySelectorAll('#host [role="option"]')].map((o) => { const copy = o.cloneNode(true); copy.querySelectorAll('.pdfpv-avatar').forEach((a) => a.remove()); return copy.textContent.replace(/\s+/g, ' ').trim() })
    document.querySelector('#host .pdfpv-comments__people .pdfpv-menu__button').click()
    return JSON.stringify(texts)
  })) === JSON.stringify(['Everyone 7', 'You (Sam) 2', 'Ana 1', 'Ben 4']), s.button)
  await choose(page, 'person:8', '#host'); await wait(300)
  await focusPages(page, '#host'); await page.keyboard.press('n'); await wait(700)
  await focusPages(page, '#host'); await page.keyboard.press('n'); await wait(700)
  check("... N on the pages follows the panel's choice", (await page.evaluate('window.__a.state.selectedId')) === 'b1')
  check('... and so does the strip of <PdfPages>', (await strip()).every((l) => l.other === !l.ids.some((id) => BENS.includes(id))))
  await choose(page, 'person:7', '#host'); await wait(200)
  await page.evaluate(() => window.__a.selectAnnotation(null))
  await page.click('#host [data-filter="resolved"]'); await wait(300)
  s = await page.evaluate(() => document.querySelector('#host #mine')?.textContent ?? null)
  check('... your own #empty message gets the person', s === 'resolved:7 Ana', s)

  await blocks({ personFilter: false }); await loaded()
  check('<PdfComments :person-filter="false">: no People button', !(await panel()).button)

  // Headless: mountPages() and nextOpenComment({ author })
  await page.evaluate(() => {
    window.__app?.unmount(); window.__app = null
    document.querySelector('#host')?.remove()
    const host = document.createElement('div')
    host.id = 'host'
    host.style.cssText = 'height: 800px; overflow: auto'
    document.body.append(host)
    window.__a = window.lib.createPdfAnnotator({ src: '/sample.pdf', annotations: window.__review() })
    window.lib.mountPages(window.__a, { container: host, scrollMarks: true })
  }); await loaded()
  s = await page.evaluate(async () => {
    const a = window.__a
    const first = await a.nextOpenComment({ author: '9' })
    const again = await a.nextOpenComment({ author: '9' })
    const ben = await a.nextOpenComment({ author: '8' })
    return { first: first?.id, again: again?.id, ben: ben?.id, page: a.state.currentPage }
  })
  check("headless: nextOpenComment({ author: '9' }) goes to Sam's only open comment, again and again", s.first === 'e1' && s.again === 'e1' && s.ben === 'c5' && s.page === 5, s)
  check('... no panel, no faded lines', (await strip()).every((l) => !l.other))

  check('no warnings or errors', page.problems.length === 0, page.problems)
  await page.close()
}

await browser.close()
process.exit(failures ? 1 : 0)
