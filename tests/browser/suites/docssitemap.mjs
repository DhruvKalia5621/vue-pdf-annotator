// What search engines read on the docs website: sitemap.xml lists every page once, with its full
// address on the live site (the homepage in package.json), robots.txt points to it, and the home
// page has the tag that shows Google Search Console the site is ours.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { docsPages } from '../support/docs.mjs'
import { DOCS, ROOT } from '../support/setup.mjs'

const HOME = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).homepage
let failures = 0
const check = (label, ok, extra = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : '  -> ' + JSON.stringify(extra)}`)
}
const get = async (path) => {
  const response = await fetch(DOCS + path)
  return { status: response.status, type: response.headers.get('content-type') ?? '', text: await response.text() }
}

// sitemap.xml
const sitemap = await get('/sitemap.xml')
check('/sitemap.xml is there, as XML', sitemap.status === 200 && sitemap.type.includes('xml'), [sitemap.status, sitemap.type])
check(
  '/sitemap.xml is a sitemap (the sitemaps.org format)',
  sitemap.text.trimStart().startsWith('<?xml') && sitemap.text.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'),
  sitemap.text.slice(0, 200),
)
const listed = [...sitemap.text.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1])
const pages = docsPages().filter((page) => page.name !== '404')
for (const page of pages) {
  const found = listed.filter((address) => address === HOME + page.url)
  check(`the sitemap lists ${page.url} once, as ${HOME}${page.url}`, found.length === 1, found)
}
const others = listed.filter((address) => !pages.some((page) => address === HOME + page.url))
check('the sitemap lists nothing else (no 404 page, no other address)', others.length === 0, others)

// robots.txt
const robots = await get('/robots.txt')
check('/robots.txt is there, as text', robots.status === 200 && robots.type.startsWith('text/plain'), [robots.status, robots.type])
const lines = robots.text.split(/\r?\n/).map((line) => line.trim())
check(`/robots.txt points to the sitemap: "Sitemap: ${HOME}/sitemap.xml"`, lines.includes(`Sitemap: ${HOME}/sitemap.xml`), robots.text)
check('/robots.txt lets search engines read every page (no Disallow)', !lines.some((line) => /^Disallow:\s*\S/i.test(line)), robots.text)

// Google Search Console's HTML tag (from the owner's Search Console, 2027-01-01)
const GOOGLE = 'cu74Nz18eUTlQVKVDKGsCP7uVzm2UTod3JrpU6RKY-U'
const home = await get('/')
const tags = [...home.text.matchAll(/<meta\s+name="google-site-verification"\s+content="([^"]*)"/g)].map((match) => match[1])
check(`the home page has Google's verification tag, once, with content="${GOOGLE}"`, tags.length === 1 && tags[0] === GOOGLE, tags)

process.exit(failures ? 1 : 0)
