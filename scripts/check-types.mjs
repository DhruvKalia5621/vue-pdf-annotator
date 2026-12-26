// scripts/check-types.mjs
// ---------------------------------------------------------------------------
// Keeps src/index.d.ts honest. The types are written by hand, so this script
// compares them with the REAL code and fails when they drift apart:
//
//   - lists (events, sources, hooks, error codes, tools, layouts, themes,
//     annotation types, fonts...) against the string unions in the .d.ts
//   - the instance's methods against the PdfAnnotator interface
//   - every public component's defineProps / defineExpose against its types
//   - the exports of src/index.js and src/core.js against their .d.ts files
//
// Run with: npm run typecheck   (or: node scripts/check-types.mjs)
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

import { EVENTS, SOURCES } from '../src/core/events.js'
import { ERROR_CODES } from '../src/core/errors.js'
import { HOOKS, HOOK_OPTION_NAMES } from '../src/core/hooks.js'
import { TOOLS } from '../src/tools.js'
import { LAYOUTS } from '../src/layouts.js'
import { PANEL_TABS, THEMES } from '../src/constants.js'
import { ANNOTATION_TYPES, PLACELESS_TYPES, FONT_FAMILIES, TEXT_ALIGNS, LINE_END_STYLES, defaultAppearance } from '../src/annotations/annotationModel.js'

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
const parse = (path, text = readFileSync(root(path), 'utf8'), kind = ts.ScriptKind.TS) =>
  ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind)

const dts = parse('src/index.d.ts')
let failures = 0
let checks = 0

/** Compare two name lists, report what is missing on either side. */
function same(label, fromCode, fromTypes) {
  checks++
  const code = new Set(fromCode)
  const types = new Set(fromTypes)
  const missingInTypes = [...code].filter((name) => !types.has(name))
  const extraInTypes = [...types].filter((name) => !code.has(name))
  if (!missingInTypes.length && !extraInTypes.length) return
  failures++
  console.error(`✗ ${label}`)
  if (missingInTypes.length) console.error(`    in the code, missing in index.d.ts: ${missingInTypes.join(', ')}`)
  if (extraInTypes.length) console.error(`    in index.d.ts, not in the code:     ${extraInTypes.join(', ')}`)
}

// ----- Reading the .d.ts -----
const declarations = new Map()
dts.statements.forEach((node) => {
  if (node.name && ts.isIdentifier(node.name)) declarations.set(node.name.text, node)
  if (ts.isVariableStatement(node)) {
    for (const item of node.declarationList.declarations) declarations.set(item.name.text, node)
  }
})

function declaration(name) {
  const node = declarations.get(name)
  if (!node) throw new Error(`index.d.ts has no declaration named ${name}`)
  return node
}

/** The string literals of `type Name = 'a' | 'b'`. */
function unionOf(name) {
  const node = declaration(name)
  const literals = []
  const visit = (type) => {
    if (ts.isUnionTypeNode(type)) type.types.forEach(visit)
    else if (ts.isLiteralTypeNode(type) && ts.isStringLiteral(type.literal)) literals.push(type.literal.text)
    else throw new Error(`${name} is not a union of string literals`)
  }
  visit(node.type)
  return literals
}

const memberName = (member) => (member.name ? member.name.text ?? member.name.getText() : null)

/** Property / method names of an interface (and the interfaces it extends, if declared here). */
function membersOf(name) {
  const node = declaration(name)
  const names = node.members.map(memberName).filter(Boolean)
  for (const clause of node.heritageClauses ?? []) {
    for (const base of clause.types) {
      const baseName = base.expression.getText()
      if (declarations.has(baseName) && ts.isInterfaceDeclaration(declarations.get(baseName))) names.push(...membersOf(baseName))
    }
  }
  return [...new Set(names)]
}

