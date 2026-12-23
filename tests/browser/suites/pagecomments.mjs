// Page comments: the box under the comments ("Comment on page 3…"), their cards, and what they are not.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn, arg) => page.evaluate(`(${fn})(${P}, ${JSON.stringify(arg ?? null)})`)
const clickButton = (text) => page.evaluate((t) => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith(t)).click(), text)
const FIELD = '[data-page-comment-box] [data-reply-field]'
const box = () => page.evaluate((f) => { const e = document.querySelector(f); return e ? { placeholder: e.placeholder, post: !document.querySelector('[data-page-comment-box] [data-reply-action="save"]').disabled } : null }, FIELD)
const pageComments = () => run((p) => p.state.annotations.filter((a) => a.type === 'page-comment').map((a) => ({ id: a.id, page: a.pageNumber, text: a.content.text, geometry: a.geometry, who: a.author?.name ?? null, replies: a.replies.length, resolved: Boolean(a.resolved) })))
const card = (id) => page.evaluate((id) => {
  const c = document.querySelector(`.pdfpv-comments [data-conversation-id="${id}"]`)
  if (!c) return null
  return {
    where: c.querySelector('.pdfpv-thread__where')?.textContent.trim(),
    text: c.querySelector('[data-opening-comment]')?.textContent.trim() ?? null,
    name: c.querySelector('.pdfpv-thread__line strong')?.textContent.trim(),
    selected: c.classList.contains('is-selected'),
    canEdit: Boolean(c.querySelector('.pdfpv-thread__actions [data-reply-action="edit"]')),
  }
}, id)
const inCard = (id, selector) => page.evaluate((id, s) => document.querySelector(`.pdfpv-comments [data-conversation-id="${id}"] ${s}`)?.click(), id, selector)

await run(async (p) => { await p.clearAnnotations(); p.clearHistory(); p.setTool('select'); p.setLayoutMode('continuous'); p.goToPage(1) })
await wait(400)

// ----- The box -----
let s = await box()
check('the full viewer: a box under the comments, "Comment on page 1…", Post off while empty', s?.placeholder === 'Comment on page 1…' && !s.post, s)
await run((p) => p.goToPage(2)); await wait(600)
check('it follows the page being read', (await box())?.placeholder === 'Comment on page 2…', await box())
await page.click(FIELD)
await page.keyboard.type('Check the dates')
await page.keyboard.press('Enter'); await wait(400)
let list = await pageComments()
const first = list[0]?.id
check('Enter posts a page comment: page 2, the text, the author, no geometry', list.length === 1 && list[0].page === 2 && list[0].text === 'Check the dates' && list[0].who === 'Ana' && list[0].geometry === null, list)
check('the box is empty again', (await page.$eval(FIELD, (e) => e.value)) === '')
s = await card(first)
check('its card: "Page 2", the text, named after its author, selected', s?.where === 'Page 2' && s.text === 'Check the dates' && s.name === 'Ana' && s.selected, s)
s = await page.evaluate((id) => ({
  onPage: Boolean(document.querySelector(`.pdfpv-pages [data-annotation-id="${id}"], .pdfpv-page [data-annotation-id="${id}"]`)),
  menu: Boolean(document.querySelector('.pdfpv-selmenu')),
  badge: Boolean(document.querySelector(`[data-comment-badge="${id}"]`)),
}), first)
check('nothing on the page: no shape, no menu, no badge', !s.onPage && !s.menu && !s.badge, s)

await run((p) => p.undo()); await wait()
check('one Undo takes it away', (await pageComments()).length === 0)
await run((p) => p.redo()); await wait()
check('Redo brings it back', (await pageComments()).length === 1)

// ----- A conversation like any other -----
await run((p, id) => p.selectAnnotation(id), first); await wait(300)
await page.click(`.pdfpv-comments [data-conversation-id="${first}"] .pdfpv-replies ~ .pdfpv-replybox [data-reply-field], .pdfpv-comments [data-conversation-id="${first}"] > .pdfpv-replybox [data-reply-field]`)
check('its reply box asks for a reply', (await page.$eval(`.pdfpv-comments [data-conversation-id="${first}"] > .pdfpv-replybox [data-reply-field]`, (e) => e.placeholder)) === 'Reply…')
await page.keyboard.type('Fixed them'); await page.keyboard.press('Enter'); await wait(300)
await inCard(first, '[data-thread-action="resolve"]'); await wait(300)
list = await pageComments()
check('answered and resolved', list[0].replies === 1 && list[0].resolved, list)
await page.click('.pdfpv-comments [data-filter="all"]'); await wait()

