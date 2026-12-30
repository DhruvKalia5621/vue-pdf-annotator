// Comments with replies: the Comments tab, <PdfComments>, the Reply button, panel-tabs.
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
const ctrl = async (key) => { await page.keyboard.down('Control'); await page.keyboard.press(key); await page.keyboard.up('Control'); await wait() }
const clickButton = (text) => page.evaluate((t) => [...document.querySelectorAll('.demo__action')].find((b) => b.textContent.includes(t)).click(), text)

/** What the right panel shows. */
const panel = () => page.evaluate(() => {
  const visible = (el) => Boolean(el && el.offsetParent)
  const comments = document.querySelector('.pdfpv-comments')
  return {
    // "comments* 2": the tab, * when open, and its number (none when there is nothing to count)
    tabs: [...document.querySelectorAll('[data-panel-tab]')].map((t) => `${t.dataset.panelTab}${t.getAttribute('aria-selected') === 'true' ? '*' : ''} ${t.querySelector('.pdfpv-count')?.textContent ?? ''}`.trim()),
    listShown: visible(document.querySelector('.pdfpv-rightpanel > .pdfpv-annotations:not(.pdfpv-comments)')),
    listMounted: Boolean(document.querySelector('.pdfpv-rightpanel > .pdfpv-annotations:not(.pdfpv-comments)')),
    commentsShown: visible(comments),
    commentsHeader: visible(comments?.querySelector('.pdfpv-annotations__header')),
    commentsTitle: visible(comments?.querySelector('.pdfpv-annotations__title')),
    commentsSummary: visible(comments?.querySelector('[data-action="summary"]')),
    filters: [...document.querySelectorAll('[data-filter]')].map((b) => `${b.dataset.filter}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''} ${b.querySelector('span')?.textContent ?? ''}`.trim()),
    zeros: [...document.querySelectorAll('.pdfpv-count, [data-filter] span')].filter((e) => e.textContent.trim() === '0').length,
    cards: [...document.querySelectorAll('.pdfpv-thread')].map((c) => ({
      id: c.dataset.conversationId,
      selected: c.classList.contains('is-selected'),
      resolved: c.classList.contains('is-resolved'),
      who: c.querySelector('.pdfpv-thread__line strong')?.textContent ?? null,
      quote: c.querySelector('.pdfpv-thread__quote')?.textContent ?? null,
      text: c.querySelector('.pdfpv-thread__text')?.textContent.trim() ?? '',
      replies: [...c.querySelectorAll('.pdfpv-reply')].map((r) => ({ text: r.querySelector('.pdfpv-reply__text')?.textContent ?? null, who: r.querySelector('strong').textContent, edit: Boolean(r.querySelector('[data-reply-action="edit"]')), meta: r.querySelector('.pdfpv-thread__meta').textContent.replace(/\s+/g, ' ').trim() })),
      box: Boolean(c.querySelector(':scope > .pdfpv-replybox')),
      resolve: c.querySelector('[data-thread-action="resolve"]')?.getAttribute('aria-label') ?? null,
      resolvedLine: c.querySelector('.pdfpv-thread__resolved')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
    })),
    empty: comments?.querySelector('.pdfpv-empty__title')?.textContent.trim() ?? null,
    focus: document.activeElement?.hasAttribute('data-reply-field') ? `reply:${document.activeElement.closest('[data-conversation-id]')?.dataset.conversationId}` : document.activeElement?.className,
    menu: [...document.querySelectorAll('.pdfpv-selmenu [data-menu-action]')].map((b) => b.dataset.menuAction),
    toggle: document.querySelector('.pdfpv-header .pdfpv-iconbtn:last-child')?.getAttribute('aria-label'),
    badge: document.querySelector('.pdfpv-header .pdfpv-badge')?.textContent ?? null,
  }
})
const card = async (id) => (await panel()).cards.find((c) => c.id === id)

