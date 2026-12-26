// types-test/usage.ts
// Headless usage, as a developer would write it. Only TYPE-CHECKED, never run.
// Lines marked @ts-expect-error are mistakes the types MUST reject: if one
// stops being an error, the check fails.
import VuePdfAnnotator, {
  createPdfAnnotator,
  configurePdfWorker,
  provideAnnotator,
  useAnnotator,
  PdfAnnotatorError,
  ERROR_CODES,
  EVENTS,
  HOOKS,
  SOURCES,
  SCHEMA_VERSION,
  pdfjsVersion,
  type Annotation,
  type AnnotationInput,
  type ErrorCode,
  type PdfAnnotator,
  type PdfSource,
} from 'vue-pdf-annotator'
import { createApp } from 'vue'

// ----- Creating -----
const annotator: PdfAnnotator = createPdfAnnotator({
  src: '/sample.pdf',
  user: { id: 7, name: 'Ana' },
  initialZoom: 'fit-page',
  layoutMode: 'facing',
  hooks: {
    beforeDelete: (annotation, { user }) => annotation.author?.id === user?.id,
  },
})
createPdfAnnotator()
// @ts-expect-error unknown layout
createPdfAnnotator({ layoutMode: 'grid' })
// @ts-expect-error unknown hook option
createPdfAnnotator({ hooks: { afterDelete: () => {} } })

// ----- Sources -----
declare const file: File
declare const bytes: Uint8Array
const sources: PdfSource[] = [
  '/a.pdf',
  new URL('https://example.com/a.pdf'),
  file,
  bytes,
  bytes.buffer as ArrayBuffer,
  // @ts-expect-error a SharedArrayBuffer is refused (at runtime too)
  new SharedArrayBuffer(8),
  { url: '/a.pdf', httpHeaders: { Authorization: 'Bearer x' }, withCredentials: true },
  { data: bytes },
  null,
]
void annotator.load(file).then((opened: boolean) => opened)
// @ts-expect-error a number is not a source
annotator.load(42)
// @ts-expect-error headers must be strings
annotator.load({ url: '/a.pdf', httpHeaders: { 'X-Id': 5 } })

// With the annotations of the new PDF
const opening: Promise<boolean> = annotator.load('/b.pdf', { annotations: [], password: 'x' })
annotator.load('', { annotations: annotator.exportAnnotations() })
// @ts-expect-error undefined is refused: leave `annotations` out to keep the current ones
annotator.load('/b.pdf', { annotations: undefined })
// @ts-expect-error null is refused
annotator.load('/b.pdf', { annotations: null })
console.log(opening)

// ----- State -----
const page: number = annotator.state.currentPage
const tool = annotator.state.activeTool
if (tool === 'select') {
  /* narrowing works */
}
// @ts-expect-error state is read-only
annotator.state.currentPage = 3
const snapshot = annotator.getState()
snapshot.currentPage = 4 // a snapshot is a plain copy: allowed

// ----- Methods -----
const now: number = annotator.goToPage(3)
const zoom = annotator.setZoom('fit-width')
const scale: number = zoom.scale
annotator.setZoom(1.5)
// @ts-expect-error unknown zoom mode
annotator.setZoom('fit-height')
const ok: boolean = annotator.setTool('arrow')
// @ts-expect-error unknown tool
annotator.setTool('laser')
annotator.setLayoutMode('continuous-facing')

// ----- Events -----
const stop = annotator.on('annotation-created', (annotation, meta) => {
  const id: string = annotation.id
  const source: 'user' | 'api' | 'sync' | 'system' = meta.source
  if (annotation.type === 'text') {
    const text: string = annotation.content.text // narrowed to TextAnnotation
  }
  if (annotation.type === 'arrow') {
    const [start, end] = annotation.geometry.points
    const x: number = start.x + end.x
  }
})
stop()
annotator.on('page-change', (pageNumber) => {
  const n: number = pageNumber
})
annotator.on('annotation-deleted', (id) => {
  const s: string = id
})
annotator.on('error', (error) => {
  const code: ErrorCode = error.code
  if (error.code === 'not-found') console.log(error.status)
  if (error.code === 'render-failed') console.log(error.pageNumber)
  if (error.code === 'hook-failed') console.log(error.hook)
})
annotator.on('*', (name, payload, meta) => {
  if (name === 'zoom-change') {
    const mode: 'custom' | 'fit-width' | 'fit-page' = payload.mode // narrowed by name
  }
  if (name === 'annotations-change') {
    const count: number = payload.length
  }
  const s = meta.source
})
annotator.once('document-loaded', ({ totalPages }) => totalPages)
// @ts-expect-error misspelled event
annotator.on('annotation-create', () => {})
// @ts-expect-error wrong payload type
annotator.on('page-change', (pageNumber: string) => {})

