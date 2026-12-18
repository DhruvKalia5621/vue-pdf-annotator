// scripts/make-large-pdf.mjs
// ---------------------------------------------------------------------------
// npm run make:large-pdf
//
// Writes public/large-sample.pdf: 100 pages, about 9 MB, for trying
// `load-on-demand` in the playground (the "Large PDF" button). Each page has
// a heavy drawing, so every page's data sits in its own part of the file and
// you can SEE in the browser's Network tab which parts are downloaded.
//
// Generated (not stored) so the repository stays small. Delete the file when
// you no longer need it: nothing else uses it.
// ---------------------------------------------------------------------------
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PAGES = 100
const SHAPES_PER_PAGE = 2200

// A fixed "random" sequence, so the file is the same every time.
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

function pageDrawing(pageNumber) {
  let drawing = `BT /F1 36 Tf 72 720 Td (Page ${pageNumber} of ${PAGES}) Tj ET\n`
  for (let i = 0; i < SHAPES_PER_PAGE; i++) {
    const [r, g, b] = [random(), random(), random()].map((v) => v.toFixed(2))
    const x = (random() * 540 + 36).toFixed(1)
    const y = (random() * 600 + 60).toFixed(1)
    const w = (random() * 30 + 2).toFixed(1)
    const h = (random() * 30 + 2).toFixed(1)
    drawing += `${r} ${g} ${b} rg ${x} ${y} ${w} ${h} re f\n`
  }
  return drawing
}

// Objects: 1 catalog, 2 page list, then the page descriptions together (as in
// real PDFs), then each page's drawing, then the font.
const objects = []
const pageObject = (i) => 3 + i
const drawingObject = (i) => 3 + PAGES + i
const fontObject = 3 + PAGES * 2

objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
objects[2] = `<< /Type /Pages /Kids [${Array.from({ length: PAGES }, (_, i) => `${pageObject(i)} 0 R`).join(' ')}] /Count ${PAGES} >>`
for (let i = 0; i < PAGES; i++) {
  objects[pageObject(i)] =
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${drawingObject(i)} 0 R ` +
    `/Resources << /Font << /F1 ${fontObject} 0 R >> >> >>`
  const drawing = pageDrawing(i + 1)
  objects[drawingObject(i)] = `<< /Length ${Buffer.byteLength(drawing)} >>\nstream\n${drawing}\nendstream`
}
objects[fontObject] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'

let pdf = '%PDF-1.4\n'
const offsets = []
for (let n = 1; n < objects.length; n++) {
  offsets[n] = Buffer.byteLength(pdf)
  pdf += `${n} 0 obj\n${objects[n]}\nendobj\n`
}
const xrefOffset = Buffer.byteLength(pdf)
pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
for (let n = 1; n < objects.length; n++) pdf += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`
pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

const file = fileURLToPath(new URL('../public/large-sample.pdf', import.meta.url))
writeFileSync(file, pdf, 'latin1')
console.log(`Wrote public/large-sample.pdf: ${PAGES} pages, ${(Buffer.byteLength(pdf) / 1024 / 1024).toFixed(1)} MB`)