// A clean start: a comment pin with a note, a rectangle, a highlight, and a comment by someone else.
await run(async (p) => {
  await p.clearAnnotations(); p.clearHistory(); p.setReadOnly(false); p.setTool('select'); p.setLayoutMode('continuous')
  await p.addAnnotation({ id: 'pin', type: 'comment', pageNumber: 1, geometry: { x: 0.6, y: 0.2 }, content: { text: 'Is this the final title?' }, author: { id: '7', name: 'Ana' } })
  await p.addAnnotation({ id: 'box', type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.5, width: 0.3, height: 0.1 } })
  await p.addAnnotation({
    id: 'old', type: 'comment', pageNumber: 2, geometry: { x: 0.3, y: 0.3 }, content: { text: 'Check the date' }, author: { id: '8', name: 'Ben' },
    replies: [{ id: 'rb', author: { id: '8', name: 'Ben' }, text: 'Still open?', createdAt: '2026-01-05T10:00:00.000Z' }],
  })
  p.selectAnnotation(null)
  window.__ev = []; p.on('*', (n, payload, m) => window.__ev.push({ n, source: m.source, cause: m.cause }))
})
await wait(300)

// ----- By default: only the comments -----
let s = await panel()
check('by default: no tabs, no annotation list, the comments with their header', s.tabs.length === 0 && !s.listMounted && s.commentsShown && s.commentsHeader, s)
check('the header button is named after the comments and counts the open ones', s.toggle === 'Toggle comments panel, 2' && s.badge === '2', [s.toggle, s.badge])

// ----- The two tabs (panel-tabs: ['annotations', 'comments']) -----
// Added while the viewer is open: the Comments tab stays open, as it is still there.
await clickButton('Annotations tab')
await wait(400)
s = await panel()
check('adding the Annotations tab keeps the open Comments tab open', JSON.stringify(s.tabs) === JSON.stringify(['annotations 3', 'comments* 2']), s.tabs)
await page.click('[data-panel-tab="annotations"]')
await wait()
s = await panel()
check('two tabs with counts; the Annotations tab opens', JSON.stringify(s.tabs) === JSON.stringify(['annotations* 3', 'comments 2']), s.tabs)
check('the list shows; the comments are mounted but hidden', s.listShown && !s.commentsShown, s)
check('header button names the panel and counts annotations', s.toggle === 'Toggle annotations panel, 3' && s.badge === '3', [s.toggle, s.badge])
s = await page.evaluate(() => document.querySelector('.pdfpv-annot-item [data-reply-count]')?.textContent.replace(/\s+/g, ' ').trim())
check('the annotation list says "1 reply" on the row with a reply', s === '1 reply', s)

await page.click('[data-panel-tab="comments"]')
await wait()
s = await panel()
check('Comments tab: open, the list hidden', s.commentsShown && !s.listShown && s.tabs[1] === 'comments* 2', s.tabs)
check('inside tabs, no second title (the tab names it); the header keeps its Summary button', !s.commentsTitle && s.commentsSummary, s)
check('filters: Open is on, with counts; none beside Resolved, as nothing is resolved', JSON.stringify(s.filters) === JSON.stringify(['open* 2', 'resolved', 'all 2']), s.filters)
check('cards: the two pins, by page; the rectangle has no conversation yet', JSON.stringify(s.cards.map((c) => c.id)) === '["pin","old"]', s.cards)
const pin = s.cards[0]
check('a card shows the first note; no reply box until selected', pin.text === 'Is this the final title?' && !pin.box && pin.resolve === 'Resolve', pin)
const old = s.cards[1]
check("Ben's reply: name, a date, no edit buttons for Ana", old.replies.length === 1 && old.replies[0].who === 'Ben' && old.replies[0].text === 'Still open?' && !old.replies[0].edit && /\d/.test(old.replies[0].meta), old.replies)

// ----- Clicking a card selects the annotation -----
await page.click('[data-conversation-id="pin"] [data-thread-action="select"]')
await wait(500)
s = await run((p) => p.state.selectedId)
check('clicking a card selects its annotation', s === 'pin', s)
s = await card('pin')
check('the selected card is marked and has a reply box', s.selected && s.box, s)

