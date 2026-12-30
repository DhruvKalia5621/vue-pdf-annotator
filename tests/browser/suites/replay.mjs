// Replay a review: the Replay button in the toolbar (right before Find), the bar at the bottom of
// the pages (who did what and when; Play, previous, next, a slider with a tick per step and the
// days under it, "1 of 15", the speed, Close), the pages showing only what was there then, a ring
// on the new mark and its line on the strip, the right panel as the story of the review, view
// only while it plays, the keys, closing, the replay prop, the #replay-bar slot, themes, a narrow
// viewer, building blocks and mountPages().
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

// ----- The review of the Activity suite: 8 marks, 15 steps over three days -----
//   1 made c1 (p1)   4 reply c1 (p1)   7 reply h1 (p2)       10 resolve h1 (p2)  13 reply c5 (p5)
//   2 made h1 (p2)   5 made b1 (p3)    8 made p3 (p3, page)  11 made c5 (p5)     14 reply c6 (p5)
//   3 made r1 (p2)   6 reply b1 (p3)   9 made e1 (p4)        12 made c6 (p5)     15 resolve c6 (p5)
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
const at = (d, h) => `2026-12-${d}T${String(h).padStart(2, '0')}:15:00.000Z`

// ----- What is on screen (run in the page; `root` narrows it to one part of the page) -----
const TEXT = `(el) => { if (!el) return null; const copy = el.cloneNode(true); copy.querySelectorAll('.pdfpv-avatar').forEach((a) => a.remove()); return copy.textContent.replace(/\\s+/g, ' ').trim() }`
const BAR = `(root) => {
  const r = root ? document.querySelector(root) : document
  const text = ${TEXT}
  const bar = r.querySelector('.pdfpv-replaybar')
  if (!bar) return null
  const slider = bar.querySelector('input[type="range"]')
  const center = r.querySelector('.pdfpv__center')?.getBoundingClientRect()
  const box = bar.getBoundingClientRect()
  const button = (action) => bar.querySelector('[data-action="' + action + '"]')
  return {
    words: text(bar.querySelector('.pdfpv-replaybar__words')), who: text(bar.querySelector('.pdfpv-replaybar__words b')),
    said: text(bar.querySelector('.pdfpv-replaybar__said')), when: text(bar.querySelector('.pdfpv-replaybar__when')),
    face: Boolean(bar.querySelector('.pdfpv-avatar')),
    play: button('play')?.getAttribute('aria-label') ?? null, prevOff: button('previous')?.disabled ?? null, nextOff: button('next')?.disabled ?? null,
    slider: slider && { min: slider.min, max: slider.max, value: slider.value, text: slider.getAttribute('aria-valuetext') },
    ticks: bar.querySelectorAll('.pdfpv-replaybar__tick').length, past: bar.querySelectorAll('.pdfpv-replaybar__tick.is-past').length,
    days: [...bar.querySelectorAll('.pdfpv-replaybar__day')].map(text),
    count: text(bar.querySelector('.pdfpv-replaybar__count')), speed: text(button('speed')), close: button('close')?.getAttribute('aria-label') ?? null,
    fits: center ? box.left >= center.left - 0.5 && box.right <= center.right + 0.5 && box.bottom <= center.bottom + 0.5 && center.bottom - box.bottom < 40 : null,
    width: Math.round(box.width), top: box.top, background: getComputedStyle(bar).backgroundColor, color: getComputedStyle(bar).color,
  }
}`
const TOOLBAR = `(root) => {
  const t = (root ? document.querySelector(root) : document).querySelector('.pdfpv-toolbar')
  const b = t?.querySelector('[data-action="replay"]')
  const tools = [...(t?.querySelectorAll('.pdfpv-toolbar__tools button') ?? [])]
  return {
    button: b && { label: b.getAttribute('aria-label'), title: b.title, pressed: b.getAttribute('aria-pressed'), disabled: b.disabled, beforeFind: b.nextElementSibling?.dataset.action === 'find', icon: Boolean(b.querySelector('svg')) },
    tools: tools.length, toolsOff: tools.filter((x) => x.disabled).length,
    undoOff: t?.querySelector('[data-action="undo"]')?.disabled ?? null,
  }
}`
const PAGES = `(root) => {
  const r = root ? document.querySelector(root) : document
  const pages = r.querySelector('.pdfpv-pages')
  const ring = pages?.querySelector('.pdfpv-replay-ring')
  const mark = ring && pages.querySelector('.pdfpv-annot-layer [data-annotation-id="' + ring.dataset.annotationId + '"]')
  const a = ring?.getBoundingClientRect(), b = mark?.getBoundingClientRect()
  return {
    replaying: Boolean(pages?.classList.contains('is-replaying')),
    strip: [...r.querySelectorAll('.pdfpv-scrollmarks__mark')].map((m) => ({ ids: m.dataset.ids.split(' '), now: m.classList.contains('is-replay-now') })),
    ring: ring ? { id: ring.dataset.annotationId, around: Boolean(b) && a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom && a.width < b.width + 40 } : null,
    styleBar: Boolean(r.querySelector('.pdfpv__floatbar')),
  }
}`
const PANEL = `(root) => {
  const r = root ? document.querySelector(root) : document
  const text = ${TEXT}
  const shown = (el) => Boolean(el && el.offsetParent && el.getBoundingClientRect().height > 0)
  const box = [...r.querySelectorAll('.pdfpv-activity')].find(shown)
  const now = box?.querySelector('.pdfpv-activity__step.is-now')
  const body = box?.querySelector('.pdfpv-annotations__body')?.getBoundingClientRect()
  const there = now?.getBoundingClientRect()
  return {
    open: shown(r.querySelector('.pdfpv-rightpanel')),
    title: box && shown(box.querySelector('.pdfpv-annotations__title')) ? text(box.querySelector('.pdfpv-annotations__title')) : null,
    now: now ? Number(now.dataset.step) : null,
    later: box ? box.querySelectorAll('.pdfpv-activity__step.is-later').length : 0,
    steps: box ? box.querySelectorAll('.pdfpv-activity__step').length : 0,
    nowInView: Boolean(there && body && there.top >= body.top - 1 && there.bottom <= body.bottom + 1),
    tabs: shown(r.querySelector('.pdfpv-rightpanel .pdfpv-tabs')) ? [...r.querySelectorAll('.pdfpv-rightpanel .pdfpv-tab')].map((t) => t.dataset.panelTab + (t.classList.contains('is-active') ? '*' : '')) : [],
    comments: shown(r.querySelector('.pdfpv-comments')),
  }
}`
const ids = (pages) => pages.strip.flatMap((line) => line.ids).sort()

