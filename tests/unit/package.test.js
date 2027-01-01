// What npm and GitHub show for the package: package.json points to the website, the code on GitHub
// and its Issues page, and every link and picture in the README has a full address. npm shows the
// README on its own page, where a path into the repository can lead nowhere. CHANGELOG.md starts
// with the version in package.json, so a new version cannot go out without its entry.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
const WEBSITE = 'https://vue-pdf-annotator.netlify.app'
const GITHUB = 'https://github.com/DhruvKalia5621/vue-pdf-annotator'

test('package.json points to the website, the code on GitHub and its Issues page', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.homepage, WEBSITE)
  assert.deepEqual(pkg.repository, { type: 'git', url: `git+${GITHUB}.git` })
  assert.deepEqual(pkg.bugs, { url: `${GITHUB}/issues` })
})

test('CHANGELOG.md starts with the version in package.json, and each version has a date, newest first', () => {
  const changelog = read('CHANGELOG.md')
  const headings = [...changelog.matchAll(/^## .*$/gm)].map((match) => match[0])
  const versions = headings.map((heading) => heading.match(/^## (\d+)\.(\d+)\.(\d+) \((\d{4}-\d{2}-\d{2})\)$/))
  assert.deepEqual(headings.filter((_, index) => !versions[index]), [], 'each version heading is "## 1.2.3 (YYYY-MM-DD)"')
  assert.equal(versions[0].slice(1, 4).join('.'), JSON.parse(read('package.json')).version)
  const order = versions.map((match) => match.slice(1, 4).map(Number))
  const newer = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
  assert.ok(order.every((version, index) => index === 0 || newer(order[index - 1], version) > 0), 'the newest version first')
  assert.ok(versions.every((match, index) => index === 0 || versions[index - 1][4] >= match[4]), 'the newest date first')
})

test('every link in CHANGELOG.md has a full address', () => {
  const targets = [...read('CHANGELOG.md').matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1])
  assert.deepEqual(targets.filter((target) => !target.startsWith('https://')), [])
})

test('every link and picture in the README has a full address, or goes to one of its headings', () => {
  const readme = read('README.md')
  const targets = [...readme.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1])
  assert.ok(targets.length >= 5, `only ${targets.length} links found`)
  const headings = [...readme.matchAll(/^#+ (.+)$/gm)].map((match) => '#' + match[1].trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'))
  const broken = targets.filter((target) => (target.startsWith('#') ? !headings.includes(target) : !target.startsWith('https://')))
  assert.deepEqual(broken, [])
})
