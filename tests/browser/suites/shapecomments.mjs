// Comments on shapes: the Comment button, comment-after-draw, the reply badges.
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
// This suite checks the annotation list too: switch on its tab (not shown by default), and open it.
await page.evaluate(() => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.startsWith('Annotations tab')).click())
await new Promise((r) => setTimeout(r, 300))
await page.click('[data-panel-tab="annotations"]')
await new Promise((r) => setTimeout(r, 200))
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn, arg) => page.evaluate(`(${fn})(${P}, ${JSON.stringify(arg ?? null)})`)
const clickButton = (text) => page.evaluate((t) => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.includes(t)).click(), text)
const ctrl = async (key) => { await page.keyboard.down('Control'); await page.keyboard.press(key); await page.keyboard.up('Control'); await wait() }
const replies = (id) => run((p, id) => p.getAnnotation(id)?.replies.map((r) => ({ text: r.text, who: r.author?.name })) ?? null, id)
const lastId = () => run((p) => p.state.annotations.at(-1)?.id)
const dom = () => page.evaluate(() => {
  const box = document.querySelector('.pdfpv-note')
  return {
    box: box ? { label: box.getAttribute('aria-label'), focused: document.activeElement?.hasAttribute('data-note-field'), placeholder: box.querySelector('textarea').placeholder } : null,
    menu: [...document.querySelectorAll('.pdfpv-selmenu [data-menu-action]')].map((b) => [...b.querySelectorAll('span')].map((x) => x.textContent.trim()).join(' ')),
    badges: [...document.querySelectorAll('[data-comment-badge]')].map((b) => ({ id: b.dataset.commentBadge, text: b.textContent.trim(), resolved: b.classList.contains('is-resolved') })),
    commentsShown: Boolean(document.querySelector('.pdfpv-comments')?.offsetParent),
    selectedCard: document.querySelector('.pdfpv-thread.is-selected')?.dataset.conversationId ?? null,
  }
})

