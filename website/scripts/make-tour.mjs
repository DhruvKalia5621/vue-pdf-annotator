// website/scripts/make-tour.mjs
// ---------------------------------------------------------------------------
// Makes website/public/quick-tour.pdf, the document of all demos in the guides:
//   node website/scripts/make-tour.mjs      (needs Google Chrome, like the browser tests)
//
// It explains the library, and every page has something to try. The mistakes in
// the practice sentences are on purpose. Keep it true: change it when the library
// changes. Demos that show only one page show page 1, so page 1 has some text to
// mark and some empty space to draw on.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { launchBrowser } from '../../tests/browser/support/setup.mjs'

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url))
const font = readFileSync(path('../../node_modules/vitepress/dist/client/theme-default/fonts/inter-roman-latin.woff2')).toString('base64')
const logo = readFileSync(path('../public/logo.svg'), 'utf8')

// The viewer's colours: an ink teal for what comes from the library, graphite text, grey lines.
// The marks in the cover picture keep their own strong colours.
const TEAL = '#12695f'
const TEAL_SOFT = '#e3f0ee'
const INK = '#1e1f22'
const TEXT = '#2e3035'
const MUTED = '#5f656e'
const LINE = '#dcdde0'
const RED = '#e11d48'
const BLUE = '#2563eb' // the arrow in the cover picture
const YELLOW = '#ffd43b'

const PAGES = 6
const sheet = (n, body) => `<section><div class="in">${body}</div><footer><span>vue-pdf-annotator</span><span>Quick tour</span><span>${n} of ${PAGES}</span></footer></section>`
const tryIt = (text) => `<p class="try"><b>Try it</b> ${text}</p>`
const code = (text) => `<pre>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`

// ----- Pictures -----
const lines = (x, y, widths, color = '#d3d5d9') => widths.map((w, i) => `<rect x="${x}" y="${y + i * 18}" width="${w}" height="7" rx="3.5" fill="${color}"/>`).join('')
const cover = `<svg viewBox="0 0 270 300" width="270" height="300">
  <rect x="22" y="10" width="216" height="280" rx="10" fill="#fff" stroke="${LINE}" stroke-width="2"/>
  <rect x="44" y="34" width="110" height="13" rx="6" fill="${INK}"/>
  <rect x="40" y="78" width="150" height="15" rx="3" fill="${YELLOW}" opacity=".65"/>
  ${lines(44, 64, [172, 142, 164, 120])}
  <path d="M44 121.5h60" stroke="${RED}" stroke-width="2.5"/>
  <rect x="44" y="154" width="104" height="72" rx="3" fill="${RED}" fill-opacity=".07" stroke="${RED}" stroke-width="2.5"/>
  <path d="M214 246 156 208M156 208l14 2M156 208l6 13" fill="none" stroke="${BLUE}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  ${lines(44, 250, [104, 80])}
  <path d="M200 120a18 18 0 1 1 18 18h-18z" fill="#f59e0b" stroke="#fff" stroke-width="3"/>
  <path d="M210 116h16M210 123h11" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
</svg>`