// ----- Annotations -----
const inputs: AnnotationInput[] = [
  { type: 'rectangle', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 } },
  { type: 'ellipse', pageNumber: 1, geometry: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 }, appearance: { strokeColor: '#e11d48' } },
  { type: 'arrow', pageNumber: 2, geometry: { points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }] }, appearance: { endStyle: 'arrow' } },
  { type: 'freehand', pageNumber: 2, geometry: { points: [{ x: 0.1, y: 0.1 }] } },
  { type: 'highlight', pageNumber: 3, geometry: { rects: [{ x: 0.1, y: 0.1, width: 0.5, height: 0.02 }] }, content: { quote: 'Hi' } },
  { type: 'text', pageNumber: 3, geometry: { x: 0.1, y: 0.1, width: 0.3, height: 0.05 }, content: { text: 'Fix' }, custom: { ticket: 12 } },
]
// @ts-expect-error a rectangle needs a box, not points
const badInput: AnnotationInput = { type: 'rectangle', pageNumber: 1, geometry: { points: [] } }
// @ts-expect-error unknown annotation type
const badType: AnnotationInput = { type: 'stamp', pageNumber: 1, geometry: { x: 0, y: 0, width: 1, height: 1 } }

async function annotationFlow() {
  const created: Annotation | null = await annotator.addAnnotation(inputs[0])
  if (!created) return
  const version: number = created.schemaVersion
  await annotator.updateAnnotation(created.id, { geometry: { x: 0.3 }, appearance: { strokeWidth: 3 } })
  const removed: boolean = await annotator.deleteAnnotation(created.id)
  const count: number = await annotator.clearAnnotations()
  const saved: Annotation[] = annotator.exportAnnotations()
  annotator.setAnnotations(saved)
  annotator.selectAnnotation(null)
  // @ts-expect-error addAnnotation returns a Promise, not the annotation
  const notAwaited: Annotation = annotator.addAnnotation(inputs[0])
  // @ts-expect-error unknown patch field
  await annotator.updateAnnotation('a', { colour: 'red' })
}

// ----- Hooks -----
const removeHook = annotator.addHook('before-update', (next, { previous, patch, user, source }) => {
  if (source === 'user' && previous.author?.id !== user?.id) return false
  next.custom.edited = true
})
removeHook()
annotator.addHook('before-create', async (annotation) => {
  annotation.custom.serverId = 'abc'
  return true
})
annotator.addHook('before-delete', (annotation, context) => {
  // @ts-expect-error before-delete has no `previous`
  return context.previous
})
// @ts-expect-error unknown hook
annotator.addHook('after-create', () => {})

// ----- Undo / redo -----
const undone: boolean = annotator.undo()
annotator.redo()
annotator.clearHistory()
const canUndo: boolean = annotator.state.canUndo
annotator.on('history-change', ({ canUndo, canRedo, undoCount, redoCount }, meta) => {
  const total: number = undoCount + redoCount
  if (meta.cause === 'undo') console.log('after undo', canUndo, canRedo, total)
})
annotator.on('annotation-created', (annotation, { cause }) => {
  if (cause === 'undo') console.log('came back', annotation.id) // an undone delete
})
createPdfAnnotator({ history: { limit: 20 } })
createPdfAnnotator({ history: false })
// @ts-expect-error history is an object or false
createPdfAnnotator({ history: true })
// @ts-expect-error no such cause
annotator.on('annotation-deleted', (id, meta) => meta.cause === 'cut')

// ----- Positions on screen -----
const rect = annotator.getAnnotationRect('a1')
if (rect?.visible) console.log(rect.left, rect.bottom, rect.pageNumber)
const stopTracking = annotator.trackAnnotationRect(() => annotator.state.selectedId, (r) => {
  if (r) console.log(r.top)
})
stopTracking()
annotator.trackAnnotationRect('a1', () => {})
// @ts-expect-error the callback receives a rect, not a string
annotator.trackAnnotationRect('a1', (r: string) => r)

