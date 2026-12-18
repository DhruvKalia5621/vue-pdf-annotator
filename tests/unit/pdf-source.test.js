import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSource, isSameSource } from '../../src/pdf/pdfSource.js'
import { describeLoadError } from '../../src/pdf/pdfLoader.js'
import { ERROR_CODES } from '../../src/core/errors.js'
import { computeThumbnailSize, MAX_THUMBNAIL_PIXELS } from '../../src/pdf/pdfThumbnail.js'

const bytes = () => new Uint8Array([1, 2, 3])

describe('normalizeSource (what can be opened)', () => {
  test('nothing, a URL, bytes or a file', () => {
    const kind = (value) => normalizeSource(value).kind
    for (const value of [undefined, null, '', '   ', { url: '' }]) assert.equal(kind(value), 'none')
    for (const value of ['/a.pdf', new URL('https://example.com/a.pdf'), { url: '/a.pdf' }]) assert.equal(kind(value), 'url')
    for (const value of [bytes(), bytes().buffer, { data: bytes() }]) assert.equal(kind(value), 'data')
    for (const value of [new Blob(['x']), { data: new Blob(['x']) }]) assert.equal(kind(value), 'file')
  })

  test('anything else is refused with the code invalid-options', () => {
    const bad = [
      5, true, [], {}, () => {}, new Uint8Array(0), new Blob([]), { url: 5 }, { url: '/a', data: bytes() },
      { url: '/a', httpHeaders: 'x' }, { url: '/a', httpHeaders: { a: 1 } }, { url: '/a', withCredentials: 'yes' },
    ]
    for (const value of bad) assert.throws(() => normalizeSource(value), { code: 'invalid-options' })
  })

  test("the caller's bytes are copied, and every load gets fresh ones", async () => {
    const mine = bytes()
    const source = normalizeSource(mine)
    mine[0] = 99
    const { data } = await source.getParams()
    structuredClone(data, { transfer: [data.buffer] }) // empties it, like PDF.js does
    assert.equal(data.length, 0)
    assert.deepEqual([...(await source.getParams()).data], [1, 2, 3])
    assert.equal(mine.length, 3)
  })

  test('a view on part of a buffer: only that part', async () => {
    const part = new Uint8Array([9, 1, 2, 9]).subarray(1, 3)
    assert.deepEqual([...(await normalizeSource(part).getParams()).data], [1, 2])
  })

  test('headers go to the request, never into the label people see', async () => {
    const input = { url: '/a.pdf', httpHeaders: { Authorization: 'secret' }, withCredentials: true }
    const source = normalizeSource(input)
    assert.equal(source.label, '/a.pdf')
    assert.deepEqual(await source.getParams(), input)
  })
})

test('isSameSource: the same URL and headers, or the very same bytes', () => {
  const data = bytes()
  const withHeader = (value) => ({ url: '/a', httpHeaders: { a: value } })
  assert.equal(isSameSource(withHeader('1'), withHeader('1')), true)
  assert.equal(isSameSource(withHeader('1'), withHeader('2')), false)
  assert.equal(isSameSource(null, ''), true)
  assert.equal(isSameSource({ data }, { data }), true)
  assert.equal(isSameSource(data, bytes()), false)
})

describe('describeLoadError', () => {
  const error = (name, more = {}) => Object.assign(new Error(), { name, ...more })
  const cases = [
    [error('ResponseException', { status: 404 }), 'not-found'],
    [error('ResponseException', { status: 410 }), 'not-found'],
    [error('ResponseException', { status: 401 }), 'access-denied'],
    [error('ResponseException', { status: 403 }), 'access-denied'],
    [error('ResponseException', { status: 500 }), 'load-failed'],
    [error('ResponseException', { status: 0 }), 'network-error'],
    [error('UnknownErrorException', { message: 'Failed to fetch' }), 'network-error'],
    [error('TypeError', { message: 'Load failed' }), 'network-error'],
    [error('InvalidPDFException'), 'invalid-pdf'],
    [error('PasswordException', { code: 1 }), 'password-required'],
    [error('PasswordException', { code: 2 }), 'password-incorrect'],
    [error('NotReadableError'), 'file-unreadable'],
    [error('Error', { message: 'The API version "6.4.299" does not match the Worker version "5.4.1".' }), 'worker-mismatch'],
    [error('Strange'), 'load-failed'],
    [undefined, 'load-failed'],
  ]
  for (const [input, code] of cases) {
    test(`${input?.name ?? 'nothing'} ${input?.status ?? input?.code ?? ''} -> ${code}`, () => {
      const result = describeLoadError(input)
      assert.equal(result.code, code)
      assert.ok(result.message)
      assert.ok(code in ERROR_CODES, 'a documented code')
    })
  }
})

test('thumbnail size: fits inside, keeps its proportions, never huge', () => {
  const page = { width: 600, height: 800 }
  const size = computeThumbnailSize(page, { maxWidth: 150, maxHeight: 100, pixelRatio: 2 })
  assert.deepEqual([size.width, size.height, size.pixelWidth, size.pixelHeight], [75, 100, 150, 200])
  const huge = computeThumbnailSize(page, { maxWidth: 1e6, pixelRatio: 4 })
  assert.equal(Math.max(huge.pixelWidth, huge.pixelHeight), MAX_THUMBNAIL_PIXELS)
})