/** A small drawing of each way: teal = from the library, white = made by the developer. */
const way = (ours) => {
  const box = (name, x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${ours.includes(name) ? TEAL : '#fff'}" stroke="${ours.includes(name) ? TEAL : '#8b9097'}" stroke-width="1.5" ${ours.includes(name) ? '' : 'stroke-dasharray="4 3"'}/>`
  return `<svg viewBox="0 0 132 92" width="132" height="92">${box('bar', 2, 2, 128, 16)}${box('left', 2, 23, 26, 67)}${box('pages', 33, 23, 64, 67)}${box('list', 102, 23, 28, 67)}</svg>`
}

// ----- The pages -----
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>vue-pdf-annotator: a quick tour</title><style>
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900}
@page{size:794px 1123px;margin:0}
*{box-sizing:border-box;margin:0}
body{font:17px/1.6 Inter;color:${TEXT};-webkit-print-color-adjust:exact}
section{position:relative;width:794px;height:1123px;overflow:hidden;break-after:page;background:#fff;border-top:10px solid ${TEAL}}
section:last-of-type{break-after:auto}
.in{padding:56px 64px 0}
h1{margin-bottom:14px;font-size:44px;line-height:1.1;font-weight:750;letter-spacing:-.025em;color:${INK}}
h2{margin:34px 0 8px;font-size:23px;line-height:1.25;font-weight:700;color:${INK}}
.lead{max-width:610px;font-size:19px}
b{color:${INK}}
.brand{display:flex;gap:12px;align-items:center;margin-bottom:34px;font-size:20px;font-weight:700;color:${INK}}
.brand svg{width:38px;height:38px}
.hero{display:grid;grid-template-columns:1fr 270px;gap:30px;align-items:center}
.try{margin-top:14px;padding:11px 16px;border-left:4px solid ${TEAL};background:${TEAL_SOFT};border-radius:0 6px 6px 0;font-size:16px}
.try b{margin-right:8px;color:${TEAL}}
.practice{margin-top:10px;font-size:20px;line-height:1.6}
.space{display:flex;align-items:flex-end;margin-top:16px;padding:10px 14px;border:2px dashed #b9bcc2;border-radius:6px;font-size:14px;color:${MUTED}}
.two{display:grid;grid-template-columns:1fr 1fr;gap:20px 28px}
.way{display:grid;grid-template-columns:132px 1fr;gap:26px;align-items:center;margin-top:24px;padding-bottom:24px;border-bottom:1px solid ${LINE}}
.way h2{margin:0 0 3px}
.way p{font-size:16px}
table{width:100%;margin-top:12px;border-collapse:collapse;font-size:16px}
th,td{padding:9px 14px 9px 0;text-align:left;vertical-align:top;border-bottom:1px solid ${LINE}}th{color:${INK}}
pre{margin-top:10px;padding:16px 18px;background:#f3f3f2;border-radius:6px;font:14.5px/1.55 Consolas,'Courier New',monospace;color:${INK};white-space:pre-wrap}
ul{margin-top:8px;padding-left:20px}li{margin-bottom:7px}
footer{position:absolute;left:64px;right:64px;bottom:34px;display:flex;justify-content:space-between;padding-top:12px;border-top:1px solid ${LINE};font-size:13px;color:${MUTED}}
</style>
${sheet(1, `<div class="brand">${logo}<span>vue-pdf-annotator</span></div>
<div class="hero"><div><h1>Write on a PDF</h1>
<p class="lead">Right in your own website. Your users open a PDF and mark what should change. You save their notes where you like.</p></div>${cover}</div>
<h2>You can try everything here</h2>
<p>This document is open in the real library. Draw on it, mark the words, or write a comment. Nothing you do is sent anywhere, and it is gone when you reload the page.</p>
${tryIt('Choose a tool and draw in the empty space. With a text tool, mark this sentence:')}
<p class="practice">Good feedback is short, clear and in the right place.</p>
<div class="space" style="height:235px">Empty space: draw a box, an arrow or anything you like.</div>`)}
${sheet(2, `<h1>Mark and correct text</h1>
<p class="lead">Choose <b>Select text</b>, drag over some words, and a small menu appears. Some demos have a button for each mark instead, or leave these tools out.</p>
<h2>Highlight</h2><p>For the words that matter.</p>
<p class="practice">The meeting is on Thursday at 10:30 in the large room.</p>
${tryIt('Highlight the day and the time.')}
<h2>Replace and strike out</h2><p>The new words appear above the old ones. The PDF itself does not change.</p>
<p class="practice">You will recieve your order within three working days days.</p>
${tryIt('Replace the misspelled word, and strike out the word that is there twice.')}
<h2>Insert</h2><p>Click between two words and type what is missing.</p>
<p class="practice">Please send the form back before end of March.</p>
${tryIt('Insert “the” before “end”.')}
<h2>Underline</h2>
<p class="practice">Every page must be signed by both people.</p>`)}
${sheet(3, `<h1>Draw and comment</h1>
<p class="lead">For everything that words alone cannot show: a picture, a table or a layout.</p>
<div class="two" style="margin-top:26px">
<div><h2 style="margin-top:0">Box and ellipse</h2><p>Drag over the part you mean.</p><div class="space" style="height:140px">Draw a box here.</div></div>
<div><h2 style="margin-top:0">Arrow</h2><p>Drag from the tail to the tip.</p><div class="space" style="height:140px">Point at something here.</div></div>
<div><h2 style="margin-top:0">Freehand</h2><p>Like a pen on paper.</p><div class="space" style="height:140px">Sign your name here.</div></div>
<div><h2 style="margin-top:0">Text and comment</h2><p>Write, or leave a pin with a note.</p><div class="space" style="height:140px">Click here and type.</div></div></div>
<h2>Change it later</h2>
<p>Choose <b>Select</b> and click what you made. You can move it, resize it, change its look or delete it.</p>
<table><tr><th>Key</th><th>What it does</th></tr>
<tr><td>Delete</td><td>Deletes the selected annotation</td></tr>
<tr><td>Escape</td><td>Deselects it</td></tr>
<tr><td>Ctrl + Z, Ctrl + Y</td><td>Undo and redo</td></tr></table>`)}
${sheet(4, `<h1>Four ways to use it</h1>
<p class="lead">Start with a ready-made viewer, or build your own design. <span style="color:${TEAL};font-weight:650">Teal</span> comes from the library. The dashed parts are yours.</p>
<div class="way">${way(['bar', 'left', 'pages', 'list'])}<div><h2>Full viewer</h2><p>One component with everything: toolbar, page previews, pages and the list of annotations.</p></div></div>
<div class="way">${way(['left', 'pages', 'list'])}<div><h2>Viewer + slots</h2><p>The same viewer, but you replace single parts. Here the toolbar is yours.</p></div></div>
<div class="way">${way(['pages', 'list'])}<div><h2>Building blocks</h2><p>Take the parts you want and put them in your own layout.</p></div></div>
<div class="way">${way(['pages'])}<div><h2>Headless</h2><p>Only the pages come from the library, in any element you choose. You build everything around them, also without Vue templates.</p></div></div>
<h2>You can change your mind</h2>
<p>All four share one core and save annotations in the same format. Nothing your users made is lost when you move from one way to another.</p>`)}
${sheet(5, `<h1>A few lines of code</h1>
<p class="lead">This is all you need to show a PDF that people can write on.</p>
<h2>In a Vue app</h2>
${code(`<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf" />
  </div>
</template>`)}
<h2>Without a Vue template</h2>
${code(`import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({ src: '/my-file.pdf' })
mountPages(annotator, { container: document.querySelector('#pages') })

annotator.setTool('rectangle')`)}
<h2>Hear about every change</h2>
${code(`annotator.on('annotation-created', (annotation) => {
  console.log(annotation.type, annotation.pageNumber)
})`)}`)}
${sheet(6, `<h1>Save, protect and go live</h1>
<p class="lead">Annotations are plain JSON. You decide where they are stored.</p>
<h2>What a saved comment looks like</h2>
${code(`{
  "type": "comment",
  "pageNumber": 1,
  "geometry": { "x": 0.5, "y": 0.2 },
  "content": { "text": "Please check this date." },
  "author": { "id": "7", "name": "Ana" }
}`)}
<p style="margin-top:8px;font-size:15px">Shortened. Places are fractions of the page, so they fit at every zoom.</p>
<h2>Also included</h2>
<ul><li>Large PDFs that download only the pages people look at</li>
<li>PDFs with a password</li>
<li>Read-only mode, and locks for single annotations</li>
<li>Hooks that can stop a change before it happens</li>
<li>Three themes and four page layouts</li></ul>
<h2>Good to know before you start</h2>
<ul><li>Annotations are stored separately, not inside the PDF file.</li>
<li>It is tested in Chrome. Other browsers and touch screens are not tested yet.</li>
<li>Read-only mode is not security: your server must check who may change what.</li></ul>
${tryIt('Open a PDF of your own with the button above the demo. It stays in your browser.')}`)}</html>`

const browser = await launchBrowser()
const page = await browser.newPage()
await page.setContent(html)
await page.evaluate(() => document.fonts.ready)
const tooLong = await page.$$eval('section', (all) => all.flatMap((s, i) => (s.querySelector('.in').getBoundingClientRect().bottom > s.querySelector('footer').getBoundingClientRect().top - 12 ? [i + 1] : [])))
if (tooLong.length) console.warn(`Too much text on page ${tooLong.join(', ')}`)
await page.pdf({ path: path('../public/quick-tour.pdf'), preferCSSPageSize: true, printBackground: true, outline: true, tagged: true })
await browser.close()
