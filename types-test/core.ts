// types-test/core.ts
// The headless entry: values from src/core.js, and every type of the library.
import { createPdfAnnotator, EVENTS, type Annotation, type PdfAnnotator } from 'vue-pdf-annotator/core'

const annotator: PdfAnnotator = createPdfAnnotator({ src: '/file.pdf' })
annotator.on('annotation-created', (annotation: Annotation) => annotation.id)
const names: readonly string[] = EVENTS

import { PdfAnnotatorViewer } from 'vue-pdf-annotator/core'
// @ts-expect-error components are not part of the core entry (only their types are)
const viewer = PdfAnnotatorViewer

export { annotator, names, viewer }