// ----- Writing a reply -----
await page.click('[data-conversation-id="pin"] [data-reply-field]')
await page.keyboard.type('Yes, it is final')
await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift')
await page.keyboard.type('Thanks!')
await page.keyboard.press('Backspace') // must not delete the annotation
await page.keyboard.type('!')
await page.keyboard.press('Enter')
await wait(300)
s = await run((p) => p.getAnnotation('pin')?.replies.map((r) => ({ text: r.text, author: r.author })))
check('Enter sends the reply (Shift+Enter is a new line); Backspace in the field deletes no annotation', JSON.stringify(s) === JSON.stringify([{ text: 'Yes, it is final\nThanks!', author: { id: '7', name: 'Ana' } }]), s)
s = await run(() => window.__ev.filter((e) => e.n.startsWith('reply') || e.n === 'annotation-updated').map((e) => `${e.n}:${e.source}`))
check('events: annotation-updated, then reply-added, from the user', JSON.stringify(s) === JSON.stringify(['annotation-updated:user', 'reply-added:user']), s)
s = await card('pin')
check('the reply shows under the note, by Ana, "just now", with edit buttons', s.replies.length === 1 && s.replies[0].who === 'Ana' && s.replies[0].meta === 'just now' && s.replies[0].edit, s.replies)
s = await page.$eval('[data-conversation-id="pin"] [data-reply-field]', (f) => f.value)
check('the field is empty again', s === '', s)

// ----- Editing and deleting your own reply -----
await page.hover('[data-conversation-id="pin"] .pdfpv-reply')
await page.click('[data-conversation-id="pin"] [data-reply-action="edit"]')
await wait()
s = await page.evaluate(() => ({ value: document.activeElement?.value, editing: document.activeElement?.getAttribute('aria-label') }))
check('Edit opens a field with the text, focused', s.value === 'Yes, it is final\nThanks!' && s.editing === 'Edit reply', s)
await page.keyboard.press('Escape')
await wait()
s = await card('pin')
check('Esc cancels the edit (the annotation stays selected)', s.replies[0].text === 'Yes, it is final\nThanks!' && (await run((p) => p.state.selectedId)) === 'pin', s.replies)
await page.hover('[data-conversation-id="pin"] .pdfpv-reply')
await page.click('[data-conversation-id="pin"] [data-reply-action="edit"]')
await wait()
await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control')
await page.keyboard.type('Yes, final.')
await page.keyboard.press('Enter')
await wait(300)
s = await card('pin')
check('the edit is saved', s.replies[0].text === 'Yes, final.', s.replies)
await page.hover('[data-conversation-id="pin"] .pdfpv-reply')
await page.click('[data-conversation-id="pin"] [data-reply-action="delete"]')
await wait(300)
s = await run((p) => p.getAnnotation('pin').replies.length)
check('Delete removes the reply', s === 0, s)
await page.click('.pdfpv-page[data-page-number="1"]', { offset: { x: 5, y: 5 } }).catch(() => {})
await run((p) => p.selectAnnotation('pin'))
await page.focus('.pdfpv-pages')
await ctrl('z')
s = await run((p) => p.getAnnotation('pin').replies.map((r) => r.text))
check('Ctrl+Z brings the deleted reply back (each reply change is one undo step)', JSON.stringify(s) === '["Yes, final."]', s)

