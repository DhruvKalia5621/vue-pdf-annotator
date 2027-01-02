// The Claude Code plugin (plugin/, listed by .claude-plugin/marketplace.json): it only says true
// things about the package. Its names and version match package.json; each skill has a valid
// header, fits Claude Code's limits and links only to files that exist; api.md is the same as
// docs/headless-api.md; every function, component, prop and event the skills name exists in the
// types; and the main skill says what people most often get wrong. The code examples in the skills
// are compiled by npm run typecheck (scripts/plugin-examples.mjs), and npm run plugin:validate
// runs Claude Code's own check.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const PLUGIN = join(ROOT, 'plugin')
const read = (path) => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n')
const json = (path) => JSON.parse(read(path))
const pkg = json('package.json')
const NAME = 'vue-pdf-annotator'
const SKILLS = ['add-viewer', 'vue-pdf-annotator']

/** A value of the frontmatter: plain, 'single' or "double" quoted (enough YAML for these files). */
function frontmatterValue(frontmatter, key) {
  const line = frontmatter.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'))
  if (!line) return null
  const value = line[1].trim()
  if (value.startsWith('"')) return JSON.parse(value)
  if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'")
  return value
}

/** Every skill: its folder name, frontmatter, body and the body without its code blocks. */
function skills() {
  const folder = join(PLUGIN, 'skills')
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const path = `plugin/skills/${entry.name}/SKILL.md`
      const source = existsSync(join(ROOT, path)) ? read(path) : ''
      const match = source.match(/^---\n([\s\S]*?)\n---\n/)
      const body = match ? source.slice(match[0].length) : source
      return { name: entry.name, path, source, frontmatter: match ? match[1] : null, body, prose: body.replace(/```[\s\S]*?```/g, '') }
    })
}
const skill = (name) => skills().find((found) => found.name === name)

/** Every name the types declare: exports, interface members (props, methods, events) and string literals. */
function declaredNames() {
  const names = new Set()
  for (const file of ['src/index.d.ts', 'src/core.d.ts']) {
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true)
    const visit = (node) => {
      const named = ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node) || ts.isVariableDeclaration(node) || ts.isPropertySignature(node) ||
        ts.isMethodSignature(node) || ts.isMethodDeclaration(node) || ts.isPropertyDeclaration(node) || ts.isExportSpecifier(node)
      if (named && node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) names.add(node.name.text)
      if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) names.add(node.literal.text)
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return names
}

/** Names from Vue, the browser and JavaScript that the skills may use in `code` without the types knowing them. */
const NOT_OURS = new Set(['ref', 'reactive', 'computed', 'watch', 'watchEffect', 'onMounted', 'onBeforeUnmount', 'defineProps',
  'defineEmits', 'defineExpose', 'createApp', 'nextTick', 'h', 'fetch', 'parse', 'stringify', 'getItem', 'setItem', 'querySelector',
  'getElementById', 'import', 'require', 'ClientOnly', 'defineAsyncComponent'])

const camel = (name) => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())

test('the marketplace lists the plugin from plugin/, by the same name', () => {
  const market = json('.claude-plugin/marketplace.json')
  assert.equal(market.name, NAME)
  assert.deepEqual(market.owner, { name: 'dhruv_devo' })
  assert.equal(market.plugins.length, 1)
  const [entry] = market.plugins
  assert.equal(entry.name, NAME)
  assert.equal(entry.source, './plugin')
  assert.ok(entry.description?.length > 20, 'a description for /plugin')
  assert.equal(entry.version, undefined, 'the version is only in plugin.json (Claude Code warns when both have one)')
})

