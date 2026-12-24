import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import * as model from '../../src/annotations/annotationModel.js'
import { STYLE_CONTROLS, QUICK_CONTROLS, MAIN_COLOR_KEY, mainColorPatch, stepFontSize } from '../../src/annotations/styleControls.js'
import { sample, BOX } from './samples.js'

const { createAnnotation, patchAnnotation, sanitizeList, upgradeAnnotation, ANNOTATION_TYPES } = model
const appearanceOf = (type, appearance) => createAnnotation(sample(type, { appearance })).appearance

describe('every type with a place on the page', () => {
  for (const type of ANNOTATION_TYPES.filter((t) => !model.PLACELESS_TYPES.includes(t))) {
    test(`${type}: complete, with its default look, and unchanged by save and load`, () => {
      const a = createAnnotation(sample(type))
      assert.equal(a.type, type)
      assert.equal(a.schemaVersion, model.SCHEMA_VERSION)
      assert.ok(a.id)
      assert.deepEqual(a.appearance, model.defaultAppearance(type))
      assert.deepEqual([a.author, a.readOnly, a.custom], [null, false, {}])
      for (const key of ['x', 'y', 'width', 'height']) assert.equal(typeof a.geometry[key], 'number')
      assert.deepEqual(createAnnotation(JSON.parse(JSON.stringify(a))), a)
    })

    test(`${type}: has a name, an icon and style controls`, () => {
      assert.ok(model.ANNOTATION_LABELS[type])
      assert.ok(model.ANNOTATION_ICONS[type])
      assert.ok(STYLE_CONTROLS[type])
      assert.ok(QUICK_CONTROLS[type])
      assert.ok(MAIN_COLOR_KEY[type] in model.defaultAppearance(type))
    })
  }
})

describe('bad input gives null, never an error', () => {
  const bad = {
    nothing: undefined,
    null: null,
    'a string': 'rectangle',
    'a list': [],
    'an unknown type': { ...sample(), type: 'stamp' },
    'page 0': sample('rectangle', { pageNumber: 0 }),
    'page 1.5': sample('rectangle', { pageNumber: 1.5 }),
    'no geometry': sample('rectangle', { geometry: null }),
    'a box without size': sample('rectangle', { geometry: { ...BOX, width: 0 } }),
    'a box outside the page': sample('rectangle', { geometry: { ...BOX, x: 1.2 } }),
    'a box at NaN': sample('rectangle', { geometry: { ...BOX, x: NaN } }),
    'an arrow with one point': sample('arrow', { geometry: { points: [{ x: 0, y: 0 }] } }),
    'an arrow without length': sample('arrow', { geometry: { points: [{ x: 0.2, y: 0.2 }, { x: 0.2, y: 0.2 }] } }),
    'a drawing with a broken point': sample('freehand', { geometry: { points: [{ x: 0, y: 0 }, null] } }),
    'a highlight without rects': sample('highlight', { geometry: { rects: [] } }),
    'a highlight with a broken rect': sample('highlight', { geometry: { rects: [BOX, {}] } }),
    'a comment without a place': sample('comment', { geometry: {} }),
  }
  for (const [name, input] of Object.entries(bad)) test(name, () => assert.equal(createAnnotation(input), null))
})

describe('geometry', () => {
  test('a box is cut off at the page edge', () => {
    const { geometry } = createAnnotation(sample('rectangle', { geometry: { x: 0.9, y: 0.95, width: 0.5, height: 0.5 } }))
    assert.deepEqual(geometry, { x: 0.9, y: 0.95, width: 0.1, height: 0.05 })
  })

  test('the box around points and rects is worked out', () => {
    const drawing = createAnnotation(sample('freehand')).geometry
    assert.deepEqual([drawing.x, drawing.y, drawing.width, drawing.height], [0.1, 0.1, 0.3, 0.2])
    const mark = createAnnotation(sample('highlight')).geometry
    assert.deepEqual([mark.x, mark.y, mark.width, mark.height], [0.1, 0.1, 0.4, 0.05])
  })

  test('an arrow keeps only its two ends', () => {
    const points = [{ x: 0, y: 0 }, { x: 0.5, y: 0.1 }, { x: 1, y: 1 }]
    assert.deepEqual(createAnnotation(sample('arrow', { geometry: { points } })).geometry.points, [points[0], points[2]])
  })

  test('rotation: kept for text marks, left out when 0, ignored for shapes', () => {
    const rotated = (type, rotation) => {
      const input = sample(type)
      input.geometry.rotation = rotation
      return createAnnotation(input).geometry
    }
    assert.equal(rotated('highlight', 90).rotation, 90)
    assert.equal(rotated('replace', -90).rotation, 270)
    assert.equal('rotation' in rotated('underline', 360), false)
    assert.equal('rotation' in rotated('rectangle', 90), false)
  })

  test('an insertion is one line high: upright in normal text, lying down in sideways text', () => {
    const insert = (geometry) => createAnnotation(sample('insert', { geometry })).geometry
    assert.deepEqual(insert({ x: 0.3, y: 0.4, width: 0.2, height: 0.02 }), { x: 0.3, y: 0.4, width: 0, height: 0.02 })
    const sideways = { x: 0.3, y: 0.4, width: 0.02, height: 0, rotation: 90 }
    assert.deepEqual(insert(sideways), sideways)
    assert.ok(insert({ x: 0.3, y: 0.4 }).height > 0, 'a default line height')
  })
})