// ----- Comment and Reply buttons on the page -----
await page.click('[data-panel-tab="annotations"]')
await run((p) => p.selectAnnotation('box'))
await wait(300)
s = await panel()
check('a rectangle without replies: the menu has Comment (not Reply)', s.menu.includes('comment') && !s.menu.includes('reply'), s.menu)
await page.click('.pdfpv-selmenu [data-menu-action="comment"]')
await wait(300)
await page.keyboard.type('Make this box smaller')
await page.keyboard.press('Enter')
await wait(300)
await page.click('[data-panel-tab="comments"]')
await wait(200)
s = await panel()
check('the rectangle is a conversation now: the comment is its card\'s text, not a reply; the count follows', s.cards.some((c) => c.id === 'box' && c.text === 'Make this box smaller' && c.who === 'Ana' && c.replies.length === 0) && s.tabs[1] === 'comments* 3', s)
await page.click('[data-panel-tab="annotations"]')
await run((p) => { p.selectAnnotation(null); p.selectAnnotation('box') })
await wait(300)
s = await page.$eval('.pdfpv-selmenu [data-menu-action="reply"] .pdfpv-selmenu__count', (e) => e.textContent).catch(() => null)
check('then the menu has Reply, without a number: nobody has answered yet', s === null && (await panel()).menu.includes('reply'), s)
await page.click('.pdfpv-selmenu [data-menu-action="reply"]')
await wait(400)
s = await panel()
check('Reply opens the Comments tab at its card, cursor in the reply field', s.commentsShown && s.cards.some((c) => c.id === 'box' && c.box) && s.focus === 'reply:box', s)

// ----- Selecting on the page shows its card -----
await run((p) => p.selectAnnotation('old'))
await wait(300)
s = await card('old')
check('selecting an annotation marks its card', s.selected && s.box, s)

// ----- Resolving -----
await run((p) => p.selectAnnotation(null))
await wait()
await page.click('[data-conversation-id="pin"] [data-thread-action="resolve"]')
await wait(300)
s = await run((p) => p.getAnnotation('pin').resolved)
check('Resolve stores who and when', s?.by?.name === 'Ana' && !Number.isNaN(Date.parse(s.at)), s)
s = await panel()
check('with "Open", the resolved card goes away; counts follow', !s.cards.some((c) => c.id === 'pin') && JSON.stringify(s.filters) === JSON.stringify(['open* 2', 'resolved 1', 'all 3']), s)
await page.click('[data-filter="resolved"]')
await wait()
s = await panel()
check('"Resolved" shows it, with who resolved it and a Reopen button', s.cards.length === 1 && s.cards[0].resolved && s.cards[0].resolvedLine === 'Resolved by Ana' && s.cards[0].resolve === 'Reopen', s.cards)
await page.click('[data-conversation-id="pin"] [data-thread-action="resolve"]')
await wait(300)
s = await panel()
check('Reopen: the filter shows nothing resolved now', s.cards.length === 0 && s.empty === 'No resolved comments' && (await run((p) => p.getAnnotation('pin').resolved)) === null, s)
await page.click('[data-filter="all"]')
await wait()
s = await panel()
check('"All" shows every conversation', s.cards.length === 3, s.cards.map((c) => c.id))
s = await run(() => window.__ev.filter((e) => e.n === 'annotation-resolved' || e.n === 'annotation-reopened').map((e) => e.n))
check('events: annotation-resolved, annotation-reopened', JSON.stringify(s) === '["annotation-resolved","annotation-reopened"]', s)

// ----- Locked and read-only -----
await run(async (p) => { await p.updateAnnotation('old', { readOnly: true }); p.selectAnnotation('old') })
await wait(300)
s = await panel()
check('a locked annotation: no Reply button, no reply box, no Resolve', !s.menu.includes('reply') && !(await card('old')).box && (await card('old')).resolve === null, s)
await run((p) => { p.setReadOnly(true); p.selectAnnotation('pin') })
await wait(300)
s = await panel()
check('read-only viewer: replies still show; no box, no Resolve, no edit buttons', s.cards.length === 3 && s.cards.every((c) => !c.box && c.resolve === null && c.replies.every((r) => !r.edit)) && !s.menu.includes('reply'), s)
await run((p) => p.setReadOnly(false))