// ----- Comments -----
annotator.addAnnotation({
  type: 'comment',
  pageNumber: 1,
  geometry: { x: 0.4, y: 0.3 },
  content: { text: 'Fix this typo' },
  custom: { threadId: 'th_981' },
})
annotator.scrollToAnnotation('a1').then((shown: boolean) => shown)
annotator.scrollToAnnotation('a1', { select: false })
const someAnnotation = annotator.getAnnotation('a1')
if (someAnnotation?.type === 'comment') {
  const note: string = someAnnotation.content.text
  const pinColor: string = someAnnotation.appearance.fillColor
  console.log(note, pinColor)
}
// @ts-expect-error a comment's position is a point, not a list of points
annotator.addAnnotation({ type: 'comment', pageNumber: 1, geometry: { points: [] } })

// ----- Text marks -----
annotator.setTool('text-select')
annotator.setTool('underline')
annotator.setTool('strikeout')
// @ts-expect-error there is no 'squiggly' tool
annotator.setTool('squiggly')
annotator.addAnnotation({ type: 'strikeout', pageNumber: 1, geometry: { rects: [{ x: 0.1, y: 0.1, width: 0.3, height: 0.02 }] }, content: { quote: 'old words' } })
annotator.setToolStyle('underline', { strokeColor: '#16a34a' })
declare const textMenu: import('vue-pdf-annotator').TextSelectionMenuSlotProps
textMenu.underline().then((made) => made.forEach((a) => a?.type))
textMenu.replace('new words').then((made) => made[0]?.id)
textMenu.replace()
// ----- Text edits -----
annotator.setTool('replace')
annotator.setTool('insert')
annotator.addAnnotation({ type: 'replace', pageNumber: 1, geometry: { rects: [{ x: 0.1, y: 0.1, width: 0.3, height: 0.02 }] }, content: { quote: 'colour', text: 'color' } })
annotator.addAnnotation({ type: 'insert', pageNumber: 1, geometry: { x: 0.4, y: 0.1, height: 0.02 }, content: { text: 'very', before: 'is', after: 'good' } })
annotator.setToolStyle('insert', { strokeColor: '#16a34a' })
if (someAnnotation?.type === 'replace') console.log(someAnnotation.content.quote, someAnnotation.content.text, someAnnotation.geometry.rects.length)
if (someAnnotation?.type === 'insert') console.log(someAnnotation.content.before, someAnnotation.geometry.height)
// @ts-expect-error an insertion is a spot, not a list of rects
annotator.addAnnotation({ type: 'insert', pageNumber: 1, geometry: { rects: [] } })
// @ts-expect-error an insertion has no quote
annotator.addAnnotation({ type: 'insert', pageNumber: 1, geometry: { x: 0.4, y: 0.1 }, content: { quote: 'x' } })
declare const insertMenu: import('vue-pdf-annotator').TextInsertMenuSlotProps
insertMenu.insert('very').then((made) => made.length)
// @ts-expect-error Copy is not part of the menu
textMenu.copy()
// @ts-expect-error underline has a line color, not a fill
annotator.setToolStyle('underline', { fillColor: '#000' })

declare const menuProps: import('vue-pdf-annotator').SelectionMenuSlotProps
menuProps.update({ appearance: { opacity: 0.5 } })
menuProps.preview({ opacity: 0.3 })
menuProps.preview(null)
const editable: boolean = menuProps.editNote()
// @ts-expect-error preview takes appearance values, not a whole patch
menuProps.preview({ geometry: { x: 1 } })
// @ts-expect-error placement is only 'below' | 'above'
const wrongPlacement: typeof menuProps.placement = 'left'

// ----- Tool styles -----
const rectStyle = annotator.setToolStyle('rectangle', { strokeColor: '#2563eb', fillColor: null })
const width: number | undefined = rectStyle?.strokeWidth
annotator.setToolStyle('text', { fontSize: 18, bold: true })
annotator.setToolStyle('arrow', null)
// @ts-expect-error fontSize is not a rectangle setting
annotator.setToolStyle('rectangle', { fontSize: 18 })
// @ts-expect-error unknown type
annotator.setToolStyle('stamp', {})
const textSize: number = annotator.state.toolStyles.text.fontSize
annotator.on('tool-style-change', (change) => {
  if (change.type === 'text') console.log(change.appearance.fontFamily) // narrowed
})
createPdfAnnotator({ toolStyles: { highlight: { fillColor: '#22c55e' } } })