test('plugin.json: the same name, the package version, the links of package.json, no email', () => {
  const manifest = json('plugin/.claude-plugin/plugin.json')
  assert.equal(manifest.name, NAME)
  assert.match(manifest.name, /^[a-z0-9]+(-[a-z0-9]+)*$/, 'kebab-case')
  assert.doesNotMatch(manifest.name, /^(claude|anthropic|anthropics|cc-plugin)(-|$)/, 'a name Claude Code does not allow')
  assert.equal(manifest.version, pkg.version)
  assert.ok(manifest.description?.length > 20)
  assert.deepEqual(manifest.author, { name: 'dhruv_devo' })
  assert.equal(manifest.homepage, pkg.homepage)
  assert.equal(manifest.repository, pkg.repository.url.replace(/^git\+/, '').replace(/\.git$/, ''))
  assert.equal(manifest.license, pkg.license)
  assert.ok(Array.isArray(manifest.keywords) && manifest.keywords.length > 0)
})

test('the plugin has its two skills, each with a valid header', () => {
  assert.deepEqual(skills().map((found) => found.name).sort(), SKILLS)
  for (const { name, path, source, frontmatter } of skills()) {
    assert.ok(source.startsWith('---\n'), `${path}: the header (---) must be the first line`)
    assert.ok(frontmatter !== null, `${path}: a header between --- lines`)
    assert.equal(frontmatterValue(frontmatter, 'name'), name, `${path}: name is the folder name`)
    const description = frontmatterValue(frontmatter, 'description') ?? ''
    const whenToUse = frontmatterValue(frontmatter, 'when_to_use') ?? ''
    assert.ok(description.length >= 80, `${path}: a description that says when to use it`)
    assert.ok(description.length + whenToUse.length <= 1536, `${path}: description and when_to_use fit Claude Code's 1,536 characters`)
    assert.ok(source.split('\n').length < 500, `${path}: under 500 lines (details go into other files)`)
  }
})

test('add-viewer runs only when someone types it; the main skill Claude may use by itself', () => {
  assert.equal(frontmatterValue(skill('add-viewer').frontmatter, 'disable-model-invocation'), 'true')
  assert.ok(frontmatterValue(skill('add-viewer').frontmatter, 'argument-hint'), 'argument-hint: the four ways')
  assert.equal(frontmatterValue(skill('vue-pdf-annotator').frontmatter, 'disable-model-invocation'), null)
})