// ----- panel-tabs: back to only the comments -----
await clickButton('Annotations tab')
await wait(400)
s = await panel()
check("panel-tabs ['comments']: no tabs, no annotation list, the comments with their header", s.tabs.length === 0 && !s.listMounted && s.commentsShown && s.commentsHeader, s)
check('the header button counts the open conversations', s.toggle === 'Toggle comments panel, 3' && s.badge === '3', [s.toggle, s.badge])
await run((p) => p.selectAnnotation('box'))
await wait(300)
s = await panel()
check('the Reply button still works with comments only', s.menu.includes('reply'), s.menu)
await clickButton('Annotations tab')
await wait(400)
s = await panel()
check('back to both tabs', s.tabs.length === 2 && s.listMounted, s.tabs)

// ----- A theme -----
await page.evaluate(() => [...document.querySelectorAll('.demo__row button')].find((b) => b.textContent.trim() === 'dark').click())
await page.click('[data-panel-tab="comments"]')
await wait(300)
s = await page.evaluate(() => {
  // The conversations are one list on the panel (no card of their own): the panel carries the colour
  const panel = getComputedStyle(document.querySelector('.pdfpv-thread').closest('.pdfpv-comments'))
  const field = document.querySelector('[data-reply-field]')
  return { panel: panel.backgroundColor, field: field ? getComputedStyle(field).color : null }
})
check('dark theme: the comments use the theme colours', s.panel === 'rgb(29, 30, 33)' && s.field === 'rgb(232, 233, 235)', s)
await page.evaluate(() => [...document.querySelectorAll('.demo__row button')].find((b) => b.textContent.trim() === 'light').click())

// ----- The opening comment of a shape -----
// Ben drew the rectangle, Ana commented on it; on the highlight, Ben also answered.
await run(async (p) => {
  await p.addAnnotation({
    id: 'ben', type: 'rectangle', pageNumber: 1, author: { id: '8', name: 'Ben' }, geometry: { x: 0.55, y: 0.6, width: 0.2, height: 0.08 },
    replies: [{ id: 'o1', author: { id: '7', name: 'Ana' }, text: 'Make it blue', createdAt: '2026-01-06T10:00:00.000Z' }],
  })
  await p.addAnnotation({
    id: 'mark', type: 'highlight', pageNumber: 1, geometry: { rects: [{ x: 0.1, y: 0.75, width: 0.3, height: 0.02 }] }, content: { quote: 'some words' },
    replies: [
      { id: 'o2', author: { id: '7', name: 'Ana' }, text: 'Check these', createdAt: '2026-01-06T10:00:00.000Z' },
      { id: 'a2', author: { id: '8', name: 'Ben' }, text: 'Checked', createdAt: '2026-01-06T11:00:00.000Z' },
    ],
  })
  p.selectAnnotation('ben')
})
await page.click('[data-panel-tab="comments"]')
await wait(300)
s = await card('ben')
check('a commented shape: the card is named after who commented (not who drew it), the comment is its text, nothing under it', s.who === 'Ana' && s.text === 'Make it blue' && s.quote === null && s.replies.length === 0, s)
s = { menu: (await panel()).menu, count: await page.$('.pdfpv-selmenu__count'), badge: await page.$eval('[data-comment-badge="ben"]', (e) => [e.textContent.trim(), e.title]) }
check('its menu: Reply without a number; its badge counts the comment: 1', s.menu.includes('reply') && !s.count && s.badge[0] === '1' && s.badge[1] === '1 comment', { menu: s.menu, badge: s.badge })
await run((p) => p.selectAnnotation('mark'))
await wait(300)
s = await card('mark')
check('a commented highlight: the marked words as a quote, then the comment, then the one answer', s.who === 'Ana' && s.quote === '“some words”' && s.text === 'Check these' && s.replies.length === 1 && s.replies[0].text === 'Checked', s)
s = { count: await page.$eval('.pdfpv-selmenu [data-menu-action="reply"] .pdfpv-selmenu__count', (e) => e.textContent).catch(() => null), badge: await page.$eval('[data-comment-badge="mark"]', (e) => [e.textContent.trim(), e.title]) }
check('its menu counts the answers: Reply 1; its badge everything said: 2 comments', s.count === '1' && s.badge[0] === '2' && s.badge[1] === '2 comments', s)
await page.click('[data-panel-tab="annotations"]')
await wait(200)
s = await page.evaluate(() => document.querySelector('.pdfpv-annot-item.is-selected [data-reply-count]')?.textContent.replace(/\s+/g, ' ').trim())
check('the annotation list says "1 comment, 1 reply"', s === '1 comment, 1 reply', s)
await run((p) => p.selectAnnotation('ben'))
await wait(200)
s = await page.evaluate(() => document.querySelector('.pdfpv-annot-item.is-selected [data-reply-count]')?.textContent.replace(/\s+/g, ' ').trim())
check('and "1 comment" for the rectangle', s === '1 comment', s)
await page.click('[data-panel-tab="comments"]')
await wait(200)