await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select'); p.setLayoutMode('continuous'); p.goToPage(1)
  await p.addAnnotation({ id: 'box', type: 'rectangle', pageNumber: 1, geometry: { x: 0.15, y: 0.45, width: 0.3, height: 0.1 } })
  p.selectAnnotation(null)
})
await wait(300)
const pageBox = await page.evaluate(() => { const r = document.querySelector('.pdfpv-page[data-page-number="1"]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
const at = (fx, fy) => ({ x: pageBox.x + pageBox.w * fx, y: pageBox.y + pageBox.h * fy })
async function drag(from, to) { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); await wait(400) }

// ----- The Comment button -----
await run((p) => p.selectAnnotation('box'))
await wait(300)
let s = await dom()
check('a shape without replies: the menu has Comment, not Reply', s.menu.some((t) => t === 'Comment') && !s.menu.some((t) => t.startsWith('Reply')), s.menu)
check('no badge while it has no replies', s.badges.length === 0, s.badges)
await page.click('.pdfpv-selmenu [data-menu-action="comment"]')
await wait(300)
s = await dom()
check('Comment opens the box on the page, focused, named "Comment"', s.box?.label === 'Comment' && s.box.focused && s.box.placeholder === 'Add a comment…', s.box)
check('the Comments tab did not open for it', !s.commentsShown, s)
const boxRect = await page.$eval('.pdfpv-note', (e) => e.getBoundingClientRect().toJSON())
const shapeRect = await page.$eval('[data-annotation-id="box"]', (e) => e.getBoundingClientRect().toJSON())
const below = boxRect.top >= shapeRect.bottom - 2 && boxRect.top - shapeRect.bottom < 60
const above = boxRect.bottom <= shapeRect.top + 2 && shapeRect.top - boxRect.bottom < 60
check('the box sits next to the shape (below, or above when there is no room)', below || above, { boxRect, shapeRect })
await page.keyboard.type('Make this box smaller')
await page.keyboard.press('Enter')
await wait(300)
check('Enter saves it as the first reply, by the user', JSON.stringify(await replies('box')) === JSON.stringify([{ text: 'Make this box smaller', who: 'Ana' }]), await replies('box'))
s = await dom()
check('the shape gets a badge with 1', s.badges.length === 1 && s.badges[0].id === 'box' && s.badges[0].text === '1', s.badges)
check('the box is closed; the menu now says Reply, without a number (nobody has answered)', !s.box && s.menu.includes('Reply'), s)
const badge = await page.$eval('[data-comment-badge="box"]', (e) => ({ ...e.getBoundingClientRect().toJSON(), pageRight: e.closest('.pdfpv-page').getBoundingClientRect().right }))
check('the badge is in the page\'s right margin, level with the top of the shape', Math.abs(badge.right - (badge.pageRight - 8)) < 2 && Math.abs(badge.y + badge.height / 2 - shapeRect.top) < 4 && badge.x > shapeRect.right, { badge, shapeRect })

// ----- Undo -----
await page.focus('.pdfpv-pages')
await ctrl('z')
await wait(200)
s = await dom()
check('Ctrl+Z removes the comment, and its badge', (await replies('box')).length === 0 && s.badges.length === 0, s.badges)
await ctrl('y')
await wait(200)
check('Ctrl+Y brings it back', (await replies('box')).length === 1 && (await dom()).badges.length === 1)

// ----- Esc and an empty box save nothing -----
await page.click('.pdfpv-selmenu [data-menu-action="reply"]')
await wait(300)
s = await dom()
check('Reply with a comments panel: the Comments tab opens (not the box)', s.commentsShown && !s.box && s.selectedCard === 'box', s)
await page.click('[data-panel-tab="annotations"]')
await run((p) => p.selectAnnotation('box'))
await wait(200)
await run((p) => p.addAnnotation({ id: 'oval', type: 'ellipse', pageNumber: 1, geometry: { x: 0.55, y: 0.45, width: 0.2, height: 0.1 } }))
await run((p) => p.selectAnnotation('oval'))
await wait(300)
await page.click('.pdfpv-selmenu [data-menu-action="comment"]')
await wait(200)
await page.keyboard.type('Not this')
await page.keyboard.press('Escape')
await wait(200)
s = await dom()
check('Esc closes the box without a reply; the shape stays selected', !s.box && (await replies('oval')).length === 0 && (await run((p) => p.state.selectedId)) === 'oval', s)

// ----- Clicking a badge -----
await run((p) => p.selectAnnotation(null))
await wait(200)
await page.click('[data-comment-badge="box"]')
await wait(400)
s = await dom()
check('a click on the badge selects the shape and opens its conversation', s.commentsShown && s.selectedCard === 'box' && (await run((p) => p.state.selectedId)) === 'box', s)
const geometryBefore = await run((p) => p.getAnnotation('box').geometry)
await drag({ x: badge.x + badge.width / 2, y: badge.y + badge.height / 2 }, { x: badge.x + 80, y: badge.y + 60 })
check('dragging from the badge does not move the shape', JSON.stringify(await run((p) => p.getAnnotation('box').geometry)) === JSON.stringify(geometryBefore))

// ----- Resolved badge -----
await run((p) => p.resolve('box'))
await wait(200)
s = await dom()
check('a resolved conversation: a green badge with a tick', s.badges[0]?.resolved, s.badges)
await run((p) => p.reopen('box'))

// ----- Many comments: the badge stops at 99+ -----
await run(async (p) => {
  const many = (n, id) => Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, author: { id: '8', name: 'Ben' }, text: `Comment ${i}`, createdAt: '2026-01-06T10:00:00.000Z' }))
  await p.addAnnotation({ id: 'c99', type: 'rectangle', pageNumber: 1, geometry: { x: 0.6, y: 0.1, width: 0.1, height: 0.05 }, replies: many(99, 'a') })
  await p.addAnnotation({ id: 'c150', type: 'rectangle', pageNumber: 1, geometry: { x: 0.6, y: 0.2, width: 0.1, height: 0.05 }, replies: many(150, 'b') })
})
await wait(300)
s = await page.evaluate(() => ['c99', 'c150'].map((id) => { const b = document.querySelector(`[data-comment-badge="${id}"]`); return [b?.textContent.trim(), b?.title] }))
check('99 comments: the badge says 99; 150: it says 99+, its title the real number', JSON.stringify(s) === JSON.stringify([['99', '99 comments'], ['99+', '150 comments']]), s)
await run((p) => { p.deleteAnnotation('c99'); p.deleteAnnotation('c150') })
await wait(200)

// ----- comment-after-draw (on by default in the viewer) -----
const tool = () => run((p) => ({ tool: p.state.activeTool, kept: p.state.toolKept, selected: p.state.selectedId }))
await run((p) => { p.selectAnnotation(null); p.setTool('rectangle') })
await wait(200)
await drag(at(0.15, 0.6), at(0.3, 0.65))
s = await dom()
const drawn = await lastId()
check('comment-after-draw (the default): drawing a rectangle opens the box for it', s.box?.label === 'Comment' && s.box.focused && (await run((p) => p.getAnnotation(p.state.annotations.at(-1).id).type)) === 'rectangle', s.box)
let t = await tool()
check('the tool went back to Select, with the new rectangle selected', t.tool === 'select' && t.selected === drawn, t)
await page.keyboard.type('New box')
await page.keyboard.press('Enter')
await wait(300)
check('the typed text is its first reply', JSON.stringify(await replies(drawn)) === JSON.stringify([{ text: 'New box', who: 'Ana' }]), await replies(drawn))
await page.click('[data-tool="rectangle"]', { count: 2 })
await wait(200)
await drag(at(0.5, 0.6), at(0.65, 0.65))
const second = await lastId()
t = await tool()
check('a kept tool (double-click): the next drawing asks again and the tool stays', (await dom()).box?.label === 'Comment' && second !== drawn && t.tool === 'rectangle' && t.kept, t)
await page.keyboard.press('Escape')
await wait(200)
check('Esc skips it: the shape stays, without replies', (await replies(second))?.length === 0 && !(await dom()).box)

