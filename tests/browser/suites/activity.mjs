// The Activity list: a panel tab (panel-tabs: [..., 'activity']) with every step of the review by
// day: a mark made, a reply, a resolve, with who, the time and what was said. A click goes to the
// mark. The tab is off by default; <PdfActivity> on its own; the empty message; the dark theme.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1400, height: 1000 })
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
let failures = 0
let s
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }

// ----- The made-up review on sample.pdf (5 pages): 8 marks, 15 steps over three days -----
// The highlight on page 2 and the ellipse on page 4 got their first comment from who made them,
// at the same time: one step each. The box on page 3 was drawn by Sam; Ben wrote its comment.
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
    { id: 'e1', type: 'ellipse', pageNumber: 4, geometry: { x: 0.1, y: 0.5, width: 0.5, height: 0.1 }, author: SAM, createdAt: at(22, 15), replies: [reply('a5', SAM, 'Could the four ways be a picture? It would say more than the words, and it could sit right under the title.', 22, 15)] },
    { id: 'c5', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.2 }, content: { text: 'Show the npm install line first.' }, author: BEN, createdAt: at(23), replies: [reply('a6', SAM, 'Yes, people copy this part.', 23, 13)] },
    { id: 'c6', type: 'comment', pageNumber: 5, geometry: { x: 0.7, y: 0.7 }, content: { text: 'Show the whole JSON?' }, author: SAM, createdAt: at(23, 10), replies: [reply('a7', ANA, "No, it's too long.", 23, 15)], resolved: { by: SAM, at: at(23, 16) } },
  ]
})()`
const ORDER = [
  'made c1', 'made h1', 'made r1', 'reply c1', 'made b1', 'reply b1', 'reply h1', 'made p3',
  'made e1', 'resolve h1', 'made c5', 'made c6', 'reply c5', 'reply c6', 'resolve c6',
]

// ----- What the Activity list shows (run in the page; `root` narrows it to one part of the page) -----
const LIST = `(root) => {
  const box = (root ? document.querySelector(root) : document).querySelector('.pdfpv-activity')
  const text = (el) => { if (!el) return null; const copy = el.cloneNode(true); copy.querySelectorAll('.pdfpv-avatar').forEach((a) => a.remove()); return copy.textContent.replace(/\\s+/g, ' ').trim() }
  const shown = (el) => Boolean(el && el.offsetParent && el.getBoundingClientRect().height > 0)
  if (!box) return null
  return {
    shown: shown(box),
    title: shown(box.querySelector('.pdfpv-annotations__title')) ? text(box.querySelector('.pdfpv-annotations__title')) : null,
    days: [...box.querySelectorAll('.pdfpv-activity__day')].map((day) => ({
      key: day.dataset.day,
      name: text(day.querySelector('.pdfpv-activity__dayname')),
      steps: [...day.querySelectorAll('.pdfpv-activity__step')].map((step) => ({
        n: Number(step.dataset.step), id: step.dataset.annotationId, kind: step.dataset.kind,
        tag: step.tagName + ':' + step.type, inList: step.parentElement.tagName + '<' + step.parentElement.parentElement.tagName,
        who: text(step.querySelector('.pdfpv-activity__words b')), words: text(step.querySelector('.pdfpv-activity__words')),
        time: text(step.querySelector('.pdfpv-activity__time')), timeTitle: step.querySelector('.pdfpv-activity__time')?.title ?? null,
        said: text(step.querySelector('.pdfpv-activity__said')), face: Boolean(step.querySelector('.pdfpv-avatar')), selected: step.classList.contains('is-selected'),
        clamp: step.querySelector('.pdfpv-activity__said') ? getComputedStyle(step.querySelector('.pdfpv-activity__said')).webkitLineClamp : null,
      })),
    })),
    empty: box.querySelector('.pdfpv-empty') ? [text(box.querySelector('.pdfpv-empty__title')), text(box.querySelector('.pdfpv-empty__hint'))] : null,
    background: getComputedStyle(box).backgroundColor,
    color: getComputedStyle(box.querySelector('.pdfpv-activity__words, .pdfpv-empty') ?? box).color,
  }
}`
const steps = (list) => list?.days.flatMap((day) => day.steps) ?? []
const TABS = `(root) => {
  const r = root ? document.querySelector(root) : document
  const toggle = r.querySelector('.pdfpv-header [aria-label^="Toggle"][aria-label*=" panel"]:not([aria-label*="thumbnails"])')
  return {
    tabs: [...r.querySelectorAll('.pdfpv-rightpanel .pdfpv-tab')].map((t) => t.textContent.replace(/\\s+/g, ' ').trim()),
    toggle: toggle?.getAttribute('aria-label') ?? null,
    badge: toggle?.querySelector('.pdfpv-badge')?.textContent.trim() ?? null,
    // What screen readers call the panel: the box itself when it holds tabs, else the list shown in it
    panel: ((box) => box && (box.getAttribute('role') === 'none'
      ? [...box.querySelectorAll(':scope > aside')].find((list) => list.offsetParent)?.getAttribute('aria-label') ?? null
      : box.getAttribute('aria-label')))(r.querySelector('.pdfpv-rightpanel')),
    boxIsLandmark: r.querySelector('.pdfpv-rightpanel')?.getAttribute('role') !== 'none',
    comments: Boolean(r.querySelector('.pdfpv-comments')?.offsetParent),
  }
}`
// Days and times are in this browser's language, and in UTC (emulated below), so the days do not
// depend on where the tests run; the expected words are worked out in the page the same way.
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
  // The full viewer, with props that can change later: window.__props.theme = 'dark'
  window.__viewer = (props) => {
    window.__props = window.vue.reactive({ src: '/sample.pdf', user: { id: '7', name: 'Ana' }, ...props })
    window.__mount({ render: () => window.vue.h(window.lib.PdfAnnotatorViewer, { ref: 'viewer', ...window.__props }) })
  }
})
await page.evaluate(`window.__review = () => ${REVIEW}`)
page.problems.length = 0
const loaded = () => page.waitForSelector('#host .pdfpv-page[data-page-number="1"] canvas').then(() => wait(700))
const list = () => page.evaluate(`(${LIST})('#host')`)
const tabs = () => page.evaluate(`(${TABS})('#host')`)
const V = `window.__app._instance.refs.viewer.instance`
const run = (fn) => page.evaluate(`(${fn})(${V})`)
const clickStep = (n) => page.click(`#host .pdfpv-activity__step[data-step="${n}"]`)

