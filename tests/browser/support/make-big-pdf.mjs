// Usage: node make-big-pdf.mjs <output.pdf>   (run.mjs does it once)
// Makes big.pdf: 100 pages, each with a heavy (uncompressed) drawing, so the file is
// several MB and every page's data sits in its own part of the file.
import { writeFileSync } from 'node:fs'

const PAGES = 100
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

function pageContent(n) {
  let s = `BT /F1 36 Tf 72 720 Td (Page ${n}) Tj ET\n`
  for (let i = 0; i < 2200; i++) {
    const x = (rand() * 540 + 36).toFixed(1), y = (rand() * 600 + 60).toFixed(1)
    const w = (rand() * 30 + 2).toFixed(1), h = (rand() * 30 + 2).toFixed(1)
    s += `${rand().toFixed(2)} ${rand().toFixed(2)} ${rand().toFixed(2)} rg ${x} ${y} ${w} ${h} re f\n`
  }
  return s
}

const objects = []
objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
// Page dictionaries together at the start (as real PDFs usually have them), drawings after.
const kids = []
for (let i = 0; i < PAGES; i++) kids.push(`${3 + i} 0 R`)
objects[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${PAGES} >>`
const fontNum = 3 + PAGES * 2
for (let i = 0; i < PAGES; i++) {
  const pageNum = 3 + i, contentNum = 3 + PAGES + i
  objects[pageNum] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentNum} 0 R /Resources << /Font << /F1 ${fontNum} 0 R >> >> >>`
  const data = pageContent(i + 1)
  objects[contentNum] = `<< /Length ${Buffer.byteLength(data)} >>\nstream\n${data}\nendstream`
}
objects[fontNum] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'

let out = '%PDF-1.4\n'
const offsets = []
for (let n = 1; n < objects.length; n++) {
  offsets[n] = Buffer.byteLength(out)
  out += `${n} 0 obj\n${objects[n]}\nendobj\n`
}
const xrefAt = Buffer.byteLength(out)
out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
for (let n = 1; n < objects.length; n++) out += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`
out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`

const file = process.argv[2]
writeFileSync(file, out, 'latin1')
console.log('wrote', file, (Buffer.byteLength(out) / 1024 / 1024).toFixed(2), 'MB')