describe('appearance', () => {
  test('unsafe or wrong values fall back to the default', () => {
    const look = { strokeColor: 'url(https://example.com)', fillColor: 5, strokeWidth: -1, opacity: 'x', unknown: 1 }
    assert.deepEqual(appearanceOf('rectangle', look), model.defaultAppearance('rectangle'))
  })

  test('sizes and opacity have limits', () => {
    assert.equal(appearanceOf('arrow', { strokeWidth: 1e9 }).strokeWidth, 100)
    assert.equal(appearanceOf('text', { fontSize: 1e9 }).fontSize, 1000)
    assert.equal(appearanceOf('arrow', { opacity: 7 }).opacity, 1)
    assert.equal(appearanceOf('arrow', { opacity: -7 }).opacity, 0)
  })

  test('null means "none" only where that makes sense', () => {
    assert.equal(appearanceOf('rectangle', { fillColor: null }).fillColor, null)
    assert.notEqual(appearanceOf('rectangle', { strokeColor: null }).strokeColor, null)
    assert.notEqual(appearanceOf('comment', { fillColor: null }).fillColor, null)
  })

  test('only known fonts and alignments', () => {
    const look = appearanceOf('text', { fontFamily: 'serif', textAlign: 'justify', bold: 'yes', italic: true })
    assert.deepEqual([look.fontFamily, look.textAlign, look.bold, look.italic], ['serif', 'left', false, true])
  })

  test('the main color takes a fill of the same color along, but never a fill of its own or none', () => {
    const shape = (fillColor) => createAnnotation(sample('rectangle', { appearance: { strokeColor: '#E11D48', fillColor } }))
    assert.deepEqual(mainColorPatch(shape('#e11d48'), 'blue'), { strokeColor: 'blue', fillColor: 'blue' })
    assert.deepEqual(mainColorPatch(shape('#ffffff'), 'blue'), { strokeColor: 'blue' })
    assert.deepEqual(mainColorPatch(shape(null), 'blue'), { strokeColor: 'blue' })
  })

  test('font size steps stop at both ends', () => {
    const steps = [[14, 1], [14, -1], [15, 1], [48, 1], [8, -1]].map(([size, direction]) => stepFontSize(size, direction))
    assert.deepEqual(steps, [18, 12, 18, 48, 8])
  })
})

describe('content, author, dates and custom', () => {
  test('content: only the fields of the type, always text', () => {
    const content = (type, value) => createAnnotation(sample(type, { content: value })).content
    assert.deepEqual(content('replace', { quote: 'old', text: 'new', x: 1 }), { quote: 'old', text: 'new' })
    assert.deepEqual(content('insert', { text: 5 }), { text: '', before: '', after: '' })
    assert.deepEqual(content('text', null), { text: '', autoSize: true })
    assert.equal(content('rectangle', { text: 'x' }), undefined)
  })

  test('author: id and name only, and never without an id', () => {
    const author = (value) => createAnnotation(sample('rectangle', { author: value })).author
    assert.deepEqual(author({ id: 7, name: 'Ana', email: 'x' }), { id: '7', name: 'Ana' })
    assert.equal(author({ name: 'Ana' }), null)
  })

  test('a broken date becomes a real one', () => {
    const a = createAnnotation(sample('rectangle', { createdAt: 'not a date' }))
    assert.ok(!Number.isNaN(Date.parse(a.createdAt)))
    assert.equal(a.updatedAt, a.createdAt)
  })

  test('custom data is copied; data that is not JSON is dropped', () => {
    const custom = { deep: { n: 1 } }
    const a = createAnnotation({ ...sample(), custom })
    custom.deep.n = 2
    assert.equal(a.custom.deep.n, 1)
    const loop = {}
    loop.self = loop
    assert.deepEqual(createAnnotation({ ...sample(), custom: loop }).custom, {})
  })
})

describe('versions of saved data', () => {
  test('the first, flat format is upgraded', () => {
    const a = createAnnotation({ type: 'rectangle', pageNumber: 1, ...BOX, color: '#00ff00', strokeWidth: 5 })
    assert.deepEqual(a.geometry, BOX)
    assert.deepEqual([a.appearance.strokeColor, a.appearance.fillColor, a.appearance.strokeWidth], ['#00ff00', '#00ff00', 5])
    assert.equal(a.schemaVersion, 2)
    assert.equal('color' in a, false)
  })

  test('a newer or invalid version is refused, with one warning each', (t) => {
    const warn = t.mock.method(console, 'warn', () => {})
    for (const schemaVersion of [99, 99, -1, 'x']) assert.equal(upgradeAnnotation({ ...sample(), schemaVersion }), null)
    assert.equal(warn.mock.callCount(), 3)
  })
})

