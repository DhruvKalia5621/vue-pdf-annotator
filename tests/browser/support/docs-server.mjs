// Usage: node docs-server.mjs <folder>   (run.mjs starts it)
// Serves the built docs website like a real host does: /guide/slots is guide/slots.html
// (the site has clean addresses), and an address that does not exist gets 404.html.
import http from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'
import { DOCS_PORT as PORT } from './setup.mjs'

const ROOT = normalize(process.argv[2])
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

/** The file for an address, or null. Never a file outside the folder. */
function fileFor(pathname) {
  let path
  try {
    path = normalize(join(ROOT, decodeURIComponent(pathname)))
  } catch {
    return null // a broken %-sequence
  }
  if (path !== ROOT && !path.startsWith(ROOT + sep)) return null
  for (const candidate of [path, `${path}.html`, join(path, 'index.html')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return null
}

http
  .createServer((req, res) => {
    const { pathname } = new URL(req.url, `http://localhost:${PORT}`)
    const file = fileFor(pathname)
    const status = file ? 200 : 404
    const body = readFileSync(file ?? join(ROOT, '404.html'))
    res.writeHead(status, { 'Content-Type': TYPES[file ? extname(file) : '.html'] ?? 'application/octet-stream' })
    res.end(body)
  })
  .listen(PORT, () => console.log(`docs on ${PORT}`))