// ----- Its author changes or deletes it -----
check('its author sees edit and delete', (await card(first))?.canEdit)
await inCard(first, '.pdfpv-thread__actions [data-reply-action="edit"]'); await wait()
await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control')
await page.keyboard.type('Check the dates on page 2'); await page.keyboard.press('Enter'); await wait(300)
check('edit: the new text is saved', (await pageComments())[0]?.text === 'Check the dates on page 2', await pageComments())

await run(async (p) => p.addAnnotation({ id: 'ben', type: 'page-comment', pageNumber: 1, content: { text: 'From Ben' }, author: { id: '8', name: 'Ben' } }))
await wait(300)
check('someone else\'s page comment: no edit or delete', (await card('ben'))?.canEdit === false, await card('ben'))

await inCard(first, '.pdfpv-thread__actions [data-reply-action="delete"]'); await wait(300)
check('delete: the page comment is gone, no empty card', (await pageComments()).every((c) => c.id !== first) && !(await card(first)))
await run((p) => p.undo()); await wait(300)

// ----- Order and the click on a card -----
await run(async (p) => p.addAnnotation({ id: 'pin', type: 'comment', pageNumber: 1, geometry: { x: 0.3, y: 0.05 }, content: { text: 'A pin' } }))
await wait(300)
s = await page.$$eval('.pdfpv-comments [data-conversation-id]', (els) => els.map((e) => e.dataset.conversationId))
check('order: by page; on a page, the page comment before what is placed on it', s.indexOf('ben') < s.indexOf('pin') && s.indexOf('pin') < s.indexOf(first), s)
await run((p) => p.goToPage(3)); await wait(600)
await inCard('ben', '[data-thread-action="select"]'); await wait(800)
s = await run((p) => ({ page: p.state.currentPage, selected: p.state.selectedId }))
check('a click on its card goes to its page and selects it', s.page === 1 && s.selected === 'ben', s)
s = await page.evaluate(() => document.querySelector('.pdfpv-stylebar')?.textContent.includes('Page comment') ?? false)
check('the style bar has nothing for it', !s)

// ----- A hook can refuse it -----
await run((p) => { window.__stop = p.addHook('before-create', (a) => (a.type === 'page-comment' && a.content.text === 'no' ? false : undefined)) })
const count = (await pageComments()).length
await page.click(FIELD); await page.keyboard.type('no'); await page.keyboard.press('Enter'); await wait(300)
check('a before-create hook refuses it: nothing posted', (await pageComments()).length === count)
await page.evaluate(() => window.__stop())

// ----- The annotation list -----
await clickButton('Annotations tab'); await wait(300)
await page.click('[data-panel-tab="annotations"]'); await wait(300)
s = await page.evaluate(() => document.querySelector('.pdfpv-annotations:not(.pdfpv-comments)')?.textContent ?? '')
check('the Annotations tab lists it as "Page comment"', s.includes('Page comment'), s.slice(0, 200))
await page.click('[data-panel-tab="comments"]'); await wait(300)

// ----- When there is no box -----
await clickButton('Viewer read-only'); await wait(300)
check('read-only: no box', !(await box()))
await clickButton('Viewer read-only'); await wait(300)
await clickButton('Page comments'); await wait(300)
check('page-comments off: no box', !(await box()))
await clickButton('Page comments'); await wait(300)
check('on again: the box is back', Boolean(await box()))

// ----- <PdfComments> as a building block: off unless asked -----
s = await page.evaluate(async () => {
  const vueUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/vue.js'))
  const { createApp, h } = await import(vueUrl)
  const { PdfComments } = await import(`${window.__SRC}index.js`)
  const annotator = document.querySelector('#app').__vue_app__._instance.refs.viewer.instance
  const result = {}
  for (const pageComments of [undefined, true]) {
    const host = document.createElement('div'); host.style.height = '400px'; document.body.append(host)
    const app = createApp({ render: () => h(PdfComments, { annotator, pageComments }) })
    app.mount(host)
    await new Promise((r) => setTimeout(r, 100))
    result[String(pageComments)] = Boolean(host.querySelector('[data-page-comment-box]'))
    app.unmount(); host.remove()
  }
  return result
})
check('<PdfComments>: no box by default, a box with page-comments', s.undefined === false && s.true === true, s)

check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