// ----- Thumbnails -----
async function thumbs(signal: AbortSignal) {
  const thumb = await annotator.renderThumbnail({ pageNumber: 1, maxWidth: 160, type: 'image/webp', quality: 0.8, signal })
  const blob: Blob = thumb.blob
  const handle = await annotator.createThumbnailUrl({ pageNumber: 2, maxHeight: 200 })
  const url: string = handle.url
  handle.revoke()
  // @ts-expect-error unsupported image type
  await annotator.renderThumbnail({ pageNumber: 1, type: 'image/gif' })
}

// ----- Errors -----
try {
  await annotator.renderThumbnail({ pageNumber: 99 })
} catch (error) {
  if (error instanceof PdfAnnotatorError && error.code === 'invalid-page') {
    console.log(ERROR_CODES[error.code])
  }
}
new PdfAnnotatorError('destroyed')
// @ts-expect-error unknown code
new PdfAnnotatorError('oops')

// ----- Constants and the rest -----
const events: readonly string[] = EVENTS
const hookNames: readonly string[] = HOOKS
const sourceNames: readonly string[] = SOURCES
const v: number = SCHEMA_VERSION
const pdfjs: string = pdfjsVersion
configurePdfWorker({ workerSrc: '/pdf.worker.mjs' })
createApp({}).use(VuePdfAnnotator)
export function setupLike() {
  const p: PdfAnnotator = provideAnnotator(createPdfAnnotator())
  const same: PdfAnnotator = useAnnotator()
  return { p, same }
}

// ----- Download only what is viewed -----
createPdfAnnotator({ src: 'https://example.com/big.pdf', loadOnDemand: true })
// @ts-expect-error a boolean, not a mode name
createPdfAnnotator({ src: 'https://example.com/big.pdf', loadOnDemand: 'on-demand' })

// ----- Choosing the tools -----
createPdfAnnotator({ tools: ['select', 'rectangle', 'text-select', 'comment'] })
const offered: readonly import('vue-pdf-annotator').ToolId[] = annotator.state.tools
const nowOffered: string[] = annotator.setTools(['arrow', 'underline'])
annotator.setTools(null)
// @ts-expect-error 'circle' is not a tool id
annotator.setTools(['circle'])
console.log(offered, nowOffered)

// ----- Password-protected PDFs -----
createPdfAnnotator({ src: '/locked.pdf', password: 'secret' })
annotator.load('/locked.pdf', { password: 'secret' })
const prompt: 'required' | 'incorrect' | null = annotator.state.passwordPrompt
annotator.submitPassword('secret').then((opened: boolean) => opened)
const cancelled: boolean = annotator.cancelPassword()
const wasCancelled: boolean = annotator.state.passwordCancelled
annotator.retryPassword().then((opened: boolean) => opened && wasCancelled)
declare const errorSlot: import('vue-pdf-annotator').ErrorSlotProps
if (errorSlot.passwordCancelled) errorSlot.retryPassword()
annotator.on('error', ({ code }) => {
  if (code === 'password-required' || code === 'password-incorrect') annotator.submitPassword('x')
})
declare const pw: import('vue-pdf-annotator').PasswordPromptSlotProps
pw.submit('x').then((opened) => opened && pw.incorrect)
// @ts-expect-error the password is a string
annotator.submitPassword(1234)
console.log(prompt, cancelled)

// ----- Find in the PDF -----
annotator.find('chapter', { matchCase: true, wholeWords: false }).then((found) => {
  for (const { index, pageNumber, text, before, after, rects, rotation, position } of found) {
    console.log(index, pageNumber, `${before}[${text}]${after}`, rects[0].x, rotation, position.toFixed(2))
  }
})
annotator.findNext().then((result) => result?.pageNumber)
annotator.findPrevious()
annotator.goToFindResult(2)
const allFound: import('vue-pdf-annotator').FindResult[] = annotator.getFindResults()
annotator.openFind()
annotator.clearFind()
annotator.closeFind()
const findState: { query: string; total: number; current: number; searching: boolean; hasText: boolean; open: boolean } = annotator.state.find
annotator.on('find-change', ({ open, query, total, current, searching, result }) => console.log(open, query, total, current, searching, result?.text))
// @ts-expect-error the words are a string
annotator.find(42)
// @ts-expect-error unknown option
annotator.find('x', { fuzzy: true })
// @ts-expect-error the state is read-only
annotator.state.find.query = 'x'
console.log(allFound, findState)