// ===================== The full viewer: panel-tabs ['comments', 'activity'], the user is Ana (id 7) =====================
await page.evaluate(() => window.__viewer({ annotations: window.__review(), panelTabs: ['comments', 'activity'] })); await loaded()
s = await tabs()
check('two tabs: Comments with its count, Activity without one', JSON.stringify(s.tabs) === JSON.stringify(['Comments 5', 'Activity']), s.tabs)
check('the header button is named after the comments and counts the open ones', s.toggle === 'Toggle comments panel, 5' && s.badge === '5', s)
check('the panel is named "Comments and activity"', s.panel === 'Comments and activity' && s.boxIsLandmark, s.panel)
check('the Comments tab is open first; the Activity list is hidden', s.comments && (await list())?.shown === false, s)

await page.click('#host [data-panel-tab="activity"]'); await wait(300)
s = await list()
check('the Activity tab: the list shows, the comments hide', s?.shown && !(await tabs()).comments, s?.shown)
check('... no second title inside the tabs (the tab names it)', s?.title === null, s?.title)
const at = (d, h) => `2026-12-${d}T${String(h).padStart(2, '0')}:15:00.000Z`
const days = await page.evaluate((d) => d.map((iso) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })), [at(21, 9), at(22, 9), at(23, 9)])
check('three days, in order, named like "Mon, Dec 21"', JSON.stringify(s.days.map((d) => [d.key, d.name])) === JSON.stringify([['2026-12-21', days[0]], ['2026-12-22', days[1]], ['2026-12-23', days[2]]]), s.days.map((d) => [d.key, d.name]))
check('every step, in time order, numbered 1 to 15', JSON.stringify(steps(s).map((x) => `${x.kind} ${x.id}`)) === JSON.stringify(ORDER) && steps(s).every((x, i) => x.n === i + 1), steps(s).map((x) => `${x.n} ${x.kind} ${x.id}`))
check('... 6 on Monday, 4 on Tuesday, 5 on Wednesday', JSON.stringify(s.days.map((d) => d.steps.length)) === '[6,4,5]', s.days.map((d) => d.steps.length))
const one = steps(s)[0]
const time = await page.evaluate(([iso]) => [new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }), new Date(iso).toLocaleString()], [at(21, 9)])
check('a step: a face, who and what, the time; what was said in quotes', one.face && one.who === 'Ben' && one.words === 'Ben placed a comment on page 1' && one.time === time[0] && one.said === '“Can the title say what a mark is?”', one)
check("... the full date and time in the time's tooltip", one.timeTitle === time[1], one.timeTitle)
check('... each step is a button, in a list for its day', steps(s).every((x) => x.tag === 'BUTTON:button' && x.inList === 'LI<OL'), [one.tag, one.inList])
s = steps(s)
check('a mark and its first comment by the same person: one step', s[1].words === 'Ben highlighted “Thursday at 10:30” on page 2' && s[1].said === '“Is the time still right?”', s[1])
check('a text change says its words; nothing was said', s[2].words === 'Sam suggested “receive” for “recieve” on page 2' && s[2].said === null, s[2])
check('"You" for the user (Ana)', s[3].who === 'You' && s[3].words === "You answered on page 1" && s[3].said === "“Good idea. I'll add a line under it.”", s[3])
check('a drawing answered by someone else: two steps', s[4].words === 'Sam drew a rectangle on page 3' && s[4].said === null && s[5].words === 'Ben answered on page 3', [s[4], s[5]])
check('a page comment and a resolve', s[7].words === 'You commented on page 3' && s[9].words === 'You resolved a comment on page 2' && s[9].said === null, [s[7], s[9]])
check('what was said shows at most 2 lines', s[8].said.startsWith('“Could the four ways be a picture?') && s[8].clamp === '2', [s[8].said, s[8].clamp])

