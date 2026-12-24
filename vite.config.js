// vite.config.js
// ---------------------------------------------------------------------------
// Vite config for the PLAYGROUND (npm run dev, npm run build:playground).
// The library package itself is built by vite.lib.config.js (npm run build).
//
// Idea: the `playground/` folder is a normal Vue app that consumes the library
// exactly like a real user would, via `import ... from 'vue-pdf-annotator'`.
// ---------------------------------------------------------------------------
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { existsSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

// The large PDF for the playground's "Large PDF" button, or null. Large files are
// not in the repository: `npm run make:large-pdf` makes large-sample.pdf.
const largePdf =
  ['sample-drawings.pdf', 'large-sample.pdf'].find((name) => existsSync(fileURLToPath(new URL(`./public/${name}`, import.meta.url)))) ?? null

// Say "this file can be downloaded in parts" on every PDF answer, like real
// file servers do (nginx, S3, CDNs). Vite's server already answers Range
// requests (206), but only sends `Accept-Ranges: bytes` on those, and PDF.js
// looks for it on the FIRST answer before it uses ranges. Without it, the
// playground's "Load on demand" would still download the whole file.
function pdfAcceptRanges() {
  const addHeader = (req, res, next) => {
    if (req.url?.split('?')[0].endsWith('.pdf')) res.setHeader('Accept-Ranges', 'bytes')
    next()
  }
  return {
    name: 'pdf-accept-ranges',
    // (Block bodies: a function RETURNED from these hooks would run as a later hook.)
    configureServer(server) {
      server.middlewares.use(addHeader)
    },
    configurePreviewServer(server) {
      server.middlewares.use(addHeader)
    },
  }
}

export default defineConfig({
  // The playground app is the "website" Vite serves during development.
  root: 'playground',

  // `public/` (holds sample.pdf) lives at the project root, so point to it.
  publicDir: '../public',

  // Lets Vite understand .vue files.
  plugins: [vue(), pdfAcceptRanges()],

  // __LARGE_PDF__: read by playground/FullViewer.vue.
  // __PLAYGROUND_PDF__: the PDF the playground opens first (playground/pdfs.js);
  // null means our Quick tour. The browser tests set PLAYGROUND_PDF=/sample.pdf.
  define: { __LARGE_PDF__: JSON.stringify(largePdf), __PLAYGROUND_PDF__: JSON.stringify(process.env.PLAYGROUND_PDF || null) },

  // 'mpa' = no "single-page app" fallback: a missing file gets a real 404
  // instead of index.html. Without this the playground's "Missing file" test
  // would receive HTML and show "not a valid PDF" instead of "not found".
  appType: 'mpa',

  resolve: {
    alias: {
      // The playground imports 'vue-pdf-annotator'. During development we map
      // that name to our source code, so edits show up instantly (hot reload).
      'vue-pdf-annotator/style.css': fileURLToPath(new URL('./src/style.css', import.meta.url)),
      'vue-pdf-annotator/core': fileURLToPath(new URL('./src/core.js', import.meta.url)),
      'vue-pdf-annotator': fileURLToPath(new URL('./src/index.js', import.meta.url)),
    },
  },

  build: {
    // Where `npm run build:playground` writes its output.
    outDir: '../dist-playground',
    emptyOutDir: true,
    // Four demo pages: the full viewer, the building blocks, the slots and mountPages().
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./playground/index.html', import.meta.url)),
        mount: fileURLToPath(new URL('./playground/mount.html', import.meta.url)),
      },
    },
  },
})
