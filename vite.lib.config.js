// vite.lib.config.js
// ---------------------------------------------------------------------------
// Builds the LIBRARY that other projects install:  npm run build  ->  dist/
//
//   dist/index.js     everything:  import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
//   dist/core.js      headless:    import { createPdfAnnotator } from 'vue-pdf-annotator/core'
//   dist/style.css    the styles:  import 'vue-pdf-annotator/style.css'
//   dist/*.d.ts       the types (copied from src/, they are written by hand)
//
// (The playground has its own config: vite.config.js.)
//
// NOT BUNDLED, the app provides them (see package.json):
//   vue          a peer dependency: the app's own Vue, never a second copy
//   pdfjs-dist   a dependency, installed with the library. Kept as a normal
//                import so the app's bundler loads it, including the PDF.js
//                worker file (see src/pdf/pdfWorker.js).
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const fromRoot = (path) => fileURLToPath(new URL(path, import.meta.url))

/** Copy the hand-written type files into dist/ (they are not compiled). */
function copyTypes() {
  return {
    name: 'copy-types',
    generateBundle() {
      for (const name of ['index.d.ts', 'core.d.ts']) {
        this.emitFile({ type: 'asset', fileName: name, source: readFileSync(fromRoot(`./src/${name}`), 'utf8') })
      }
    },
  }
}

/**
 * Keep `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)` AS IT IS.
 *
 * That line must reach the APP's bundler, which copies the worker file from
 * the app's pdfjs-dist and serves it (see src/pdf/pdfWorker.js). Left alone,
 * THIS build would handle it itself and paste the whole 1.3 MB worker into
 * our JavaScript as text. So `URL` is renamed before Vite looks at the file
 * and renamed back in the output (same length: source maps stay exact).
 * The build fails if the line does not come out intact, or not in dist/chunks/
 * (`fixWorkerUrl` in pdfWorker.js counts on that folder).
 */
function keepWorkerUrl() {
  const WORKER_LINE = /new URL\(\s*['"]pdfjs-dist\/build\/pdf\.worker\.min\.mjs['"],\s*import\.meta\.url\s*\)/
  return {
    name: 'keep-worker-url',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith('/src/pdf/pdfWorker.js')) return null
      return { code: code.replaceAll('new URL(', 'new U$L('), map: null }
    },
    renderChunk(code) {
      return code.includes('new U$L(') ? { code: code.replaceAll('new U$L(', 'new URL('), map: null } : null
    },
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter((file) => file.type === 'chunk')
      const withLine = chunks.filter((chunk) => WORKER_LINE.test(chunk.code))
      if (!withLine.length) {
        this.error(`The worker line did not survive the build. Expected: ${WORKER_LINE}`)
      }
      if (withLine.some((chunk) => !/^chunks\/[^/]+$/.test(chunk.fileName))) {
        this.error('The worker line must be in dist/chunks/. If that folder changes, change fixWorkerUrl in src/pdf/pdfWorker.js too.')
      }
      if (chunks.some((chunk) => chunk.code.includes('data:text/javascript'))) {
        this.error('A file was inlined into the JavaScript (probably the PDF.js worker).')
      }
    },
  }
}

export default defineConfig({
  plugins: [keepWorkerUrl(), vue(), copyTypes()],
  publicDir: false, // sample.pdf is for the playground, not for the package
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: true,
    // Readable output: the app's own build minifies everything anyway, and
    // developers can read and debug what they installed.
    minify: false,
    lib: {
      entry: { index: fromRoot('./src/index.js'), core: fromRoot('./src/core.js') },
      formats: ['es'],
      cssFileName: 'style',
    },
    rollupOptions: {
      external: [/^vue$/, /^pdfjs-dist(\/|$)/],
      output: {
        // Shared code goes into dist/chunks/, so the two entries stay small and clear.
        chunkFileNames: 'chunks/shared-[hash].js',
      },
    },
  },
})