await clickStep(9); await wait(900)
s = await run(`(p) => ({ selected: p.state.selectedId, page: p.state.currentPage })`)
check('a click goes to the mark and selects it', s.selected === 'e1' && s.page === 4, s)
check('... the Activity tab stays open', (await list()).shown && !(await tabs()).comments)
await clickStep(8); await wait(900)
s = await run(`(p) => ({ selected: p.state.selectedId, page: p.state.currentPage })`)
check('a page comment: goes to its page and selects it', s.selected === 'p3' && s.page === 3, s)
await clickStep(10); await wait(900)
s = steps(await list()).filter((x) => x.selected).map((x) => x.n)
check('the steps of the selected mark are marked: the highlight on page 2 (made, answered, resolved)', JSON.stringify(s) === '[2,7,10]', s)
await run(`(p) => p.selectAnnotation('c5')`); await wait(200)
s = steps(await list()).filter((x) => x.selected).map((x) => x.n)
check('... also when it is selected somewhere else', JSON.stringify(s) === '[11,13]', s)

// New steps show up as they happen
await run(`(p) => { p.selectAnnotation(null); return p.addReply('c1', 'Done: the line is there.') }`); await wait(300)
s = await list()
const today = await page.evaluate(() => new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }))
check('a new reply: a new step at the end, under today', s.days.length === 4 && s.days[3].name === today && steps(s).at(-1).n === 16 && steps(s).at(-1).words === 'You answered on page 1' && steps(s).at(-1).said === '“Done: the line is there.”', s.days.at(-1))
await run(`(p) => p.deleteReply('c1', p.getAnnotation('c1').replies.at(-1).id)`); await wait(300)
check('... deleted: its step goes too', steps(await list()).length === 15 && (await list()).days.length === 3)

