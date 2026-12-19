// website/scripts/make-brochure.mjs
// ---------------------------------------------------------------------------
// Makes website/public/brochure.pdf, the document of the viewer on the home page:
//   node website/scripts/make-brochure.mjs      (needs Google Chrome, like the browser tests)
//
// The company is made up. The mistakes are on purpose, for the annotations in
// website/.vitepress/theme/HomeDemo.vue: "recieve" on page 1, and a price on
// page 2 that is not the same in the text and in the table.
// Moved something? The annotations there must move too.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { launchBrowser } from '../../tests/browser/support/setup.mjs'

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url))
const font = readFileSync(path('../../node_modules/vitepress/dist/client/theme-default/fonts/inter-roman-latin.woff2')).toString('base64')

const GREEN = '#1f4a3a'
const CLAY = '#c8643c'
const SAND = '#f3e9d8'
const OAK = '#b98a52'
const OAK_DARK = '#8f6638'

const bench = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
  <ellipse cx="110" cy="102" rx="128" ry="7" fill="#000" opacity=".14"/>
  <path d="M14 54h12v46H14zM194 54h12v46h-12z" fill="${OAK_DARK}"/>
  <path d="M8 0h8l6 56h-8zM212 0h-8l-6 56h8z" fill="${OAK_DARK}"/>
  <rect x="8" y="2" width="204" height="10" rx="3" fill="${OAK}"/><rect x="9" y="17" width="202" height="10" rx="3" fill="${OAK}"/><rect x="11" y="32" width="198" height="10" rx="3" fill="${OAK}"/>
  <rect x="0" y="50" width="220" height="12" rx="3" fill="${OAK}"/><rect x="0" y="59" width="220" height="4" fill="${OAK_DARK}"/>
</g>`
const table = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
  <ellipse cx="80" cy="102" rx="86" ry="6" fill="#000" opacity=".14"/>
  <path d="M34 12 18 100h9L52 12zM126 12l16 88h-9L108 12z" fill="${OAK_DARK}"/>
  <rect x="0" y="4" width="160" height="12" rx="4" fill="${OAK}"/><rect x="0" y="13" width="160" height="4" rx="2" fill="${OAK_DARK}"/>
</g>`
const lamp = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
  <ellipse cx="30" cy="102" rx="34" ry="5" fill="#000" opacity=".14"/>
  <path d="M10 30C10-6 50-6 50 30" fill="none" stroke="${GREEN}" stroke-width="4"/>
  <rect x="6" y="28" width="48" height="10" rx="4" fill="${GREEN}"/><rect x="10" y="38" width="40" height="52" fill="#ffe3a3"/>
  <path d="M30 50c10 12 9 26 0 28-9-2-10-16 0-28z" fill="${CLAY}"/><rect x="6" y="88" width="48" height="12" rx="4" fill="${GREEN}"/>
</g>`

const scene = `<svg viewBox="0 0 794 430" width="794" height="430" style="display:block">
  <rect width="794" height="430" fill="#f6cfa4"/>
  <circle cx="590" cy="150" r="64" fill="#fff1d6"/>
  <path d="M0 220c120-70 240-60 360-10s280 40 434-30v250H0z" fill="#8fa98c"/>
  <path d="M0 270c160-60 300-20 430 0s250 10 364-30v190H0z" fill="#557a63"/>
  <rect y="330" width="794" height="100" fill="#d9b98c"/>
  <path d="M0 330h794v8H0zM0 360h794v3H0zM0 394h794v3H0z" fill="#c19f70"/>
  <path d="M92 130h14v206H92z" fill="#5b4028"/>
  <path d="M100 18c58 0 92 40 84 84-6 38-44 58-86 56C50 158 8 138 12 92 16 48 52 18 100 18z" fill="${GREEN}"/>
  <path d="M100 18c58 0 92 40 84 84-30-46-74-62-120-74 10-6 22-10 36-10z" fill="#33705a"/>
  ${bench(236, 226, 1.35)}${table(570, 276, 0.92)}${lamp(632, 200, 0.78)}