// ----- 1. Lists -----
same('EVENTS vs PdfAnnotatorEventMap', EVENTS, membersOf('PdfAnnotatorEventMap'))
same('SOURCES vs EventSource', SOURCES, unionOf('EventSource'))
same('HOOKS vs HookName', HOOKS, unionOf('HookName'))
same('HOOKS vs HookMap', HOOKS, membersOf('HookMap'))
same('hook options vs HookOptions', Object.keys(HOOK_OPTION_NAMES), membersOf('HookOptions'))
same('ERROR_CODES vs ErrorCode', Object.keys(ERROR_CODES), unionOf('ErrorCode'))
same('TOOLS vs ToolId', TOOLS.map((tool) => tool.id), unionOf('ToolId'))
same('LAYOUTS vs LayoutMode', LAYOUTS.map((layout) => layout.id), unionOf('LayoutMode'))
same('THEMES vs Theme', THEMES, unionOf('Theme'))
same('PANEL_TABS vs PanelTab', PANEL_TABS, unionOf('PanelTab'))
same('annotation types vs AnnotationType', ANNOTATION_TYPES, unionOf('AnnotationType'))
same('fonts vs FontFamily', FONT_FAMILIES, unionOf('FontFamily'))
same('text aligns vs TextAlign', TEXT_ALIGNS, unionOf('TextAlign'))
same('line ends vs LineEndStyle', LINE_END_STYLES, unionOf('LineEndStyle'))

// Default appearance of each type vs its appearance interface.
const appearanceType = {
  rectangle: 'ShapeAppearance',
  ellipse: 'ShapeAppearance',
  arrow: 'ArrowAppearance',
  freehand: 'StrokeAppearance',
  highlight: 'HighlightAppearance',
  underline: 'TextMarkAppearance',
  strikeout: 'TextMarkAppearance',
  replace: 'TextMarkAppearance',
  insert: 'TextMarkAppearance',
  text: 'TextAppearance',
  comment: 'CommentAppearance',
}
for (const type of ANNOTATION_TYPES.filter((t) => !PLACELESS_TYPES.includes(t))) { // a page comment has no look
  same(`${type} appearance vs ${appearanceType[type]}`, Object.keys(defaultAppearance(type)), membersOf(appearanceType[type]))
}

// mountPages(): the part names, and the options update() can change.
{
  const source = parse('src/mountPages.js', undefined, ts.ScriptKind.JS)
  const constants = new Map()
  source.statements.filter(ts.isVariableStatement).forEach((node) => {
    for (const item of node.declarationList.declarations) constants.set(item.name.text, item.initializer)
  })
  same('mountPages parts vs MountPagesParts', constants.get('PART_SLOTS').properties.map(memberName), membersOf('MountPagesParts'))
  same('mountPages parts vs the slots of <PdfPages>', constants.get('PART_SLOTS').properties.map((p) => p.initializer.text), membersOf('PdfPagesSlots'))
  same('mountPages options vs MountPagesLook', constants.get('LOOK_OPTIONS').elements.map((e) => e.text), membersOf('MountPagesLook'))
}

// ----- 2. The instance's methods -----
// The object createPdfAnnotator() returns: the object literal with `getState`.
{
  const source = parse('src/core/createPdfAnnotator.js', undefined, ts.ScriptKind.JS)
  let returned = null
  const find = (node) => {
    if (
      ts.isReturnStatement(node) && node.expression && ts.isObjectLiteralExpression(node.expression) &&
      node.expression.properties.some((p) => memberName(p) === 'getState')
    ) returned = node.expression
    ts.forEachChild(node, find)
  }
  find(source)
  if (!returned) throw new Error('Could not find the object createPdfAnnotator() returns')
  const keys = returned.properties
    .filter((p) => !(p.name && ts.isComputedPropertyName(p.name))) // [INTERNAL] is private
    .map(memberName)
  same('instance methods vs PdfAnnotator', keys, membersOf('PdfAnnotator'))
}
same('getState() fields vs PdfAnnotatorState', Object.keys(EMPTY_STATE()), membersOf('PdfAnnotatorState'))

/** The keys getState() returns, read from its source. */
function EMPTY_STATE() {
  const source = parse('src/core/createPdfAnnotator.js', undefined, ts.ScriptKind.JS)
  let keys = null
  const find = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'getState') {
      const ret = node.body.statements.find(ts.isReturnStatement)
      keys = ret.expression.properties.map(memberName)
    }
    ts.forEachChild(node, find)
  }
  find(source)
  return Object.fromEntries(keys.map((key) => [key, true]))
}

