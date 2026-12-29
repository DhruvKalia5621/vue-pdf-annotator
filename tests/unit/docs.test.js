// The pages of the docs website (website/**/*.md): each has its own title and its own
// description, which is what search engines and shared links show for it. The built pages
// are checked in the browser too (suite docslight: the description really is in the HTML).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const WEBSITE = fileURLToPath(new URL('../../website/', import.meta.url))
const SHORTEST = 70
const LONGEST = 155 // about what Google shows

/** Every .md file of the website (not the folders VitePress keeps for itself). */
function pageFiles(folder = WEBSITE) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) return entry.name.startsWith('.') || entry.name === 'node_modules' ? [] : pageFiles(path)
    return entry.name.endsWith('.md') ? [path] : []
  })
}

/** A value of the frontmatter: plain, 'single' or "double" quoted (enough YAML for these pages). */
function frontmatterValue(frontmatter, key) {
  const line = frontmatter.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'))
  if (!line) return null
  const value = line[1].trim()
  if (value.startsWith('"')) return JSON.parse(value)
  if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'")
  return value
}

/** The first heading # of a page, outside code; through an <!--@include: ...--> if the page has none. */
function firstHeading(body, file) {
  const text = body.replace(/```[\s\S]*?```/g, '')
  const heading = text.match(/^# (.+)$/m)
  if (heading) return heading[1].replace(/\s*\{#[^}]*\}\s*$/, '').replaceAll('`', '').trim()
  const include = text.match(/<!--@include:\s*(.+?)\s*-->/)
  if (!include) return null
  const included = join(dirname(file), include[1])
  return firstHeading(readFileSync(included, 'utf8'), included)
}

const pages = pageFiles().map((file) => {
  const source = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  const match = source.match(/^---\n([\s\S]*?)\n---\n/)
  const frontmatter = match ? match[1] : ''
  const body = match ? source.slice(match[0].length) : source
  return {
    name: relative(WEBSITE, file).replaceAll('\\', '/'),
    description: frontmatterValue(frontmatter, 'description'),
    title: frontmatterValue(frontmatter, 'title') ?? firstHeading(body, file),
  }
})
const siteDescription = readFileSync(join(WEBSITE, '.vitepress/config.mjs'), 'utf8').match(/^\s+description:\s*'([^']+)'/m)[1]

/** The pages for which `bad` is true, with what is wrong. */
const offenders = (bad) => pages.filter(bad).map((page) => `${page.name}: ${JSON.stringify(page.description ?? page.title)}`)

test('finds the pages of the website', () => {
  assert.ok(pages.length >= 40, `only ${pages.length} pages`)
  assert.ok(pages.some((page) => page.name === 'guide/full-viewer.md'))
})

test('every page has a description', () => {
  assert.deepEqual(pages.filter((page) => !page.description).map((page) => page.name), [])
})

test(`each description is plain text of ${SHORTEST} to ${LONGEST} characters`, () => {
  const described = (page) => page.description !== null && page.description !== ''
  assert.deepEqual(offenders((page) => described(page) && /[`*<>[\]\n]/.test(page.description)), [], 'Markdown or a line break')
  assert.deepEqual(
    offenders((page) => described(page) && (page.description.length < SHORTEST || page.description.length > LONGEST)),
    [],
    'too short or too long',
  )
})

test('no two pages share a description, and none is the description of the whole site', () => {
  const seen = new Map()
  const same = []
  for (const { name, description } of pages) {
    if (!description) continue
    if (description === siteDescription) same.push(`${name}: the description of the whole site`)
    if (seen.has(description)) same.push(`${name} and ${seen.get(description)}`)
    seen.set(description, name)
  }
  assert.deepEqual(same, [])
})

test('every page has a title, and no two pages share one', () => {
  assert.deepEqual(pages.filter((page) => !page.title).map((page) => page.name), [], 'no title')
  const seen = new Map()
  const same = []
  for (const { name, title } of pages) {
    if (seen.has(title)) same.push(`"${title}": ${seen.get(title)} and ${name}`)
    seen.set(title, name)
  }
  assert.deepEqual(same, [])
})
