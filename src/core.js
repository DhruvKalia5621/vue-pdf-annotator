// src/core.js
// ---------------------------------------------------------------------------
// The HEADLESS entry point:  import { createPdfAnnotator } from 'vue-pdf-annotator/core'
//
// Everything to build your own interface, and NO components: an app that
// draws its own UI does not download the viewer's. (It still needs `vue`:
// the state is Vue-reactive. Import 'vue-pdf-annotator' for the components.)
//
// Keep this list in step with src/core.d.ts (npm run typecheck checks it).
// ---------------------------------------------------------------------------
export { createPdfAnnotator } from './core/createPdfAnnotator.js'
export { provideAnnotator, useAnnotator } from './core/context.js'
export { EVENTS, SOURCES } from './core/events.js'
export { SCHEMA_VERSION } from './annotations/annotationModel.js'
export { HOOKS } from './core/hooks.js'
export { PdfAnnotatorError, ERROR_CODES } from './core/errors.js'
export { configurePdfWorker, pdfjsVersion } from './pdf/pdfWorker.js'