// Its author edits the opening comment from the card, like a reply.
await page.click('[data-conversation-id="ben"] [data-reply-action="edit"]')
await wait()
s = await page.evaluate(() => ({ value: document.activeElement?.value, label: document.activeElement?.getAttribute('aria-label') }))
check('Edit comment opens a field with its text, focused', s.value === 'Make it blue' && s.label === 'Edit comment', s)
await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control')
await page.keyboard.type('Make it dark blue')
await page.keyboard.press('Enter')
await wait(300)
s = { card: await card('ben'), saved: await run((p) => p.getAnnotation('ben').replies.map((r) => r.text)) }
check('saved: still the opening comment (the first reply), marked "edited"', s.card.text === 'Make it dark blue' && JSON.stringify(s.saved) === '["Make it dark blue"]', s)

// Deleting it: the answer after it starts the conversation now.
await run((p) => p.selectAnnotation('mark'))
await wait(300)
await page.click('[data-conversation-id="mark"] [data-reply-action="delete"]')
await wait(300)
s = await card('mark')
check('deleting the opening comment: the next reply becomes it', s.who === 'Ben' && s.text === 'Checked' && s.replies.length === 0, s)
check('only the author of the opening comment gets Edit and Delete for it', !(await page.$('[data-conversation-id="mark"] .pdfpv-thread__actions')), s)
await run((p) => { p.deleteAnnotation('ben'); p.deleteAnnotation('mark') })
await wait(200)

// ----- A narrow viewer: the panel floats over the pages, the blocks stay inside it -----
await page.setViewport({ width: 700, height: 900 })
await wait(400)
s = await page.evaluate(() => {
  const panelBox = getComputedStyle(document.querySelector('.pdfpv-rightpanel'))
  const inner = getComputedStyle(document.querySelector('.pdfpv-comments'))
  return { panel: panelBox.position, inner: inner.position }
})
check('narrow: the right panel floats, the block inside it does not', s.panel === 'absolute' && s.inner === 'static', s)
await page.setViewport({ width: 1500, height: 1000 })