test('every link in the skills goes to a file of the plugin that exists, or has a full address', () => {
  const broken = []
  for (const { name, path, prose } of skills()) {
    const links = [...prose.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1])
    const rooted = [...prose.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^\s`)"']+)/g)].map((match) => match[1])
    for (const link of links) {
      if (link.startsWith('https://')) continue
      const target = normalize(join(PLUGIN, 'skills', name, link))
      if (!target.startsWith(PLUGIN + sep) || !existsSync(target)) broken.push(`${path}: ${link}`)
    }
    for (const link of rooted) if (!existsSync(join(PLUGIN, link))) broken.push(`${path}: \${CLAUDE_PLUGIN_ROOT}/${link}`)
  }
  assert.deepEqual(broken, [])
})

test('api.md is the same as docs/headless-api.md', () => {
  assert.equal(read('plugin/skills/vue-pdf-annotator/api.md'), read('docs/headless-api.md'))
})

test('every function, component, prop and event the skills name in `code` exists in the types', () => {
  const names = declaredNames()
  const unknown = []
  for (const { path, prose } of skills()) {
    for (const [, span] of prose.matchAll(/`([^`\n]+)`/g)) {
      const found = [
        ...[...span.matchAll(/([A-Za-z_$][\w$]*)\s*\(/g)].map((match) => match[1]),
        ...(span.match(/\bPdf[A-Z]\w*/g) ?? []),
        ...[...span.matchAll(/^(?:@|:|v-model:)([a-z][\w-]*)/g)].map((match) => match[1]),
      ]
      for (const name of found) {
        if (!NOT_OURS.has(name) && !names.has(name) && !names.has(camel(name))) unknown.push(`${path}: ${name} (in \`${span}\`)`)
      }
    }
  }
  assert.deepEqual(unknown, [])
})

test('every import path of the package the skills name is one package.json offers', () => {
  const offered = Object.keys(pkg.exports).map((key) => key.replace(/^\./, NAME))
  const wrong = []
  for (const { path, source } of skills()) {
    // In quotes ('vue-pdf-annotator/core'), or a `code` span of its own; not a file path such as node_modules/vue-pdf-annotator/dist
    const found = [...source.matchAll(/['"](vue-pdf-annotator\/[^'"\s]+)['"]/g), ...source.matchAll(/`(vue-pdf-annotator\/[^`\s]+)`/g)]
    assert.ok(path.includes('add-viewer') || found.length > 0, `${path}: no import paths found`)
    for (const [, name] of found) if (!offered.includes(name)) wrong.push(`${path}: ${name}`)
  }
  assert.deepEqual(wrong, [])
})

test('the main skill says which version it is for, and what people most often get wrong', () => {
  const { body } = skill('vue-pdf-annotator')
  const must = [
    `vue-pdf-annotator ${pkg.version}`, // the version it describes
    'npm install vue-pdf-annotator',
    "import 'vue-pdf-annotator/style.css'", // without it the viewer has no styles
    'height', // the viewer fills the element around it
    'v-model:annotations',
    'exportAnnotations()',
    'Vue 3.4',
    'Full viewer', 'Viewer + slots', 'Building blocks', 'Headless', // the four ways
    'mountPages()', 'renderPage()', 'createPdfAnnotator()',
    'Chrome', 'Nuxt', 'not inside the PDF', // the known limits
    '[api.md](api.md)',
  ]
  assert.deepEqual(must.filter((text) => !body.includes(text)), [])
})

test('add-viewer names the four ways, and follows the main skill', () => {
  const { body } = skill('add-viewer')
  const must = ['Full viewer', 'Viewer + slots', 'Building blocks', 'Headless', '$ARGUMENTS', '${CLAUDE_PLUGIN_ROOT}/skills/vue-pdf-annotator/SKILL.md']
  assert.deepEqual(must.filter((text) => !body.includes(text)), [])
})

// Where people learn about the plugin: the README (GitHub and npm), the plugin's own README and the
// website's page. Each gives the install commands with the names of marketplace.json, so a rename
// can't leave a command behind that no longer works. The README and the page also name the Plugins
// window (/plugins), which is what people who use Claude Code in VS Code see.
test('the README, the plugin README and the website page give the right install commands', () => {
  const market = json('.claude-plugin/marketplace.json')
  const plugin = market.plugins[0].name
  const repo = pkg.repository.url.replace(/^git\+https:\/\/github\.com\//, '').replace(/\.git$/, '')
  const add = `/plugin marketplace add ${repo}`
  const install = `/plugin install ${plugin}@${market.name}`
  const page = 'website/guide/claude-code.md'
  const vscode = [`\`/plugins\``, `\`${repo}\` on the **Marketplaces** tab`, `**${plugin}** on the **Plugins** tab`]
  const places = { 'README.md': [add, install, ...vscode, `/${plugin}:add-viewer`, `${pkg.homepage}/guide/claude-code`], 'plugin/README.md': [add, install], [page]: [add, install, ...vscode, `/${plugin}:add-viewer`, `/plugin marketplace update ${market.name}`] }
  const ways = frontmatterValue(skill('add-viewer').frontmatter, 'argument-hint').replace(/[[\]]/g, '').split('|').map((way) => `\`${way.trim()}\``)
  places[page].push(...ways) // the page says what each way of add-viewer adds
  const missing = Object.entries(places).flatMap(([path, must]) => (existsSync(join(ROOT, path)) ? must.filter((text) => !read(path).includes(text)).map((text) => `${path}: ${text}`) : [`${path}: the file is missing`]))
  assert.deepEqual(missing, [])
  assert.match(read('website/.vitepress/config.mjs'), /link: '\/guide\/claude-code'/, 'the page is in the menu')
})
