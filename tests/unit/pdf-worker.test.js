// The address of the PDF.js worker file. (Opening PDFs with it is tested in a browser.)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixWorkerUrl } from '../../src/pdf/pdfWorker.js'

const FILE = 'pdfjs-dist/build/pdf.worker.min.mjs'

test('the wrong address from Vite 8 (development) is corrected', () => {
  const cases = {
    'npm': 'http://localhost:5173/node_modules',
    'an app in a subfolder': 'http://localhost:5173/shop/node_modules',
    'pnpm': 'http://localhost:5173/node_modules/.pnpm/vue-pdf-annotator@0.1.0_vue@3.5.0/node_modules',
    'a folder outside the app': 'http://localhost:5173/@fs/C:/work/node_modules',
  }
  for (const [name, folder] of Object.entries(cases)) {
    assert.equal(fixWorkerUrl(`${folder}/vue-pdf-annotator/dist/chunks/${FILE}`), `${folder}/${FILE}`, name)
  }
})

test('correct addresses are never changed', () => {
  for (const url of [
    `http://localhost:5173/node_modules/${FILE}`, // Vite 6 and 7, development
    `http://localhost:5173/node_modules/vue-pdf-annotator/node_modules/${FILE}`, // the library's own copy
    'https://example.com/assets/pdf.worker.min-Dk3f9a.mjs', // a finished build
    'https://example.com/vue-pdf-annotator/assets/pdf.worker.min-Dk3f9a.mjs', // hosted in a folder with our name
  ]) {
    assert.equal(fixWorkerUrl(url), url)
  }
})