// ----- The look: avatars, the send button, a field that grows -----
await run(async (p) => {
  p.setReadOnly(false)
  await p.clearAnnotations()
  await p.addAnnotation({ id: 'look', type: 'rectangle', pageNumber: 1, geometry: { x: 0.2, y: 0.2, width: 0.2, height: 0.1 },
    replies: [{ text: 'First', author: { id: '8', name: 'Ben Carter' } }, { text: 'Second', author: { id: '7', name: 'Ana' } }, { text: 'Third', author: { id: '8', name: 'Ben Carter' } }, { text: 'Who?', author: null }] })
  p.selectAnnotation('look')
})
await wait(400)
let look = await page.evaluate(() => {
  const card = document.querySelector('[data-conversation-id="look"]')
  const avatar = (el) => ({ text: el.textContent.trim(), bg: getComputedStyle(el).backgroundColor, hidden: el.getAttribute('aria-hidden') })
  return {
    starter: avatar(card.querySelector('.pdfpv-thread__avatar')),
    replies: [...card.querySelectorAll('.pdfpv-reply__avatar')].map(avatar),
    nobodyHasIcon: Boolean(card.querySelectorAll('.pdfpv-reply__avatar')[2]?.querySelector('svg')),
  }
})
check('avatars: initials of who wrote it ("BC", "A"), hidden from screen readers', look.starter.text === 'BC' && look.replies[0].text === 'A' && look.starter.hidden === 'true', look)
check('the same person keeps the same colour; another person gets another', look.starter.bg === look.replies[1].bg && look.starter.bg !== look.replies[0].bg, look)
check('a reply without an author: a person icon, no letters', look.nobodyHasIcon && look.replies[2].text === '', look)
const sendOff = () => page.$eval('[data-conversation-id="look"] > .pdfpv-replybox [data-reply-action="save"]', (b) => b.disabled)
check('the send button is off while the field is empty', await sendOff())
const field = '[data-conversation-id="look"] > .pdfpv-replybox [data-reply-field]'
const oneLine = await page.$eval(field, (e) => e.getBoundingClientRect().height)
await page.click(field)
await page.keyboard.type('One')
for (let i = 0; i < 3; i++) { await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift'); await page.keyboard.type('more') }
await wait()
const fourLines = await page.$eval(field, (e) => e.getBoundingClientRect().height)
check('it starts as one line and grows as you type', oneLine < 44 && fourLines > oneLine + 40, { oneLine, fourLines })
check('the send button is on with text', !(await sendOff()))
await page.click('[data-conversation-id="look"] > .pdfpv-replybox [data-reply-action="save"]'); await wait(300)
check('a click on it sends; the field is one line again', (await run((p) => p.getAnnotation('look').replies.length)) === 5 && (await page.$eval(field, (e) => e.getBoundingClientRect().height)) === oneLine)
await run((p) => p.resolve('look')); await wait(300)
look = await page.evaluate(() => document.querySelector('[data-conversation-id="look"] .pdfpv-thread__resolved')?.textContent.trim())
check('resolved: a green "Resolved by …" label', look?.startsWith('Resolved by'), look)

// ----- A number only where there is something to count -----
await run(async (p) => { await p.clearAnnotations(); p.selectAnnotation(null) }); await wait(300)
s = await panel()
check('no annotations: no number beside the tabs, Open, Resolved and All, and no 0 anywhere',
  JSON.stringify(s.tabs.map((t) => t.replace('*', ''))) === JSON.stringify(['annotations', 'comments']) &&
    JSON.stringify(s.filters.map((f) => f.replace('*', ''))) === JSON.stringify(['open', 'resolved', 'all']) && s.zeros === 0 && s.badge === null, s)
await run(async (p) => { await p.addAnnotation({ id: 'one', type: 'comment', pageNumber: 1, geometry: { x: 0.5, y: 0.5 }, content: { text: 'One more' }, author: { id: '7', name: 'Ana' } }) }); await wait(300)
s = await panel()
check('one open comment: the numbers come back, only where they are not 0',
  JSON.stringify(s.tabs.map((t) => t.replace('*', ''))) === JSON.stringify(['annotations 1', 'comments 1']) &&
    JSON.stringify(s.filters.map((f) => f.replace('*', ''))) === JSON.stringify(['open 1', 'resolved', 'all 1']) && s.zeros === 0, s)
await run((p) => p.resolve('one')); await wait(300)
s = await panel()
check('resolved: Comments and Open have no number now; Resolved 1, All 1',
  JSON.stringify(s.tabs.map((t) => t.replace('*', ''))) === JSON.stringify(['annotations 1', 'comments']) &&
    JSON.stringify(s.filters.map((f) => f.replace('*', ''))) === JSON.stringify(['open', 'resolved 1', 'all 1']) && s.zeros === 0, s)

check('no errors or warnings in the console', problems.length === 0, problems)
await browser.close()
process.exit(failures ? 1 : 0)
