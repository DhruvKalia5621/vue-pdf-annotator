// The "reviewer's desk" look: readable colours in every theme, comments and badges in their mark's
// colour, a visible keyboard focus, and no decoration standing in for words (middle dots).
import { BASE, launchBrowser } from '../support/setup.mjs'
const browser = await launchBrowser({ width: 1500, height: 1000 })
const page = await browser.newPage()
const problems = []
page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && !m.text().includes('404')) problems.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`))
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
let failures = 0
const check = (label, ok, extra = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`) }
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const P = `document.querySelector('#app').__vue_app__._instance.refs.viewer.instance`
const run = (fn, arg) => page.evaluate(`(${fn})(${P}, ${JSON.stringify(arg ?? null)})`)
const clickText = (text) => page.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t).click(), text)

// ----- Contrast of the theme colours (WCAG: 4.5 for text) -----
async function contrasts() {
  return page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.pdfpv'))
    const v = (name) => style.getPropertyValue(name).trim()
    const lum = (hex) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    }
    const ratio = (a, b) => { const [x, y] = [lum(v(a)), lum(v(b))]; return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2) }
    return {
      'text on surface': ratio('--pdfpv-text', '--pdfpv-surface'),
      'muted on surface': ratio('--pdfpv-muted', '--pdfpv-surface'),
      'muted on surface-2': ratio('--pdfpv-muted', '--pdfpv-surface-2'),
      'muted on the desk': ratio('--pdfpv-muted', '--pdfpv-bg'),
      'accent on surface': ratio('--pdfpv-accent', '--pdfpv-surface'),
      'accent on accent-soft': ratio('--pdfpv-accent', '--pdfpv-accent-soft'),
      'accent-contrast on accent': ratio('--pdfpv-accent-contrast', '--pdfpv-accent'),
      'error on surface': ratio('--pdfpv-error', '--pdfpv-surface'),
      'success on surface': ratio('--pdfpv-success', '--pdfpv-surface'),
    }
  })
}
for (const theme of ['light', 'dark', 'amber']) {
  await clickText(theme); await wait(300)
  const c = await contrasts()
  const low = Object.entries(c).filter(([, r]) => r < 4.5)
  check(`${theme}: every text colour reads at 4.5:1 or more`, low.length === 0, low.length ? low : c)
}
await clickText('light'); await wait(300)

// ----- Comments and badges wear their mark's colour -----
await run(async (p) => {
  await p.clearAnnotations(); p.setTool('select'); p.goToPage(1)
  await p.addAnnotation({ id: 'red', type: 'rectangle', pageNumber: 1, geometry: { x: 0.2, y: 0.5, width: 0.2, height: 0.1 }, appearance: { strokeColor: '#d92d20' }, replies: [{ text: 'Too small' }] })
  await p.addAnnotation({ id: 'pin', type: 'comment', pageNumber: 1, geometry: { x: 0.6, y: 0.3 }, appearance: { fillColor: '#2563eb' }, content: { text: 'A note' } })
})
await page.evaluate(() => {
  const box = document.querySelector('[data-page-comment-box] textarea')
  box.value = 'About the whole page'; box.dispatchEvent(new Event('input'))
})
await page.click('[data-page-comment-box] [data-reply-action="save"]'); await wait(400)
let s = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-conversation-id]')].map((li) => {
  const type = li.querySelector('.pdfpv-thread__where')?.textContent.trim().split(/\s+/)[0]
  return [type, { mark: li.style.getPropertyValue('--pdfpv-mark') || null, bar: getComputedStyle(li, '::before').backgroundColor }]
})))
check('a comment on a shape: its bar is the shape\'s colour', s.Rectangle?.mark === '#d92d20' && s.Rectangle.bar === 'rgb(217, 45, 32)', s)
check('a comment pin: its bar is the pin\'s colour', s.Comment?.mark === '#2563eb' && s.Comment.bar === 'rgb(37, 99, 235)', s)
check('a page comment (no mark): a plain grey bar', s.Page?.mark === null && s.Page.bar !== 'rgba(0, 0, 0, 0)', s)
s = await page.evaluate(() => { const b = document.querySelector('[data-comment-badge="red"]'); return b && { border: getComputedStyle(b).borderTopColor, text: b.textContent.trim() } })
check('the badge on the shape: in the shape\'s colour', s?.border === 'rgb(217, 45, 32)' && s.text === '1', s)

