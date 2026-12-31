// What npm shows for the package: package.json points to the website, the code on GitHub and its
// Issues page, and every link and picture in the README has a full address. npm shows the README on
// its own page, where a path into the repository can lead nowhere.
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

test('every link and picture in the README has a full address, or goes to one of its headings', () => {
  const readme = read('README.md')
  const targets = [...readme.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1])
  assert.ok(targets.length >= 5, `only ${targets.length} links found`)
  const headings = [...readme.matchAll(/^#+ (.+)$/gm)].map((match) => '#' + match[1].trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'))
  const broken = targets.filter((target) => (target.startsWith('#') ? !headings.includes(target) : !target.startsWith('https://')))
  assert.deepEqual(broken, [])
})