// ----- The end of a review: the open comments, the summary -----
annotator.nextOpenComment().then((annotation) => annotation?.pageNumber)
annotator.previousOpenComment().then((annotation) => annotation && annotation.id)
annotator.nextOpenComment({ author: '8' })
annotator.previousOpenComment({ author: 8 })
annotator.nextOpenComment({ author: null })
const someone: import('vue-pdf-annotator').OpenCommentOptions = { author: annotator.state.user?.id }
// @ts-expect-error the person's id, not the person
annotator.nextOpenComment({ author: { id: '8' } })
// @ts-expect-error give it as { author }
annotator.nextOpenComment('8')
const openLeft: number = annotator.state.openComments
const summary: import('vue-pdf-annotator').ReviewSummary = annotator.getReviewSummary()
const { comments, open, resolved, textChanges } = summary.counts
for (const { pageNumber, mark, author, comment, answers, state, resolvedBy } of summary.rows) {
  console.log(pageNumber, mark, author?.name, comment ?? '(a text change)', answers.length, state ?? '–', resolvedBy?.name)
}
const csv: string = annotator.getReviewSummary({ format: 'csv' })
const onlyComments: string = annotator.getReviewSummary({ format: 'text', title: 'Q1 plan', textChanges: false })
const printPage: string = annotator.getReviewSummary({ format: 'html' })
// @ts-expect-error with a format it is a string, not the data
const notData: import('vue-pdf-annotator').ReviewSummary = annotator.getReviewSummary({ format: 'csv' })
// @ts-expect-error no such format
annotator.getReviewSummary({ format: 'pdf' })
// @ts-expect-error the state is read-only
annotator.state.openComments = 0
console.log(openLeft, comments, open, resolved, textChanges, csv, onlyComments, printPage, notData, someone)

// The activity of the review: every step, oldest first
const activity: import('vue-pdf-annotator').ActivityStep[] = annotator.getActivity()
for (const { number, kind, at, author, annotationId, replyId, type, pageNumber, text } of activity) {
  const kindName: import('vue-pdf-annotator').ActivityStepKind = kind
  console.log(number, kindName === 'resolve' ? 'resolved' : kind, new Date(at), author?.name ?? 'Anonymous', annotationId, replyId ?? '–', type, pageNumber, text ?? '')
}
// @ts-expect-error no options
annotator.getActivity({ since: '2026-12-01' })
// @ts-expect-error not a kind of step
const notAKind: import('vue-pdf-annotator').ActivityStepKind = 'moved'
console.log(notAKind)

// Replay a review: the pages as they were after each step
annotator.startReplay().then((started: boolean) => console.log(started))
annotator.replayTo(5)
annotator.playReplay()
annotator.playReplay({ speed: 4 })
const paused: boolean = annotator.pauseReplay()
const speedSet: boolean = annotator.setReplaySpeed(2)
const ended: boolean = annotator.stopReplay()
const replayNow: import('vue-pdf-annotator').ReplayState = annotator.state.replay
const { on, step, total, playing, speed } = annotator.getState().replay
const replaySpeed: import('vue-pdf-annotator').ReplaySpeed = speed
annotator.on('replay-change', (info: import('vue-pdf-annotator').ReplayInfo) => console.log(info.on, info.step, info.total, info.playing, info.speed))
console.log(paused, speedSet, ended, replayNow.step, on, step, total, playing, replaySpeed)
// @ts-expect-error a step is a number
annotator.replayTo('7')
// @ts-expect-error the speeds are 1, 2 and 4
annotator.setReplaySpeed(3)
// @ts-expect-error the speeds are 1, 2 and 4
annotator.playReplay({ speed: 'fast' })
// @ts-expect-error the state is read-only
annotator.state.replay.step = 3

annotator.destroy()
const destroyed: boolean = annotator.isDestroyed()

export { width, textSize, undone, canUndo, sources, page, now, scale, ok, badInput, badType, annotationFlow, thumbs, events, hookNames, sourceNames, v, pdfjs, destroyed }