// ----- Badges sit in the margin: never on the words, side by side at the same height -----
// (The words' boxes exist only while a text tool is on.)
await run((p) => p.setTool('text-select'))
await page.waitForSelector('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span', { timeout: 5000 })
await run(async (p) => {
  const words = [...document.querySelectorAll('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span')].filter((s) => s.textContent.trim().length > 10)
  const page = document.querySelector('.pdfpv-page[data-page-number="1"]').getBoundingClientRect()
  const rectOf = (span) => { const r = span.getBoundingClientRect(); return { x: (r.left - page.left) / page.width, y: (r.top - page.top) / page.height, width: r.width / 2 / page.width, height: r.height / page.height } }
  const line = rectOf(words[3])
  await p.addAnnotation({ id: 'hl1', type: 'highlight', pageNumber: 1, geometry: { rects: [line] }, content: { quote: 'a' }, replies: [{ text: 'One' }] })
  await p.addAnnotation({ id: 'hl2', type: 'highlight', pageNumber: 1, geometry: { rects: [{ ...line, x: line.x + line.width }] }, content: { quote: 'b' }, replies: [{ text: 'Two' }] })
})
await wait(300)
s = await page.evaluate(() => {
  const box = (el) => el.getBoundingClientRect()
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  const badges = ['hl1', 'hl2'].map((id) => box(document.querySelector(`[data-comment-badge="${id}"]`)))
  const words = [...document.querySelectorAll('.pdfpv-page[data-page-number="1"] .pdfpv-text-layer span')].filter((w) => w.textContent.trim()).map(box)
  return { onWords: badges.filter((b) => words.some((w) => hit(b, w))).length, overlap: hit(badges[0], badges[1]), sameHeight: Math.abs(badges[0].top - badges[1].top) < 1 }
})
check('badges of text marks cover no words', s.onWords === 0, s)
check('two marks on one line: their badges side by side, not on top of each other', s.sameHeight && !s.overlap, s)
await run((p) => p.setTool('select'))

// ----- Resolve is a worded button -----
await run((p) => p.selectAnnotation('red')); await wait()
s = await page.evaluate(() => { const b = document.querySelector('[data-conversation-id="red"] [data-thread-action="resolve"]'); return { text: b.textContent.trim(), shown: getComputedStyle(b).opacity } })
check('the selected conversation shows "Resolve" in words', s.text === 'Resolve' && s.shown === '1', s)
await run((p) => p.selectAnnotation(null)); await wait()

// ----- No middle dots in the interface's words -----
s = await page.evaluate(() => {
  const parts = ['.pdfpv-header', '.pdfpv-toolbar', '.pdfpv-comments', '.pdfpv-sidebar']
  return parts.filter((sel) => document.querySelector(sel)?.textContent.includes('·'))
})
check('no "·" in the header, toolbar, sidebar or comments', s.length === 0, s)
s = await page.evaluate(() => ({ header: document.querySelector('.pdfpv-header__meta')?.textContent.trim() ?? null, page: document.querySelector('.pdfpv-toolbar__text')?.textContent.trim() }))
check('the page count once: the toolbar says "of 5", the header nothing', s.header === null && /^of \d+$/.test(s.page), s)

// ----- The current tool and tab, and a visible keyboard focus -----
s = await page.evaluate(() => {
  const tool = document.querySelector('.pdfpv-tool.is-active')
  const line = getComputedStyle(tool, '::before')
  const tab = document.querySelector('.pdfpv-tab.is-active')
  return { line: line.content !== 'none' && line.height === '2px', tab: getComputedStyle(tab).borderBottomWidth, accent: getComputedStyle(document.querySelector('.pdfpv')).getPropertyValue('--pdfpv-accent').trim(), tabColor: getComputedStyle(tab).borderBottomColor }
})
check('the current tool has its line on the toolbar\'s edge', s.line, s)
check('the current tab is underlined in the accent colour', s.tab === '2px' && s.tabColor === 'rgb(18, 105, 95)', s)
await page.focus('.pdfpv-toolbar [data-tool="rectangle"]')
await page.keyboard.press('Tab'); await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift'); await wait(100)
s = await page.evaluate(() => { const el = document.activeElement; const st = getComputedStyle(el); return { tool: el.dataset.tool, outline: st.outlineStyle, width: st.outlineWidth } })
check('a keyboard focus shows a 2px outline', s.tool === 'rectangle' && s.outline === 'solid' && s.width === '2px', s)

await run((p) => p.clearAnnotations())
check('no console errors or Vue warnings', problems.length === 0, problems)
console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
await browser.close()