// ----- 3. Components: props and exposed members -----
/** { props, exposed } of a .vue file's <script setup>. */
function readComponent(file) {
  const text = readFileSync(root(`src/components/${file}`), 'utf8')
  const script = /<script setup>([\s\S]*?)<\/script>/.exec(text)?.[1]
  if (!script) throw new Error(`${file} has no <script setup>`)
  const source = parse(file, script, ts.ScriptKind.JS)
  const result = { props: [], exposed: [] }
  const find = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const [arg] = node.arguments
      if (arg && ts.isObjectLiteralExpression(arg)) {
        if (node.expression.text === 'defineProps') result.props = arg.properties.map(memberName)
        if (node.expression.text === 'defineExpose') result.exposed = arg.properties.map(memberName)
      }
    }
    ts.forEachChild(node, find)
  }
  find(source)
  return result
}

/** Prop names of a props interface, leaving out the on… listeners. */
const propsOf = (name) => membersOf(name).filter((key) => !/^on[A-Z]/.test(key) && !key.startsWith('onUpdate:'))

const components = [
  { file: 'PdfAnnotatorViewer.vue', props: 'PdfAnnotatorViewerProps', exposed: 'PdfAnnotatorViewerExposed' },
  { file: 'PdfPages.vue', props: 'PdfPagesProps', exposedInline: 'PdfPages' },
  { file: 'PdfThumbnails.vue', props: 'PdfThumbnailsProps' },
  { file: 'PdfOutline.vue', props: 'PdfOutlineProps' },
  { file: 'PdfToolbar.vue', props: 'BlockProps' },
  { file: 'PdfStyleBar.vue', props: 'PdfStyleBarProps' },
  { file: 'PdfAnnotationList.vue', props: 'PdfAnnotationListProps' },
  { file: 'PdfComments.vue', props: 'PdfCommentsProps' },
  { file: 'PdfActivity.vue', props: 'PdfActivityProps' },
  { file: 'PdfReplayBar.vue', props: 'BlockProps' },
]
for (const component of components) {
  const real = readComponent(component.file)
  same(`${component.file} props vs ${component.props}`, real.props, propsOf(component.props))
  let typedExposed = []
  if (component.exposed) typedExposed = membersOf(component.exposed)
  if (component.exposedInline) {
    // ComponentType<Props, Slots, { ...exposed }>: the third type argument.
    const node = declaration(component.exposedInline)
    const literal = node.declarationList.declarations[0].type.typeArguments[2]
    typedExposed = literal.members.map(memberName)
  }
  same(`${component.file} defineExpose vs types`, real.exposed, typedExposed)
}

// ----- 4. Exports of index.js vs index.d.ts -----
{
  const source = parse('src/index.js', undefined, ts.ScriptKind.JS)
  const runtime = []
  for (const node of source.statements) {
    if (ts.isExportDeclaration(node) && node.exportClause) runtime.push(...node.exportClause.elements.map((e) => e.name.text))
    if (ts.isExportAssignment(node)) runtime.push('default')
  }
  const typed = []
  for (const node of dts.statements) {
    const isExported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    if (ts.isExportAssignment(node)) typed.push('default')
    if (!isExported) continue
    // Only VALUES exist at runtime (types and interfaces do not).
    if (ts.isVariableStatement(node)) typed.push(...node.declarationList.declarations.map((d) => d.name.text))
    if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) typed.push(node.name.text)
  }
  same('exports of src/index.js vs src/index.d.ts', runtime, [...new Set(typed)])
}

// ----- 5. Exports of src/core.js vs src/core.d.ts -----
{
  const runtime = []
  for (const node of parse('src/core.js', undefined, ts.ScriptKind.JS).statements) {
    if (ts.isExportDeclaration(node) && node.exportClause) runtime.push(...node.exportClause.elements.map((e) => e.name.text))
  }
  const typed = []
  for (const node of parse('src/core.d.ts').statements) {
    if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.exportClause) typed.push(...node.exportClause.elements.map((e) => e.name.text))
  }
  same('exports of src/core.js vs src/core.d.ts', runtime, typed)
}

if (failures) {
  console.error(`\n${failures} of ${checks} checks failed: update src/index.d.ts (or the code).`)
  process.exit(1)
}
console.log(`✓ index.d.ts matches the code (${checks} checks).`)