await run((p) => p.setTool('highlight'))
await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span')
await wait(200)
const word = await page.$$eval('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span', (els) => { const e = els.filter((x) => x.textContent.trim())[1]; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
await page.mouse.move(word.x + 1, word.y + word.h / 2); await page.mouse.down()
await page.mouse.move(word.x + word.w - 1, word.y + word.h / 2, { steps: 10 }); await page.mouse.up()
await wait(400)
s = await dom()
check('marking words with the highlight tool asks too, then goes back to Select', s.box?.label === 'Comment' && (await run((p) => p.state.annotations.at(-1).type)) === 'highlight' && (await tool()).tool === 'select', s.box)
await page.keyboard.press('Escape')

await clickButton('Comment after drawing')
await run((p) => p.setTool('rectangle'))
await wait(200)
const before = await lastId()
await drag(at(0.75, 0.3), at(0.9, 0.36))
check('comment-after-draw off: drawing opens no box', !(await dom()).box && (await lastId()) !== before)
await clickButton('Comment after drawing')
await run((p) => p.setTool('select'))

// ----- comment-badges off -----
await clickButton('Reply badges')
await wait(200)
check('comment-badges off: no badges', (await dom()).badges.length === 0)
await clickButton('Reply badges')
await wait(200)
check('on again: the badges are back (the two shapes with replies)', (await dom()).badges.length === 2, (await dom()).badges)

// ----- Read-only and locked -----
await run((p) => { p.setReadOnly(true); p.selectAnnotation('box') })
await wait(300)
s = await dom()
check('read-only: no Comment or Reply button, the badge still shows', !s.menu.some((t) => t === 'Comment' || t.startsWith('Reply')) && s.badges.length === 2, s)
await run((p) => p.setReadOnly(false))
await run(async (p) => { await p.updateAnnotation('oval', { readOnly: true }); p.selectAnnotation('oval') })
await wait(300)
check('a locked shape: no Comment button', !(await dom()).menu.includes('Comment'), (await dom()).menu)

// ----- Without a comments panel (building blocks): Reply opens the box on the page -----
const page2 = await (await browser.createBrowserContext()).newPage()
page2.on('pageerror', (e) => problems.push(`[pageerror blocks] ${e.message}`))
await page2.goto(`${BASE}/#/blocks`, { waitUntil: 'networkidle0' })
const B = 'document.querySelector("#app").__vue_app__._instance.refs.viewer.annotator'
await page2.evaluate(`(async (p) => {
  await p.clearAnnotations()
  await p.addAnnotation({ id: 'b2', type: 'rectangle', pageNumber: 1, geometry: { x: 0.2, y: 0.3, width: 0.2, height: 0.1 }, replies: [{ text: 'First', author: { id: '8', name: 'Ben' } }] })
  p.selectAnnotation('b2')
})(${B})`)
await page2.waitForSelector('.pdfpv-selmenu [data-menu-action="reply"]', { timeout: 5000 }).catch(() => {})
await page2.click('.pdfpv-selmenu [data-menu-action="reply"]').catch(() => {})
await wait(300)
s = await page2.evaluate(() => document.querySelector('.pdfpv-note')?.getAttribute('aria-label') ?? null)
check('no comments panel: Reply opens the box on the page, named "Reply"', s === 'Reply', s)
await page2.keyboard.type('Second')
await page2.keyboard.press('Enter')
await wait(300)
s = await page2.evaluate(`${B}.getAnnotation('b2').replies.map((r) => r.text)`)
check('it is added as the next reply', JSON.stringify(s) === '["First","Second"]', s)
await page2.evaluate(`${B}.selectAnnotation(null)`)
await wait(200)
await page2.click('[data-comment-badge="b2"]')
await wait(300)
check('no panel: a click on the badge selects the shape', (await page2.evaluate(`${B}.state.selectedId`)) === 'b2')

check('no errors or warnings in the console', problems.length === 0, problems)
await browser.close()
process.exit(failures ? 1 : 0)
