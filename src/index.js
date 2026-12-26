// src/index.js
// ---------------------------------------------------------------------------
// The library's PUBLIC ENTRY POINT. Anything exported here is what users can
// import from 'vue-pdf-annotator'. Everything else stays private/internal.
// ---------------------------------------------------------------------------

// Importing the CSS here lets Vite bundle it into `style.css` later (Phase 5).
import './style.css'

import PdfAnnotatorViewer from './components/PdfAnnotatorViewer.vue'
import PdfPages from './components/PdfPages.vue'
import PdfThumbnails from './components/PdfThumbnails.vue'
import PdfOutline from './components/PdfOutline.vue'
import PdfToolbar from './components/PdfToolbar.vue'
import PdfAnnotationList from './components/PdfAnnotationList.vue'
import PdfStyleBar from './components/PdfStyleBar.vue'
import PdfComments from './components/PdfComments.vue'
import PdfFindBar from './components/PdfFindBar.vue'
import PdfReviewSummary from './components/PdfReviewSummary.vue'
import PdfActivity from './components/PdfActivity.vue'
import PdfReplayBar from './components/PdfReplayBar.vue'

// THE FULL VIEWER:  import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
export { PdfAnnotatorViewer }

// BUILDING BLOCKS: the viewer's parts, to place in your own layout. Each works
// on one instance, given as :annotator="..." or once with provideAnnotator():
//   const annotator = createPdfAnnotator({ src: '/file.pdf' })
//   <PdfToolbar :annotator="annotator" />  <PdfPages :annotator="annotator" />
export { PdfPages, PdfThumbnails, PdfOutline, PdfToolbar, PdfAnnotationList, PdfComments, PdfStyleBar, PdfFindBar, PdfReviewSummary, PdfActivity, PdfReplayBar }
export { provideAnnotator, useAnnotator } from './core/context.js'

// WITHOUT A VUE TEMPLATE: the same pages in any element.
//   const pages = mountPages(annotator, { container: document.querySelector('#pages') })
export { mountPages, renderPage } from './mountPages.js'

// HEADLESS CORE: the same engine the viewer runs on.
//   const annotator = createPdfAnnotator({ src: '/file.pdf' })
//   annotator.on('annotation-created', (annotation, { source }) => ...)
// EVENTS lists every event name; SOURCES lists the values of `meta.source`.
export { createPdfAnnotator } from './core/createPdfAnnotator.js'
export { EVENTS, SOURCES } from './core/events.js'
// The format version written on every annotation (`schemaVersion`). Older saved
// annotations are upgraded automatically when loaded.
export { SCHEMA_VERSION } from './annotations/annotationModel.js'
// Before-hooks let you allow, change or cancel a change: annotator.addHook('before-delete', fn).
export { HOOKS } from './core/hooks.js'
// Errors from the API carry a stable `code` (see ERROR_CODES).
export { PdfAnnotatorError, ERROR_CODES } from './core/errors.js'

// PDF.js worker helpers (for developers who need a custom worker location):
//   configurePdfWorker({ workerSrc })  - set the worker once at app start
//   pdfjsVersion                       - the PDF.js version the worker must match
export { configurePdfWorker, pdfjsVersion } from './pdf/pdfWorker.js'

// Optional plugin export:  app.use(VuePdfAnnotator)  registers the component globally.
export default {
  install(app) {
    app.component('PdfAnnotatorViewer', PdfAnnotatorViewer)
  },
}
