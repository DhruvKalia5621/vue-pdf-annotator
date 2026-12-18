import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isColor } from '../../src/utils/color.js'
import { contrastColor } from '../../src/utils/contrast.js'

// Node has no CSS.supports, so these check the SHAPE of a color only. A made-up
// name such as "notacolor" can only be refused by a browser.

const COLORS = [
  '#fff', '#ffff', '#e11d48', '#E11D48', '#e11d4880', 'red', 'transparent', 'currentColor',
  'rgb(1, 2, 3)', 'rgb(1 2 3 / 50%)', 'hsl(120deg, 50%, 50%)', 'oklch(0.7 0.1 200)', 'var(--brand)',
]
for (const color of COLORS) test(`accepts ${color}`, () => assert.equal(isColor(color), true))

const NOT_COLORS = [
  '', '#ff', '#fffff', '#ggg', 'url(https://example.com/x)', 'URL(#a)', 'red;background:url(x)', 'rgb(url(x))',
  'rgb(1,2,3) url(x)', 'image-set("x" 1x)', 'var(--a, url(x))', '"><script>', 'red\n', 'a'.repeat(101),
  null, undefined, 7, {}, ['red'],
]
for (const value of NOT_COLORS) {
  test(`refuses ${String(JSON.stringify(value)).slice(0, 40)}`, () => assert.equal(isColor(value), false))
}

test('contrastColor: dark on light colors, white on dark ones', () => {
  assert.equal(contrastColor('#ffffff'), '#1f2937')
  assert.equal(contrastColor('#facc15'), '#1f2937')
  assert.equal(contrastColor('#000000'), '#ffffff')
  assert.equal(contrastColor('#e11d48'), '#ffffff')
  assert.equal(contrastColor('var(--brand)'), '#ffffff')
})
