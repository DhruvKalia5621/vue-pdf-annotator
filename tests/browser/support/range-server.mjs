// Usage: node range-server.mjs <file.pdf>   (run.mjs starts it)
// A tiny file server for big.pdf: supports Range (206), CORS, and a slow
// "network" (SPEED bytes per second), and logs every request with the bytes
// that were REALLY sent (a request the browser aborts sends less).
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { FILES_PORT as PORT } from './setup.mjs'

const file = readFileSync(process.argv[2])
const SPEED = Number(process.env.SPEED ?? 3_000_000) // bytes per second
const log = []

function send(res, buf, done, entry) {
  let i = 0
  const step = Math.max(1, Math.round(SPEED / 20)) // 20 slices per second
  const timer = setInterval(() => {
    if (res.destroyed) { clearInterval(timer); return done(i, true) }
    const part = buf.subarray(i, i + step)
    i += part.length
    entry.sent = i
    res.write(part)
    if (i >= buf.length) { clearInterval(timer); res.end(); done(i, false) }
  }, 50)
  res.on('close', () => { if (i < buf.length) { clearInterval(timer); done(i, true) } })
}

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Range')
  res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Length')
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
  if (req.url === '/log') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(log)) }
  if (req.url === '/reset') { log.length = 0; return res.end('ok') }
  if (!req.url.startsWith('/big.pdf')) { res.writeHead(404); return res.end() }

  // ?norange: act like a server without range support (no Accept-Ranges, Range ignored)
  const noRange = req.url.includes('norange')
  const entry = { t: Date.now(), method: req.method, range: req.headers.range ?? null, status: 0, sent: 0, aborted: false }
  log.push(entry)
  if (!noRange) res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Content-Type', 'application/pdf')
  if (req.method === 'HEAD') { res.setHeader('Content-Length', file.length); entry.status = 200; res.writeHead(200); return res.end() }

  const m = noRange ? null : /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '')
  let body = file
  if (m) {
    const start = Number(m[1]), end = m[2] ? Math.min(Number(m[2]), file.length - 1) : file.length - 1
    body = file.subarray(start, end + 1)
    res.setHeader('Content-Range', `bytes ${start}-${end}/${file.length}`)
    res.setHeader('Content-Length', body.length)
    entry.status = 206
    res.writeHead(206)
  } else {
    res.setHeader('Content-Length', file.length)
    entry.status = 200
    res.writeHead(200)
  }
  send(res, body, (sent, aborted) => { entry.sent = sent; entry.aborted = aborted }, entry)
}).listen(PORT, () => console.log(`range server on http://localhost:${PORT} (file ${file.length} bytes, ${SPEED} B/s)`))