const page = await browser.newPage()
await page.emulateTimezone('UTC')
page.problems = []
page.on('console', (m) => { if (['warn', 'error'].includes(m.type()) && !m.text().includes('404')) page.problems.push(m.text()) })
page.on('pageerror', (e) => page.problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
await wait(600)
await page.evaluate(async () => {
  document.querySelector('#app').__vue_app__.unmount()
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  window.vue = await import(vueUrl)
  window.lib = await import(`${window.__SRC}index.js`)
  window.__mount = (component, height = 800) => {
    if (window.__app) window.__app.unmount()
    document.querySelector('#host')?.remove()
    const host = document.createElement('div')
    host.id = 'host'
    host.style.cssText = `height: ${height}px; display: flex; flex-direction: column`
    document.body.append(host)
    window.__app = window.vue.createApp(component)
    window.__app.mount(host)
  }
  // The full viewer, with props that can change later (window.__props.theme = 'dark'); v-model updates are counted
  window.__viewer = (props, slots) => {
    window.__vmodel = 0
    window.__props = window.vue.reactive({ src: '/sample.pdf', user: { id: '7', name: 'Ana' }, 'onUpdate:annotations': () => window.__vmodel++, ...props })
    window.__mount({ render: () => window.vue.h(window.lib.PdfAnnotatorViewer, { ref: 'viewer', ...window.__props }, slots) })
  }
})
await page.evaluate(`window.__review = () => ${REVIEW}`)
page.problems.length = 0
const loaded = () => page.waitForSelector('#host .pdfpv-page[data-page-number="1"] canvas').then(() => wait(700))
const bar = () => page.evaluate(`(${BAR})('#host')`)
const toolbar = () => page.evaluate(`(${TOOLBAR})('#host')`)
const pages = () => page.evaluate(`(${PAGES})('#host')`)
const panel = () => page.evaluate(`(${PANEL})('#host')`)
const V = `window.__app._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${V})`)
const replay = () => run(`(p) => ({ ...p.state.replay, page: p.state.currentPage, selected: p.state.selectedId, tool: p.state.activeTool })`)
const press = (action) => page.click(`#host .pdfpv-replaybar [data-action="${action}"]`)
const focusPages = () => page.evaluate(() => document.querySelector('#host .pdfpv-scroll').focus())
/** The words of a step as the bar says them (in this browser's language): "Mon, Dec 21, 9:15 AM". */
const whenOf = (iso) => page.evaluate((iso) => {
  const date = new Date(iso)
  return `${date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
}, iso)
const dayOf = (iso) => page.evaluate((iso) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }), iso)

// ===================== The full viewer (the user is Ana, id 7) =====================
await page.evaluate(() => window.__viewer({ annotations: window.__review() })); await loaded()
// An undo step that is no step of the review (a colour), and a tool in hand
await run(`(p) => { p.updateAnnotation('b1', { appearance: { strokeColor: '#2563eb' } }); p.setTool('rectangle') }`)
await wait(300)
const before = await pages()
s = await toolbar()
check('the Replay button: in the toolbar, right before Find, with the clock icon', s.button?.beforeFind && s.button.icon && s.button.label === 'Replay' && s.button.title === 'Replay the review' && s.button.pressed === 'false' && !s.button.disabled, s.button)
check('... no bar yet; the tools and undo are on', (await bar()) === null && s.toolsOff === 0 && s.undoOff === false, s)
await page.evaluate(() => { window.__vmodel = 0 })

await page.click('#host .pdfpv-toolbar [data-action="replay"]'); await wait(900)
s = await bar()
check('a click starts the replay: the bar at the bottom of the pages; the button is pressed', s?.fits && (await toolbar()).button.pressed === 'true', s && [s.fits, (await toolbar()).button])
check('step 1, paused: who did what, what was said, the day and time', s.who === 'Ben' && s.words === 'Ben placed a comment on page 1' && s.said === '“Can the title say what a mark is?”' && s.when === (await whenOf(at(21, 9))) && s.face, s)
check('... Play, previous greyed out, "1 of 15", 1×, Close', s.play === 'Play' && s.prevOff && !s.nextOff && s.count === '1 of 15' && s.speed === '1×' && s.close === 'Close the replay', s)
const days = [await dayOf(at(21, 9)), await dayOf(at(22, 9)), await dayOf(at(23, 9))]
check('the slider: a tick for each step, one past; the days under it', s.ticks === 15 && s.past === 1 && JSON.stringify(s.days) === JSON.stringify(days) && s.slider.min === '1' && s.slider.max === '15' && s.slider.value === '1', [s.ticks, s.past, s.days, s.slider])
check('... screen readers hear the step', s.slider.text === 'Step 1 of 15: Ben placed a comment on page 1', s.slider.text)
s = await pages()
check('the pages show only what was there then: the comment on page 1', JSON.stringify(ids(s)) === '["c1"]' && s.replaying, ids(s))
check('a ring around the new mark, and on its line on the strip', s.ring?.id === 'c1' && s.ring.around && s.strip.find((l) => l.ids.includes('c1'))?.now, s)
s = await toolbar()
check('view only: the tools and undo are greyed out (Select stays), the style bar is hidden', s.toolsOff === s.tools - 1 && s.undoOff === true && !(await pages()).styleBar, s)
s = await replay()
check('... the tool in hand goes back to Select; nothing is selected', s.tool === 'select' && s.selected === null, s)
s = await panel()
check('the right panel: "Replay", every step; the one shown, and 14 later ones', s.open && s.title === 'Replay' && s.steps === 15 && s.now === 1 && s.later === 14 && !s.comments, s)

await press('next'); await wait(900)
s = await replay()
check('Next: step 2; the pages go to the new mark, on page 2', s.step === 2 && s.page === 2 && (await pages()).ring?.id === 'h1', s)
check('... the bar says it', (await bar()).words === 'Ben highlighted “Thursday at 10:30” on page 2' && (await bar()).count === '2 of 15' && (await panel()).now === 2)
await press('previous'); await wait(900)
s = await replay()
check('Previous: step 1, back on page 1', s.step === 1 && s.page === 1 && (await bar()).prevOff, s)

await page.click('#host .pdfpv-activity__step[data-step="9"]'); await wait(900)
s = await replay()
check('a click on a step in the panel goes to it', s.step === 9 && s.page === 4 && (await pages()).ring?.id === 'e1' && (await bar()).words === 'Sam drew an ellipse on page 4', s)
s = await pages()
check('... the pages show steps 1 to 9 only (the page comment has a line too)', JSON.stringify(ids(s)) === JSON.stringify(['b1', 'c1', 'e1', 'h1', 'p3', 'r1']), ids(s))
await run(`(p) => p.replayTo(15)`); await wait(900)
check('... the panel keeps the step shown in view', (await panel()).nowInView && (await panel()).now === 15 && (await panel()).later === 0)

await page.focus('#host .pdfpv-replaybar input[type="range"]')
await page.keyboard.press('Home'); await wait(700)
await page.keyboard.press('ArrowRight'); await wait(900)
s = await replay()
check('the slider: its keys move through the steps', s.step === 2 && (await bar()).slider.value === '2', s)

await press('play'); await wait(1400)
s = await replay()
check('Play: about one step a second; the button says Pause', s.playing && s.step === 3 && (await bar()).play === 'Pause', s)
await press('speed'); await wait(100)
check('the speed: 1× → 2×', (await bar()).speed === '2×' && (await replay()).speed === 2)
await press('speed'); await press('speed'); await wait(100)
check('... → 4× → 1×', (await bar()).speed === '1×')
await page.mouse.move(700, 500)
await page.mouse.wheel({ deltaY: 300 }); await wait(400)
s = await replay()
check('scrolling the pages yourself pauses it', !s.playing && (await bar()).play === 'Play', s)

await run(`(p) => { p.setReplaySpeed(4); return p.replayTo(13) }`); await wait(600)
await press('play'); await wait(1600)
s = await replay()
check('at the last step it stops playing', s.step === 15 && !s.playing && (await bar()).play === 'Play' && (await bar()).nextOff, s)
await press('play'); await wait(150)
s = await replay()
check('... and Play starts again from step 1', s.playing && s.step <= 2, s)
await press('play'); await run(`(p) => { p.setReplaySpeed(1); return p.replayTo(4) }`); await wait(900)

// Nothing can be selected or changed
const pin = await page.evaluate(() => { const r = document.querySelector('#host .pdfpv-annot-layer [data-annotation-id="c1"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
await page.mouse.click(pin.x, pin.y); await wait(400)
await focusPages(); await page.keyboard.press('n'); await wait(400)
await page.keyboard.press('Delete'); await wait(200)
s = await replay()
check('a click on a mark, N or Delete: nothing is selected, nothing changes', s.selected === null && s.step === 4 && (await run(`(p) => p.getAnnotation('c1') !== null`)), s)

// The keys (on the pages)
await focusPages(); await page.keyboard.press('ArrowRight'); await wait(700)
check('→ goes to the next step', (await replay()).step === 5)
await page.keyboard.press('ArrowLeft'); await wait(700)
check('← to the one before', (await replay()).step === 4)
await page.keyboard.press('Space'); await wait(200)
check('Space plays', (await replay()).playing)
await page.keyboard.press('Space'); await wait(200)
check('... and pauses', !(await replay()).playing)
await page.keyboard.press('Escape'); await wait(700)
s = await replay()
check('Esc closes the replay', !s.on && (await bar()) === null && (await toolbar()).button.pressed === 'false', s)

// Back as it is now
s = await pages()
check('closed: every mark is back on the pages and the strip; no ring', JSON.stringify(ids(s)) === JSON.stringify(ids(before)) && !s.ring && !s.replaying, [ids(s), ids(before)])
s = await toolbar()
check('... the tools, undo and the style bar are back, and the tool you had', s.toolsOff === 0 && s.undoOff === false && (await pages()).styleBar && (await replay()).tool === 'rectangle', [s, (await replay()).tool])
s = await panel()
check('... the Comments panel is back', s.comments && s.title === null, s)
check('the data never changed: no v-model update, the undo step is still there', (await page.evaluate(() => window.__vmodel)) === 0 && (await run(`(p) => p.state.canUndo && p.getAnnotation('b1').appearance.strokeColor === '#2563eb'`)))

// The panel was closed: it opens for the replay, then closes again
await page.click('#host .pdfpv-header [aria-label^="Toggle comments panel"]'); await wait(300)
await page.click('#host .pdfpv-toolbar [data-action="replay"]'); await wait(700)
s = await panel()
check('the panel was closed: it opens for the replay', s.open && s.title === 'Replay', s)
await press('close'); await wait(500)
check('... and closes again after', !(await panel()).open)
check('no warnings or errors', page.problems.length === 0, page.problems)
page.problems.length = 0

// ===================== Tabs, the prop, nothing to replay, the slot, themes, narrow =====================
await page.evaluate(() => window.__viewer({ annotations: window.__review(), panelTabs: ['annotations', 'comments', 'activity'] })); await loaded()
await page.click('#host [data-panel-tab="comments"]'); await wait(200)
await run(`(p) => p.startReplay()`); await wait(700)
s = await panel()
check('with tabs: they hide during the replay; the panel is the story', s.tabs.length === 0 && s.title === 'Replay' && s.now === 1, s)
await run(`(p) => p.stopReplay()`); await wait(400)
s = await panel()
check('... and come back after, on the same tab', JSON.stringify(s.tabs) === JSON.stringify(['annotations', 'comments*', 'activity']) && s.comments, s)

await page.evaluate(() => window.__viewer({ annotations: window.__review(), replay: false })); await loaded()
check(':replay="false": no Replay button', (await toolbar()).button === null)

await page.evaluate(() => window.__viewer({ annotations: [] })); await loaded()
s = await toolbar()
check('nothing to replay: the button is greyed out and says why', s.button?.disabled && s.button.title === 'Nothing to replay yet', s.button)
await run(`(p) => p.addAnnotation({ type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 } })`); await wait(300)
check('... the first mark: it can be used', (await toolbar()).button.disabled === false)

await page.evaluate(() => window.__viewer({ annotations: window.__review() }, {
  'replay-bar': ({ state }) => window.vue.h('div', { id: 'mine' }, `${state.replay.step} of ${state.replay.total}`),
})); await loaded()
await page.click('#host .pdfpv-toolbar [data-action="replay"]'); await wait(700)
s = await page.evaluate(() => ({ mine: document.querySelector('#host #mine')?.textContent ?? null, ours: Boolean(document.querySelector('#host .pdfpv-replaybar')) }))
check('#replay-bar: your own bar instead of ours', s.mine === '1 of 15' && !s.ours, s)

await page.evaluate(() => window.__viewer({ annotations: window.__review(), theme: 'dark' })); await loaded()
await run(`(p) => p.replayTo(9)`); await wait(700)
const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number)
s = await bar()
check('dark theme: the bar is dark, its words light', rgb(s.background).every((c) => c < 90) && rgb(s.color).every((c) => c > 150), [s.background, s.color])
await page.evaluate(() => { window.__props.theme = 'amber' }); await wait(300)
const amber = await bar()
check('amber theme: the bar follows it', amber.background !== s.background && amber.background !== 'rgb(255, 255, 255)', amber.background)

await page.setViewport({ width: 760, height: 900 })
await page.evaluate(() => { window.__props.theme = 'light' }); await wait(800)
s = await bar()
check('a narrow viewer: the bar fits inside the pages area', s.fits && s.width > 300, [s.fits, s.width])
// Here the side panels float over the pages: they end above the bar, so nothing covers it
const uncovered = () => page.evaluate(() => {
  const bar = document.querySelector('#host .pdfpv-replaybar')
  return ['play', 'previous', 'next', 'speed', 'close'].filter((action) => {
    const b = bar.querySelector(`[data-action="${action}"]`).getBoundingClientRect()
    return !bar.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
  })
})
const sidePanels = () => page.evaluate(() => ['.pdfpv-sidebar', '.pdfpv-rightpanel'].map((name) => {
  const element = document.querySelector('#host ' + name)
  return element && getComputedStyle(element).display !== 'none' ? Math.round(element.getBoundingClientRect().bottom) : null
}))
const barTop = () => page.evaluate(() => document.querySelector('#host .pdfpv-replaybar').getBoundingClientRect().top)
let open = await sidePanels()
check('... both side panels are open, and end above it: nothing covers its buttons', open.every((bottom) => bottom !== null && bottom < s.top) && (await uncovered()).length === 0, [open, s.top, await uncovered()])
// A replay that starts on a narrow viewer leaves the panel closed: the pages stay in sight
await run(`(p) => p.stopReplay()`); await wait(300)
open = await sidePanels()
check('... after the replay, the panels go down to the bottom again', open.every((bottom) => bottom !== null && bottom > s.top + 50), open)
const toggleRight = () => page.evaluate(() => [...document.querySelectorAll('#host button[aria-label^="Toggle"]')].find((b) => / panel(, \d+)?$/.test(b.getAttribute('aria-label'))).click())
await toggleRight(); await wait(300)
await page.click('#host .pdfpv-toolbar [data-action="replay"]'); await wait(900)
check('a replay started on a narrow viewer keeps the closed panel closed', (await sidePanels())[1] === null && (await bar()) !== null, await sidePanels())
await toggleRight(); await wait(300)
open = await sidePanels()
check('... opened during the replay, it ends above the bar too', open[1] !== null && open[1] < (await barTop()) && (await uncovered()).length === 0, [open, await barTop(), await uncovered()])
await run(`(p) => p.stopReplay()`); await wait(300)
check('... and stays open after: it was opened by hand', (await sidePanels())[1] !== null)
await page.setViewport({ width: 1400, height: 1000 }); await wait(400)
check('no warnings or errors', page.problems.length === 0, page.problems)
page.problems.length = 0

// ===================== Building blocks and mountPages() =====================
const blocks = (withBar) => page.evaluate((withBar) => window.__mount({
  setup() {
    const { h } = window.vue
    window.__a = window.lib.provideAnnotator(window.lib.createPdfAnnotator({ src: '/sample.pdf', annotations: window.__review(), user: { id: 9, name: 'Sam' } }))
    return () => h('div', { style: 'display: flex; flex-direction: column; height: 800px' }, [
      h(window.lib.PdfToolbar),
      h(window.lib.PdfPages, { style: 'flex: 1; min-height: 0' }),
      withBar ? h(window.lib.PdfReplayBar) : null,
      h(window.lib.PdfActivity, { style: 'height: 200px; flex: none' }),
    ])
  },
}), withBar)
await blocks(false); await loaded()
check('<PdfToolbar> without a <PdfReplayBar>: no Replay button', (await toolbar()).button === null)
await blocks(true); await loaded()
check('with a <PdfReplayBar>: the button shows', (await toolbar()).button?.label === 'Replay')
await page.click('#host .pdfpv-toolbar [data-action="replay"]'); await wait(800)
s = await bar()
check('... a click starts it, and the bar shows the step', s?.words === 'Ben placed a comment on page 1' && s.count === '1 of 15', s)
await press('next'); await press('next'); await wait(800)
s = await panel()
check('... <PdfActivity> follows it ("You" for Sam)', s.now === 3 && s.title === 'Replay' && (await bar()).words === 'You suggested “receive” for “recieve” on page 2', [s, (await bar()).words])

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
await page.evaluate(() => window.__a.replayTo(5)); await wait(900)
s = await pages()
check('mountPages(): replayTo() shows the past on its pages, with the ring', JSON.stringify(ids(s)) === JSON.stringify(['b1', 'c1', 'h1', 'r1']) && s.ring?.id === 'b1' && (await page.evaluate(() => window.__a.state.currentPage)) === 3, s)
await page.evaluate(() => window.__a.stopReplay()); await wait(500)
check('... and everything after stopReplay()', ids(await pages()).length === ids(before).length && !(await pages()).ring)

check('no warnings or errors', page.problems.length === 0, page.problems)
await page.close()
await browser.close()
process.exit(failures ? 1 : 0)
