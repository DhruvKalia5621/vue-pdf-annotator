// src/core.d.ts
// Types of 'vue-pdf-annotator/core': the headless part of the library.
// The values are those of src/core.js; every TYPE of the library is available too.
export {
  createPdfAnnotator,
  provideAnnotator,
  useAnnotator,
  EVENTS,
  SOURCES,
  SCHEMA_VERSION,
  HOOKS,
  PdfAnnotatorError,
  ERROR_CODES,
  configurePdfWorker,
  pdfjsVersion,
} from './index.js'
export type * from './index.js'
