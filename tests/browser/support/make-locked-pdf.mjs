// Usage: node make-locked-pdf.mjs <output.pdf>   (run.mjs does it once)
// Makes locked.pdf: 2 pages, encrypted with the PDF standard security handler
// (RC4 40-bit, revision 2). User password "secret", owner password "owner".
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex')
const md5 = (...parts) => createHash('md5').update(Buffer.concat(parts)).digest()
const pad = (pw) => Buffer.concat([Buffer.from(pw, 'latin1'), PAD]).subarray(0, 32)

function rc4(key, data) {
  const s = [...Array(256).keys()]
  let j = 0
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
  }
  const out = Buffer.alloc(data.length)
  let i = 0
  j = 0
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 255
    j = (j + s[i]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
    out[k] = data[k] ^ s[(s[i] + s[j]) & 255]
  }
  return out
}

const userPw = 'secret'
const ownerPw = 'owner'
const P = -44 // print + copy allowed
const id = Buffer.from('0123456789abcdef0123456789abcdef', 'hex')

const O = rc4(md5(pad(ownerPw)).subarray(0, 5), pad(userPw))
const pBytes = Buffer.alloc(4)
pBytes.writeInt32LE(P)
const fileKey = md5(pad(userPw), O, pBytes, id).subarray(0, 5)
const U = rc4(fileKey, PAD)

function objectKey(num, gen = 0) {
  const extra = Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, gen & 255, (gen >> 8) & 255])
  return md5(fileKey, extra).subarray(0, 10)
}

const content = (text) => `BT /F1 28 Tf 72 700 Td (${text}) Tj ET\nBT /F1 14 Tf 72 660 Td (Opened with the password.) Tj ET`
const objects = [] // [num, bodyBuffer]
const plain = (num, s) => objects.push([num, Buffer.from(s, 'latin1')])
function stream(num, text) {
  const data = rc4(objectKey(num), Buffer.from(text, 'latin1'))
  objects.push([num, Buffer.concat([Buffer.from(`<< /Length ${data.length} >>\nstream\n`, 'latin1'), data, Buffer.from('\nendstream', 'latin1')])])
}

plain(1, '<< /Type /Catalog /Pages 2 0 R >>')
plain(2, '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>')
plain(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>')
plain(4, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>')
stream(5, content('Secret page one'))
stream(6, content('Secret page two'))
plain(7, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
plain(8, `<< /Filter /Standard /V 1 /R 2 /O <${O.toString('hex')}> /U <${U.toString('hex')}> /P ${P} >>`)

const chunks = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')]
let offset = chunks[0].length
const offsets = []
for (const [num, body] of objects) {
  offsets[num] = offset
  const chunk = Buffer.concat([Buffer.from(`${num} 0 obj\n`, 'latin1'), body, Buffer.from('\nendobj\n', 'latin1')])
  chunks.push(chunk)
  offset += chunk.length
}
const count = objects.length + 1
let xref = `xref\n0 ${count}\n0000000000 65535 f \n`
for (let n = 1; n < count; n++) xref += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`
xref += `trailer\n<< /Size ${count} /Root 1 0 R /Encrypt 8 0 R /ID [<${id.toString('hex')}> <${id.toString('hex')}>] >>\nstartxref\n${offset}\n%%EOF\n`
chunks.push(Buffer.from(xref, 'latin1'))

const out = process.argv[2]
writeFileSync(out, Buffer.concat(chunks))
console.log('wrote', out)