await page.evaluate(() => { window.__props.theme = 'dark' }); await wait(400)
s = await list()
const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number)
check('dark theme: the list is dark, its words light', rgb(s.background).every((c) => c < 90) && rgb(s.color).every((c) => c > 150), [s.background, s.color])
check('no warnings or errors', page.problems.length === 0, page.problems)
page.problems.length = 0

// ===================== Off by default; on its own; empty =====================
await page.evaluate(() => window.__viewer({ annotations: window.__review() })); await loaded()
s = await tabs()
check('panel-tabs left out: no Activity list, no tabs', (await list()) === null && s.tabs.length === 0 && s.comments, s)

await page.evaluate(() => window.__viewer({ annotations: window.__review(), panelTabs: ['activity'] })); await loaded()
s = await tabs()
check("panel-tabs ['activity']: only the list, no tabs; the header button names it, with no count", s.tabs.length === 0 && !s.comments && s.toggle === 'Toggle activity panel' && s.badge === null && s.panel === 'Activity', s)
check('... the box around the one list is no landmark of its own, so "Activity" is said once', !s.boxIsLandmark, s)
s = await list()
check('... with its title "Activity" and its 15 steps', s?.shown && s.title === 'Activity' && steps(s).length === 15, s && [s.title, steps(s).length])

await page.evaluate(() => window.__viewer({ annotations: [], panelTabs: ['activity'] })); await loaded()
s = await list()
check('nothing yet: says so, and what will show', s.days.length === 0 && JSON.stringify(s.empty) === JSON.stringify(['Nothing has happened yet', 'New marks and replies show here, with their time.']), s.empty)
// From code, the author is the one given (none: "Anonymous")
await run(`(p) => p.addAnnotation({ type: 'rectangle', pageNumber: 2, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 }, author: { id: '7', name: 'Ana' } })`); await wait(300)
s = await list()
check('... the first mark drawn shows up, by "You"', s.empty === null && steps(s).length === 1 && steps(s)[0].words === 'You drew a rectangle on page 2', s)
check('no warnings or errors', page.problems.length === 0, page.problems)
page.problems.length = 0

// ===================== <PdfActivity> next to <PdfPages> =====================
await page.evaluate(() => window.__mount({
  setup() {
    const { h } = window.vue
    window.__a = window.lib.provideAnnotator(window.lib.createPdfAnnotator({ src: '/sample.pdf', annotations: window.__review(), user: { id: 9, name: 'Sam' } }))
    return () => h('div', { style: 'display: flex; height: 800px' }, [h(window.lib.PdfPages, { style: 'flex: 1' }), h(window.lib.PdfActivity, { style: 'width: 320px' })])
  },
})); await loaded()
s = await list()
check('<PdfActivity>: its title and every step', s?.shown && s.title === 'Activity' && steps(s).length === 15, s && [s.title, steps(s).length])
check('... "You" for the user (Sam, an id as a number)', steps(s)[2].words === 'You suggested “receive” for “recieve” on page 2' && steps(s)[0].who === 'Ben', steps(s)[2])
await clickStep(13); await wait(900)
s = await page.evaluate(() => ({ selected: window.__a.state.selectedId, page: window.__a.state.currentPage }))
check('... a click goes to the mark', s.selected === 'c5' && s.page === 5, s)

check('no warnings or errors', page.problems.length === 0, page.problems)
await page.close()
await browser.close()
process.exit(failures ? 1 : 0)
