// 'vue-pdf-annotator/core' must stay free of interface code: no components, no styles, no mountPages().
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/** Every file of src/ that `start` imports, directly or through others. */
function importsOf(start) {
  const found = new Set()
  const visit = (url) => {
    if (found.has(url.href)) return
    found.add(url.href)
    if (!url.pathname.endsWith('.js')) return
    const code = readFileSync(url, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
    for (const [, path] of code.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) visit(new URL(path, url))
  }
  visit(new URL(start, import.meta.url))
  return [...found].map((href) => href.split('/src/')[1])
}

test('core.js imports no interface code', () => {
  const files = importsOf('../../src/core.js')
  assert.ok(files.includes('core/createPdfAnnotator.js') && files.length > 15, 'the imports were followed')
  assert.deepEqual(files.filter((file) => /\.vue$|\.css$|^components\/|mountPages/.test(file)), [])
})

test('the same check does find interface code in index.js', () => {
  const files = importsOf('../../src/index.js')
  assert.ok(files.some((file) => file.endsWith('.vue')) && files.includes('mountPages.js'))
})
