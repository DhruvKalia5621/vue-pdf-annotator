// src/core/events.js
// ---------------------------------------------------------------------------
// The PUBLIC EVENTS of an annotator instance. Listen with instance.on(name, fn).
// The built-in <PdfAnnotatorViewer> re-emits every one of them as a Vue event of
// the same name, so both ways of listening always agree.
//
// Every listener receives TWO arguments:
//
//   instance.on('annotation-created', (annotation, meta) => { ... })
//
//   payload  what happened (see the table below)
//   meta     { source } - WHO caused it (see SOURCES)
//            { source, cause: 'undo' | 'redo' } - for changes made by undo() / redo()
//
//   event                 payload
//   --------------------  ------------------------------------------------------
//   document-loading      { src }                      a PDF started loading
//   document-loaded       { totalPages }               the PDF opened
//   error                 { code, message, error, ... }  something failed; `code` is stable
//                         (see ERROR_CODES in errors.js). Extra fields by case:
//                         status (HTTP answers), pageNumber (render-failed), hook (hook-failed)
//   page-change           pageNumber                   the page being read changed
//   zoom-change           { mode, scale }              zoom setting or effective scale changed
//   layout-change         layoutMode                   'single' | 'continuous' | ...
//   tool-change           toolId                       'select' | 'rectangle' | ...
//   annotation-created    annotation (a copy)          one annotation was added
//   annotation-updated    annotation (a copy)          one annotation was changed
//   annotation-deleted    id                           one annotation was removed
//   annotation-selected   annotation (a copy) | null   the selection changed
//   annotations-change    the full list                ANY change to the list (treat it as read-only)
//   history-change        { canUndo, canRedo,          the undo / redo history changed (a new step,
//                           undoCount, redoCount }     undo, redo, or it was cleared)
//   tool-style-change     { type, appearance }         the look of NEW annotations of a type changed
//   reply-added           { annotation, reply }        a reply was added to an annotation's conversation
//   reply-updated         { annotation, reply }        a reply's text was changed
//   reply-deleted         { annotation, replyId }      a reply was removed
//   annotation-resolved   { annotation, resolved }     the conversation was marked done ({ by, at })
//   annotation-reopened   { annotation }               the conversation was opened again
//   find-change           { open, query, total,        Find in the PDF changed: the bar opened or closed, a
//                           current, searching, result }  search started, counted more, ended, or another match
//                                                      became the current one (`result`: a copy of it, or null)
//   replay-change         { on, step, total,           a replay started or ended, showed another step, played,
//                           playing, speed }           paused or changed speed (one event for each change)
//
// A reply change is also an annotation change: `annotation-updated` fires first,
// then the reply event (the `annotation` in both is the result). Undo / redo of a
// reply change fires only `annotation-updated`.
//
// Per-item events (created / updated / deleted) fire for every single change,
// including clearAnnotations() (one `annotation-deleted` per item).
// Replacing the whole list (setAnnotations(), v-model) fires only `annotations-change`.
// load(src, { annotations }) does not fire it: the list was replaced when `document-loaded` fires.
// ---------------------------------------------------------------------------

/** All event names, in the order of the table above. */
export const EVENTS = Object.freeze([
  'document-loading',
  'document-loaded',
  'error',
  'page-change',
  'zoom-change',
  'layout-change',
  'tool-change',
  'annotation-created',
  'annotation-updated',
  'annotation-deleted',
  'annotation-selected',
  'annotations-change',
  'history-change',
  'tool-style-change',
  'reply-added',
  'reply-updated',
  'reply-deleted',
  'annotation-resolved',
  'annotation-reopened',
  'find-change',
  'replay-change',
])

/**
 * Values of `meta.source`:
 *   user    the person clicked, dragged, scrolled or pressed a key in the interface
 *   api     the developer called a method (instance.addAnnotation(...), ...)
 *   sync    a prop of <PdfAnnotatorViewer> changed (v-model, src, read-only, ...)
 *   system  the library did it on its own (a PDF finished loading, a resize
 *           changed the "fit width" zoom, cleaning up a stale selection, ...)
 */
export const SOURCES = Object.freeze(['user', 'api', 'sync', 'system'])