describe('patchAnnotation', () => {
  const original = createAnnotation(sample('rectangle', { id: 'a', custom: { k: 1 } }))

  test('merges, and leaves the original alone', () => {
    const before = structuredClone(original)
    const next = patchAnnotation(original, { geometry: { x: 0.5 }, appearance: { strokeColor: 'blue' } })
    assert.deepEqual([next.geometry.x, next.geometry.y], [0.5, 0.2])
    assert.deepEqual([next.appearance.strokeColor, next.appearance.strokeWidth], ['blue', 2])
    assert.deepEqual(original, before)
  })

  test('id, type, page and creation date never change', () => {
    const next = patchAnnotation(original, { id: 'b', type: 'ellipse', pageNumber: 9, createdAt: '2000-01-01T00:00:00Z' })
    for (const key of ['id', 'type', 'pageNumber', 'createdAt']) assert.equal(next[key], original[key])
  })

  test('custom is replaced, not merged', () => {
    assert.deepEqual(patchAnnotation(original, { custom: { z: 1 } }).custom, { z: 1 })
  })

  test('a change that would break it gives null', () => {
    assert.equal(patchAnnotation(original, { geometry: { width: 0 } }), null)
    assert.equal(patchAnnotation(original, null), null)
  })

  test('moving the box of an arrow moves its points', () => {
    const { points } = patchAnnotation(createAnnotation(sample('arrow')), { geometry: { x: 0.3 } }).geometry
    assert.deepEqual(points, [{ x: 0.3, y: 0.1 }, { x: 0.7, y: 0.3 }])
  })
})

test('sanitizeList drops broken items and repeated ids', () => {
  const list = sanitizeList([
    sample('rectangle', { id: 'a' }), null, sample('ellipse', { id: 'a' }), { type: 'x' }, sample('text', { id: 'b' }),
  ])
  assert.deepEqual(list.map((a) => [a.id, a.type]), [['a', 'rectangle'], ['b', 'text']])
  for (const value of [undefined, null, {}, 'x']) assert.deepEqual(sanitizeList(value), [])
})

test('what the user can do with each type', () => {
  const rules = Object.fromEntries(ANNOTATION_TYPES.map((type) => [type, [model.isMovable({ type }), model.resizeMode({ type })]]))
  assert.deepEqual(rules, {
    rectangle: [true, 'box'],
    ellipse: [true, 'box'],
    freehand: [true, 'box'],
    arrow: [true, 'ends'],
    text: [true, 'sides'],
    comment: [true, 'none'],
    highlight: [false, 'none'],
    underline: [false, 'none'],
    strikeout: [false, 'none'],
    replace: [false, 'none'],
    insert: [false, 'none'],
    'page-comment': [false, 'none'],
  })
})

test('read-only: the annotation itself, or the whole viewer', () => {
  assert.equal(model.isAnnotationLocked({ readOnly: false }), false)
  assert.equal(model.isAnnotationLocked({ readOnly: true }), true)
  assert.equal(model.isAnnotationLocked({ readOnly: false }, true), true)
})

describe('page comments: on a page, without a place on it', () => {
  const input = { type: 'page-comment', pageNumber: 3, content: { text: 'Dates are wrong here' }, author: { id: '7', name: 'Ana' } }

  test('saved with its page and text, no geometry, no look', () => {
    const a = createAnnotation(input)
    assert.deepEqual([a.type, a.pageNumber, a.geometry, a.appearance, a.content], ['page-comment', 3, null, {}, { text: 'Dates are wrong here' }])
    assert.deepEqual([a.replies, a.resolved, a.author], [[], null, { id: '7', name: 'Ana' }])
    assert.deepEqual(createAnnotation(JSON.parse(JSON.stringify(a))), a, 'unchanged by save and load')
    assert.deepEqual(model.ANNOTATION_LABELS['page-comment'], 'Page comment')
    assert.ok(model.ANNOTATION_ICONS['page-comment'])
  })

  test('a geometry given is dropped; the page is still needed', () => {
    assert.equal(createAnnotation({ ...input, geometry: BOX }).geometry, null)
    assert.equal(createAnnotation({ ...input, pageNumber: 0 }), null)
    assert.equal(createAnnotation({ ...input, pageNumber: undefined }), null)
  })

  test('changing its text, or its replies, keeps it a page comment', () => {
    const a = createAnnotation(input)
    const changed = patchAnnotation(a, { content: { text: 'Dates on page 3' }, geometry: { x: 0.5 } })
    assert.deepEqual([changed.content.text, changed.geometry], ['Dates on page 3', null])
    assert.equal(patchAnnotation(a, { replies: [{ text: 'Fixed' }] }).replies[0].text, 'Fixed')
  })

  test('a conversation whose text is its own opening comment (like a pin)', () => {
    const a = createAnnotation({ ...input, replies: [{ text: 'Agreed' }] })
    assert.equal(model.isConversation(createAnnotation(input)), true)
    assert.equal(model.openingComment(a), null)
    assert.equal(model.answerCount(a), 1)
  })
})