</svg>`

const footer = (n) => `<footer><span>Tidewell Outdoor</span><span>Spring collection</span><span>${n}</span></footer>`

const html = `<!doctype html><meta charset="utf-8"><title>Tidewell Outdoor, spring collection</title><style>
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900}
@page{size:794px 1123px;margin:0}
*{box-sizing:border-box;margin:0}
body{font:17px/1.6 Inter;color:#22302a;-webkit-print-color-adjust:exact}
section{position:relative;width:794px;height:1123px;overflow:hidden;break-after:page;background:#fffdf8}
section:last-of-type{break-after:auto}
.in{padding:52px 64px 0}
.brand{display:flex;justify-content:space-between;font-size:15px;font-weight:600;color:${GREEN}}
h1{margin:34px 0 18px;font-size:64px;line-height:1;font-weight:750;letter-spacing:-.03em;color:${GREEN}}
h2{margin:0 0 14px;font-size:42px;line-height:1.1;font-weight:750;letter-spacing:-.02em;color:${GREEN}}
h3{margin:0 0 4px;font-size:20px;color:${GREEN}}
p{max-width:600px}
.lead{margin-bottom:34px;font-size:19px}
footer{position:absolute;left:64px;right:64px;bottom:36px;display:flex;justify-content:space-between;padding-top:12px;border-top:1px solid #d8cfbd;font-size:13px;color:#6b756f}
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:38px}
.item{display:flex;gap:26px;align-items:center;margin-top:26px}
.item svg{flex:none;width:250px;height:150px;background:${SAND};border-radius:10px}
table{width:100%;margin-top:34px;border-collapse:collapse;font-size:16px}
th,td{padding:11px 0;text-align:left;border-bottom:1px solid #d8cfbd}th{color:${GREEN}}td:last-child,th:last-child{text-align:right}
.panel{margin-top:40px;padding:30px 32px;background:${GREEN};color:#fff;border-radius:12px}.panel h3{color:#fff}
ol{padding-left:22px}li{margin-bottom:12px}
</style>
<section><div class="in"><div class="brand"><span>Tidewell Outdoor</span><span>Spring collection</span></div>
<h1>Stay out a little longer</h1>
<p class="lead">Order before the end of March and you will recieve free delivery. Benches, tables and lanterns in solid oak, made to live outside all year.</p></div>
${scene}
<div class="in" style="padding-top:38px"><div class="three">
<div><h3>Solid oak</h3><p>No veneer and no plastic. It turns silver with age.</p></div>
<div><h3>Easy to repair</h3><p>Every part can be ordered and changed at home.</p></div>
<div><h3>Made to order</h3><p>We start when you order. It takes four weeks.</p></div></div></div>${footer(1)}</section>

<section><div class="in"><div class="brand"><span>Tidewell Outdoor</span><span>The collection</span></div>
<h2 style="margin-top:40px">Three pieces that belong together</h2>
<div class="item"><svg viewBox="0 0 250 150">${bench(24, 26, 0.92)}</svg><div><h3>Harbour bench</h3><p>Seats three. The back leans just enough for a long evening. From €420.</p></div></div>
<div class="item"><svg viewBox="0 0 250 150">${table(45, 26)}</svg><div><h3>Harbour table</h3><p>Low and wide, with room for a tray and two books. From €260.</p></div></div>
<div class="item"><svg viewBox="0 0 250 150">${lamp(94, 24, 1.05)}</svg><div><h3>Harbour lantern</h3><p>Powder-coated steel with a glass front. For candles or a lamp. From €75.</p></div></div>
<table><tr><th>Piece</th><th>Size</th><th>Weight</th><th>Price</th></tr>
<tr><td>Harbour bench</td><td>160 × 62 × 84 cm</td><td>28 kg</td><td>€480</td></tr>
<tr><td>Harbour table</td><td>110 × 60 × 42 cm</td><td>19 kg</td><td>€260</td></tr>
<tr><td>Harbour lantern</td><td>22 × 22 × 46 cm</td><td>3 kg</td><td>€75</td></tr></table></div>${footer(2)}</section>

<section><div class="in"><div class="brand"><span>Tidewell Outdoor</span><span>Care and ordering</span></div>
<h2 style="margin-top:40px">Looking after oak</h2>
<p>Oak needs very little. Wash it once a year and let it dry in the shade.</p>
<ol style="margin-top:26px"><li>Brush off leaves and sand.</li><li>Wash with warm water and a little soap.</li><li>Rinse, and let the wood dry for two days.</li><li>Want to keep the warm colour? Add a thin layer of oil each spring.</li></ol>
<div class="panel"><h3>How to order</h3><p>Choose your pieces, tell us where they should go, and we send you a date. You pay when the order is ready to leave the workshop.</p></div>
<h2 style="margin-top:48px">Good to know</h2>
<div class="three" style="margin-top:18px"><div><h3>Delivery</h3><p>To your door, on a day that suits you.</p></div><div><h3>Returns</h3><p>Within 30 days, in the original box.</p></div><div><h3>Spare parts</h3><p>Available for at least ten years.</p></div></div></div>${footer(3)}</section>`

const browser = await launchBrowser()
const page = await browser.newPage()
await page.setContent(html)
await page.evaluate(() => document.fonts.ready)
await page.pdf({ path: path('../public/brochure.pdf'), preferCSSPageSize: true, printBackground: true, outline: true, tagged: true })
await browser.close()
