// src/index.d.ts
// ---------------------------------------------------------------------------
// TYPE DEFINITIONS for everything src/index.js exports.
//
// The library itself is JavaScript; this file only DESCRIBES it, so editors
// can offer autocomplete, show docs on hover and catch mistakes (in .ts files,
// and in .js / .vue files too in editors like VS Code).
//
// KEEP IN SYNC: when the public API changes, change this file as well.
// `npm run typecheck` checks it: it compiles types-test/ against it, and
// compares its lists (events, error codes, tools...) with the real code.
// ---------------------------------------------------------------------------
import type { AllowedComponentProps, App, Component, ComponentCustomProps, Plugin, VNodeProps } from 'vue'

// ===========================================================================
// Small shared types
// ===========================================================================

/** Who caused a change. See SOURCES. */
export type EventSource = 'user' | 'api' | 'sync' | 'system'

/** Color themes of the built-in components. */
export type Theme = 'light' | 'dark' | 'amber'

/** Page layouts. */
export type LayoutMode = 'single' | 'continuous' | 'facing' | 'continuous-facing'

/**
 * The tools (setTool ids).
 * 'text-select': select words (text only), then choose Highlight / Underline / Strikeout / Replace;
 *   or click between two words, then Insert text.
 * 'highlight' | 'underline' | 'strikeout': mark the selected words at once, no menu.
 * 'replace': select words, then type the new ones. 'insert': click between words, then type.
 *   Text only. These five are not shown in the toolbar: for code (setTool).
 */
export type ToolId =
  | 'select' | 'rectangle' | 'ellipse' | 'arrow' | 'freehand'
  | 'text-select' | 'highlight' | 'underline' | 'strikeout' | 'replace' | 'insert'
  | 'text' | 'comment'

/** How the zoom is chosen: a number ('custom') or fitted to the visible area. */
export type ZoomMode = 'custom' | 'fit-width' | 'fit-page'

/** A zoom value: a number (1 = 100%, limited to 0.25-4) or a fit mode. */
export type ZoomValue = number | 'fit-width' | 'fit-page'

/** The person using the viewer. Becomes `author` of what they draw. */
export interface PdfAnnotatorUser {
  id: string | number
  name?: string
  [key: string]: unknown
}

// ===========================================================================
// Annotations
// ===========================================================================

export type AnnotationType = 'rectangle' | 'ellipse' | 'arrow' | 'freehand' | 'highlight' | 'underline' | 'strikeout' | 'replace' | 'insert' | 'text' | 'comment' | 'page-comment'

/** The types drawn on the page, which have a look (a page comment has neither). */
export type StyledAnnotationType = Exclude<AnnotationType, 'page-comment'>

/** A point, as fractions of the page (0 to 1). */
export interface Point {
  x: number
  y: number
}

/** A box, as fractions of the page (0 to 1). */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Which way words are turned on the page, clockwise: on pages stored rotated, or text written sideways. Left out = 0. */
export type TextRotation = 0 | 90 | 180 | 270

/** Stored as `author` (the id is always a string). */
export interface AnnotationAuthor {
  id: string
  name: string
}

export interface ShapeAppearance {
  strokeColor: string
  strokeWidth: number
  /** null = no fill */
  fillColor: string | null
  fillOpacity: number
  opacity: number
}

export type LineEndStyle = 'none' | 'arrow'

export interface ArrowAppearance {
  strokeColor: string
  strokeWidth: number
  opacity: number
  startStyle: LineEndStyle
  endStyle: LineEndStyle
}

export interface StrokeAppearance {
  strokeColor: string
  strokeWidth: number
  opacity: number
}

export interface HighlightAppearance {
  fillColor: string | null
  fillOpacity: number
  opacity: number
}

/** A comment pin: its color (never none) and opacity. */
export interface CommentAppearance {
  fillColor: string
  opacity: number
}

/** Underline, strikeout, replace and insert: the color of the line / caret and tag, and opacity. */
export interface TextMarkAppearance {
  strokeColor: string
  opacity: number
}

export type FontFamily = 'sans' | 'serif' | 'mono'
export type TextAlign = 'left' | 'center' | 'right'

export interface TextAppearance {
  textColor: string
  /** In PDF points: text grows with zoom like the page. */
  fontSize: number
  fontFamily: FontFamily
  bold: boolean
  italic: boolean
  textAlign: TextAlign
  /** Background; null = none. */
  fillColor: string | null
  /** Border; null = none. */
  strokeColor: string | null
  strokeWidth: number
  opacity: number
}

/** The appearance of each annotation type. */
export interface AppearanceMap {
  rectangle: ShapeAppearance
  ellipse: ShapeAppearance
  arrow: ArrowAppearance
  freehand: StrokeAppearance
  highlight: HighlightAppearance
  underline: TextMarkAppearance
  strikeout: TextMarkAppearance
  replace: TextMarkAppearance
  insert: TextMarkAppearance
  text: TextAppearance
  comment: CommentAppearance
}

/** The look of NEW annotations, per type (see setToolStyle). */
export type ToolStyles = { [T in StyledAnnotationType]: AppearanceMap[T] }

/** Payload of `tool-style-change`. Check `type` to narrow `appearance`. */
export type ToolStyleChange = { [T in StyledAnnotationType]: { type: T; appearance: AppearanceMap[T] } }[StyledAnnotationType]

/** Fields every annotation has. */
export interface AnnotationBase {
  /** Format version of this object (see SCHEMA_VERSION). */
  schemaVersion: number
  id: string
  type: AnnotationType
  /** 1-based. */
  pageNumber: number
  author: AnnotationAuthor | null
  /** ISO 8601 date. */
  createdAt: string
  /** ISO 8601 date. */
  updatedAt: string
  /** true = the USER cannot move, resize, edit or delete it (code still can). */
  readOnly: boolean
  /** Your own data: stored and returned, never touched. Must be JSON. */
  custom: Record<string, unknown>
  /** The conversation about it, oldest first. Any type can have replies. */
  replies: Reply[]
  /** Set when someone marked the conversation done (resolve()); null while it is open. */
  resolved: Resolved | null
}

/** One answer in the conversation of an annotation. */
export interface Reply {
  id: string
  /** Who wrote it (the `user` at the time), or null. */
  author: AnnotationAuthor | null
  text: string
  /** ISO 8601 date. */
  createdAt: string
  /** ISO 8601 date; later than createdAt once the text was changed. */
  updatedAt: string
}

/** Who marked a conversation done, and when. */
export interface Resolved {
  by: AnnotationAuthor | null
  /** ISO 8601 date. */
  at: string
}

/** A reply as you may give it (saved data, setAnnotations): only `text` is needed. */
export interface ReplyInput {
  id?: string
  author?: { id: string | number; name?: string } | null
  text: string
  createdAt?: string
  updatedAt?: string
}

/** What a resolved conversation may be given as: { by, at }, or true for "resolved now, by nobody known". */
export type ResolvedInput = { by?: { id: string | number; name?: string } | null; at?: string } | true | null

export interface RectangleAnnotation extends AnnotationBase {
  type: 'rectangle'
  geometry: Box
  appearance: ShapeAppearance
}

export interface EllipseAnnotation extends AnnotationBase {
  type: 'ellipse'
  geometry: Box
  appearance: ShapeAppearance
}

export interface ArrowAnnotation extends AnnotationBase {
  type: 'arrow'
  /** The box is derived from the two points [start, end]. */
  geometry: Box & { points: [Point, Point] }
  appearance: ArrowAppearance
}

export interface FreehandAnnotation extends AnnotationBase {
  type: 'freehand'
  /** The box is derived from the points. */
  geometry: Box & { points: Point[] }
  appearance: StrokeAppearance
}

export interface HighlightAnnotation extends AnnotationBase {
  type: 'highlight'
  /** One rect per line of text; the box is their union. */
  geometry: Box & { rects: Box[]; rotation?: TextRotation }
  appearance: HighlightAppearance
  /** The highlighted words ('' for an area highlight). */
  content: { quote: string }
}

/** A line under each line of selected text. */
export interface UnderlineAnnotation extends AnnotationBase {
  type: 'underline'
  /** One rect per line of text; the box is their union. */
  geometry: Box & { rects: Box[]; rotation?: TextRotation }
  appearance: TextMarkAppearance
  /** The marked words ('' for an area). */
  content: { quote: string }
}

/** A line through each line of selected text ("delete this"). */
export interface StrikeoutAnnotation extends AnnotationBase {
  type: 'strikeout'
  geometry: Box & { rects: Box[]; rotation?: TextRotation }
  appearance: TextMarkAppearance
  content: { quote: string }
}

/** "Put this instead": a line through the old words, the new ones in a tag above. */
export interface ReplaceAnnotation extends AnnotationBase {
  type: 'replace'
  /** One rect per line of the old words; the box is their union. */
  geometry: Box & { rects: Box[]; rotation?: TextRotation }
  appearance: TextMarkAppearance
  /** The old words, and the new ones. */
  content: { quote: string; text: string }
}

/** "Add this here": a caret between two words, the new ones in a tag below. */
export interface InsertAnnotation extends AnnotationBase {
  type: 'insert'
  /** The spot: x between the words, y and height of the line of text; width 0. (Sideways text: a width, and height 0.) */
  geometry: Box & { rotation?: TextRotation }
  appearance: TextMarkAppearance
  /** The new words, and up to three words on each side of the spot. */
  content: { text: string; before: string; after: string }
}

export interface TextAnnotation extends AnnotationBase {
  type: 'text'
  geometry: Box
  appearance: TextAppearance
  /** autoSize true = the box grows with the text; false = fixed width, text wraps. */
  content: { text: string; autoSize: boolean }
}

/** A comment: a pin with a short note. Its note opens its conversation (`replies` are the answers). */
export interface CommentAnnotation extends AnnotationBase {
  type: 'comment'
  /** x, y = the pin's tip. A point: width and height are always 0 (the pin has the same size at every zoom). */
  geometry: Box
  appearance: CommentAppearance
  /** The note. */
  content: { text: string }
}

/**
 * A comment about a whole page, posted in the comments panel ("Comment on page 3…").
 * It belongs to its page but has no place on it: `geometry` is null and nothing is drawn.
 * Its text opens its conversation; `replies` are the answers.
 */
export interface PageCommentAnnotation extends AnnotationBase {
  type: 'page-comment'
  geometry: null
  /** Always empty: a page comment has no look. */
  appearance: Record<string, never>
  /** The comment. */
  content: { text: string }
}

/** A stored annotation. Narrow it with `annotation.type`. */
export type Annotation =
  | RectangleAnnotation
  | EllipseAnnotation
  | ArrowAnnotation
  | FreehandAnnotation
  | HighlightAnnotation
  | UnderlineAnnotation
  | StrikeoutAnnotation
  | ReplaceAnnotation
  | InsertAnnotation
  | TextAnnotation
  | CommentAnnotation
  | PageCommentAnnotation

/** Fields you may give for any type when creating an annotation (all optional). */
interface AnnotationInputBase {
  /** Leave out to get a generated id. */
  id?: string
  pageNumber: number
  author?: { id: string | number; name?: string } | null
  createdAt?: string
  updatedAt?: string
  readOnly?: boolean
  custom?: Record<string, unknown>
  replies?: ReplyInput[]
  resolved?: ResolvedInput
  /** Leave out for new data. Saved data keeps the version it was saved with. */
  schemaVersion?: number
}

/**
 * What addAnnotation() accepts: at least `type`, `pageNumber` and the geometry
 * the type needs. Everything else gets defaults.
 */
export type AnnotationInput =
  | (AnnotationInputBase & { type: 'rectangle' | 'ellipse'; geometry: Box; appearance?: Partial<ShapeAppearance> })
  | (AnnotationInputBase & { type: 'arrow'; geometry: { points: Point[] }; appearance?: Partial<ArrowAppearance> })
  | (AnnotationInputBase & { type: 'freehand'; geometry: { points: Point[] }; appearance?: Partial<StrokeAppearance> })
  | (AnnotationInputBase & {
      type: 'highlight'
      geometry: { rects: Box[]; rotation?: TextRotation }
      appearance?: Partial<HighlightAppearance>
      content?: { quote?: string }
    })
  | (AnnotationInputBase & {
      type: 'underline' | 'strikeout'
      geometry: { rects: Box[]; rotation?: TextRotation }
      appearance?: Partial<TextMarkAppearance>
      content?: { quote?: string }
    })
  | (AnnotationInputBase & {
      type: 'replace'
      geometry: { rects: Box[]; rotation?: TextRotation }
      appearance?: Partial<TextMarkAppearance>
      content?: { quote?: string; text?: string }
    })
  | (AnnotationInputBase & {
      type: 'insert'
      /** Leave out `height` for a normal 12 pt line. */
      geometry: Point & { height?: number; width?: number; rotation?: TextRotation }
      appearance?: Partial<TextMarkAppearance>
      content?: { text?: string; before?: string; after?: string }
    })
  | (AnnotationInputBase & {
      type: 'text'
      geometry: Box
      appearance?: Partial<TextAppearance>
      content?: { text?: string; autoSize?: boolean }
    })
  | (AnnotationInputBase & {
      type: 'comment'
      /** The pin's tip. */
      geometry: Point
      appearance?: Partial<CommentAppearance>
      content?: { text?: string }
    })
  | (AnnotationInputBase & {
      type: 'page-comment'
      /** Ignored: a page comment has no place on its page. */
      geometry?: null
      content: { text: string }
    })

/**
 * A partial change for updateAnnotation(). `geometry`, `appearance` and
 * `content` are MERGED; `author`, `readOnly` and `custom` are replaced.
 * For arrow / freehand / highlight, changing only the box moves and scales
 * their points / rects with it.
 */
export interface AnnotationPatch {
  geometry?: Partial<Box> & { points?: Point[]; rects?: Box[]; rotation?: TextRotation }
  appearance?: Partial<ShapeAppearance & ArrowAppearance & TextAppearance>
  content?: { text?: string; autoSize?: boolean; quote?: string }
  author?: { id: string | number; name?: string } | null
  readOnly?: boolean
  custom?: Record<string, unknown>
  /** Replaces the whole list (addReply() and the others are easier). */
  replies?: ReplyInput[]
  resolved?: ResolvedInput
}

/** The format version written on every annotation (`schemaVersion`). */
export declare const SCHEMA_VERSION: number

// ===========================================================================
// PDF sources
// ===========================================================================

/** A URL that needs headers or cookies (e.g. a login token). */
export interface PdfUrlSource {
  url: string | URL
  httpHeaders?: Record<string, string>
  withCredentials?: boolean
}

/** Bytes, PDF.js style. */
export interface PdfDataSource {
  data: ArrayBuffer | ArrayBufferView | Blob
}

/**
 * Anything that can be opened. Bytes are copied: your array is never emptied.
 * '' / null / undefined = no document.
 */
export type PdfSource =
  | string
  | URL
  | Blob
  | ArrayBuffer
  | ArrayBufferView
  | PdfUrlSource
  | PdfDataSource
  | null
  | undefined

// ===========================================================================
// Errors
// ===========================================================================

export type ErrorCode =
  | 'not-found'
  | 'access-denied'
  | 'network-error'
  | 'invalid-pdf'
  | 'password-required'
  | 'password-incorrect'
  | 'worker-mismatch'
  | 'file-unreadable'
  | 'load-failed'
  | 'no-document'
  | 'invalid-page'
  | 'invalid-options'
  | 'document-changed'
  | 'destroyed'
  | 'render-failed'
  | 'hook-failed'

/** Every code with a one-line description. */
export declare const ERROR_CODES: Readonly<Record<ErrorCode, string>>

/** What methods throw or reject with. */
export declare class PdfAnnotatorError extends Error {
  constructor(code: ErrorCode, message?: string, options?: { cause?: unknown })
  readonly name: 'PdfAnnotatorError'
  readonly code: ErrorCode
}

/** Payload of the `error` event. Branch on `code`, never on `message`. */
export interface PdfAnnotatorErrorEvent {
  code: ErrorCode
  /** Friendly text, safe to show. May be reworded in any release. */
  message: string
  /** The original error, for logs. */
  error: unknown
  /** HTTP status, when the server answered (not-found, access-denied, load-failed). */
  status?: number
  /** The page that could not be drawn (render-failed). */
  pageNumber?: number
  /** The hook that failed (hook-failed). */
  hook?: HookName
}

// ===========================================================================
// Events
// ===========================================================================

/** Every event and its payload. */
export interface PdfAnnotatorEventMap {
  /** A PDF started loading. `src` is a label: the URL, the file name or '(data, 245 KB)'. */
  'document-loading': { src: string }
  'document-loaded': { totalPages: number }
  error: PdfAnnotatorErrorEvent
  'page-change': number
  'zoom-change': { mode: ZoomMode; scale: number }
  'layout-change': LayoutMode
  'tool-change': ToolId
  /** A copy of the annotation. */
  'annotation-created': Annotation
  /** A copy of the annotation. */
  'annotation-updated': Annotation
  /** The id. */
  'annotation-deleted': string
  'annotation-selected': Annotation | null
  /** The full list. Read it, never change it. */
  'annotations-change': readonly Annotation[]
  /** The undo / redo history changed: a new step, undo, redo, or it was cleared. */
  'history-change': HistoryInfo
  /** The look of NEW annotations of a type changed (setToolStyle, the style bar). */
  'tool-style-change': ToolStyleChange
  /** A reply was added. `annotation` is the result (also sent with `annotation-updated` just before). */
  'reply-added': { annotation: Annotation; reply: Reply }
  /** The text of a reply was changed. */
  'reply-updated': { annotation: Annotation; reply: Reply }
  /** A reply was removed. */
  'reply-deleted': { annotation: Annotation; replyId: string }
  /** The conversation was marked done. */
  'annotation-resolved': { annotation: Annotation; resolved: Resolved }
  /** The conversation was opened again. */
  'annotation-reopened': { annotation: Annotation }
  /** Find in the PDF changed: opened or closed, a search started, counted more or ended, or another match is current. */
  'find-change': FindChange
  /** A replay started or ended, showed another step, played or paused, or changed speed. Once per change. */
  'replay-change': ReplayInfo
}

/** Payload of `find-change`. */
export interface FindChange {
  /** The find bar is open. */
  open: boolean
  /** The words searched ('' = no search). */
  query: string
  /** Matches found so far. */
  total: number
  /** The number of the current match (0 = the first), or -1. */
  current: number
  /** Still reading the pages: `total` may grow. */
  searching: boolean
  /** A copy of the current match, or null. */
  result: FindResult | null
}

/** One match of find(): a copy you may keep or change. */
export interface FindResult {
  /** Its number: 0 = the first match in the PDF. */
  index: number
  pageNumber: number
  /** The words as they are in the PDF (spaces and line breaks made single). */
  text: string
  /** About 40 characters before it: whole words, "…" where the text goes on ('' at the start of the page). */
  before: string
  /** The same after it. */
  after: string
  /** One box per line, as parts of the page (0 to 1), like the rects of a highlight. */
  rects: { x: number; y: number; width: number; height: number }[]
  /** Which way the text runs: 0, 90, 180 or 270 (as for a highlight). */
  rotation: number
  /** Where it is in the whole PDF: 0 = the top of page 1, 1 = the end of the last page (as getMarkPositions()). */
  position: number
}

/** find() options. Left out: the value of the last search stays. */
export interface FindOptions {
  /** "Chapter" is not "chapter". Default false. */
  matchCase?: boolean
  /** Not inside a longer word: "page" is not found in "pages". Default false. */
  wholeWords?: boolean
}

/** How fast a replay plays: about one step a second at 1, two at 2, four at 4. */
export type ReplaySpeed = 1 | 2 | 4

/** state.replay, getState().replay and the `replay-change` payload: replay a review, step by step. */
export interface ReplayInfo {
  /** A replay is on: the pages show the annotations as they were after `step`. */
  on: boolean
  /** The step shown: 1 = the first step of getActivity(). 0 while off. */
  step: number
  /** How many steps there are (getActivity().length), also while off. */
  total: number
  playing: boolean
  /** Kept for the next replay. Default 1. */
  speed: ReplaySpeed
}

/** state.replay: replay a review. */
export type ReplayState = Readonly<ReplayInfo>

/** state.find: Find in the PDF. */
export interface FindState {
  /** The find bar is open (the viewer's or <PdfFindBar>). */
  readonly open: boolean
  /** The words searched ('' = no search). */
  readonly query: string
  readonly matchCase: boolean
  readonly wholeWords: boolean
  /** Matches found so far. */
  readonly total: number
  /** The number of the current match (0 = the first), or -1. */
  readonly current: number
  /** Still reading the pages. */
  readonly searching: boolean
  /** false when the whole PDF was read and has no text at all (a scan): nothing can be found. */
  readonly hasText: boolean
}

/** Payload of `history-change`. */
export interface HistoryInfo {
  canUndo: boolean
  canRedo: boolean
  /** How many steps undo() can go back. */
  undoCount: number
  /** How many steps redo() can go forward. */
  redoCount: number
}

export type EventName = keyof PdfAnnotatorEventMap

/** Second argument of every listener. */
export interface EventMeta {
  source: EventSource
  /** Set when the change was made by undo() or redo() (Ctrl+Z, the toolbar...). */
  cause?: 'undo' | 'redo'
}

export type EventListener<K extends EventName> = (payload: PdfAnnotatorEventMap[K], meta: EventMeta) => void

/** Arguments of a '*' listener. Check `name` to narrow `payload`. */
export type WildcardListenerArgs = {
  [K in EventName]: [name: K, payload: PdfAnnotatorEventMap[K], meta: EventMeta]
}[EventName]
/** The same for a listener that leaves `meta` out. */
type ShortWildcardArgs = { [K in EventName]: [name: K, payload: PdfAnnotatorEventMap[K]] }[EventName]

export type WildcardListener = (...args: WildcardListenerArgs) => void
/** (name, payload) => ... */
export type ShortWildcardListener = (...args: ShortWildcardArgs) => void

/** Every event name. */
export declare const EVENTS: readonly EventName[]
/** Every value of `meta.source`. */
export declare const SOURCES: readonly EventSource[]

// ===========================================================================
// Before-hooks
// ===========================================================================

export type HookName = 'before-create' | 'before-update' | 'before-delete'

export interface HookContext {
  source: EventSource
  /** The current user; its id is a string, like `annotation.author.id`. */
  user: (PdfAnnotatorUser & { id: string }) | null
}

export interface BeforeUpdateContext extends HookContext {
  /** The annotation before the change. */
  previous: Annotation
  /** The change that was asked for. */
  patch: AnnotationPatch
  /** Set when the change is about the conversation (addReply(), resolve()...). */
  reply?: { action: 'add' | 'update' | 'delete' | 'resolve' | 'reopen'; replyId?: string }
}

/**
 * false = cancel. An annotation object = use it instead. Anything else = go on
 * (keeping changes made to the argument). Or a Promise of these.
 */
export type HookResult<T> = boolean | void | undefined | T | Promise<boolean | void | undefined | T>

export interface HookMap {
  /** Gets the new annotation (a copy; change it or return a replacement). */
  'before-create': (annotation: Annotation, context: HookContext) => HookResult<AnnotationInput | Annotation>
  /** Gets the RESULT of the change; `previous` and `patch` are in the context. */
  'before-update': (next: Annotation, context: BeforeUpdateContext) => HookResult<Annotation>
  /** Return false to keep the annotation. */
  'before-delete': (annotation: Annotation, context: HookContext) => HookResult<never>
}

export interface HookOptions {
  beforeCreate?: HookMap['before-create']
  beforeUpdate?: HookMap['before-update']
  beforeDelete?: HookMap['before-delete']
}

/** Every hook name. */
export declare const HOOKS: readonly HookName[]

// ===========================================================================
// Thumbnails
// ===========================================================================

export type ThumbnailImageType = 'image/png' | 'image/jpeg' | 'image/webp'

export interface ThumbnailOptions {
  /** 1-based. */
  pageNumber: number
  /** In CSS pixels. Default 132 when neither max is given. */
  maxWidth?: number
  maxHeight?: number
  /** Default: the screen's, limited to 2. */
  pixelRatio?: number
  /** Default 'image/png'. */
  type?: ThumbnailImageType
  /** 0 to 1, jpeg / webp only. Default 0.85. */
  quality?: number
  signal?: AbortSignal
}

export interface Thumbnail {
  pageNumber: number
  blob: Blob
  type: string
  /** Display size in CSS pixels. */
  width: number
  height: number
  /** Real bitmap size. */
  pixelWidth: number
  pixelHeight: number
}

export interface ThumbnailUrl extends Thumbnail {
  /** An object URL for <img src>. Revoked automatically when the document changes or the instance is destroyed. */
  url: string
  /** Free the URL now. Safe to call more than once. */
  revoke(): void
}

// ===========================================================================
// The instance
// ===========================================================================

export interface PdfAnnotatorOptions {
  /** The PDF: a URL, a File, bytes, or a URL with headers. */
  src?: PdfSource
  /** Custom PDF.js worker URL (must match pdfjsVersion). */
  workerSrc?: string
  /** Password of `src`, if it is protected. Missing or wrong: the load waits for submitPassword(). Memory only. */
  password?: string
  /**
   * For PDFs opened by URL: download only the parts the viewed pages need (HTTP range
   * requests, 206), not the whole file. The server must support ranges. Default false.
   */
  loadOnDemand?: boolean
  user?: PdfAnnotatorUser | null
  /** true = the user cannot draw, move, resize or delete. Code still can. */
  readOnly?: boolean
  /** Default 1. */
  initialPage?: number
  /** Default 'fit-width'. */
  initialZoom?: ZoomValue
  /** Default 'continuous'. */
  layoutMode?: LayoutMode
  /** Annotations to start with (invalid ones are dropped; older formats upgraded). */
  annotations?: readonly object[]
  hooks?: HookOptions
  /** Undo / redo: how many steps to keep (default 100), or false to turn it off. */
  history?: { limit?: number } | false
  /** The look of NEW annotations, per type. Missing values keep the defaults. */
  toolStyles?: { [T in StyledAnnotationType]?: Partial<AppearanceMap[T]> } | null
  /**
   * The tools offered, in toolbar order. Others are hidden and refused by setTool().
   * 'select' is always included. null (default) = all. Change later with setTools().
   */
  tools?: readonly ToolId[] | null
}

/** Reactive, read-only state. Use it in templates, computed() and watch(). */
export interface PdfAnnotatorState {
  /** A label of what is open: the URL, the file name or '(data, 245 KB)'. */
  readonly src: string
  readonly isLoading: boolean
  readonly errorMessage: string
  /**
   * A protected PDF waits for its password: 'required', or 'incorrect' after a wrong one.
   * Answer with submitPassword() / cancelPassword(). null otherwise.
   */
  readonly passwordPrompt: PasswordPrompt
  /** true after cancelPassword(), until another load: retryPassword() can ask again. */
  readonly passwordCancelled: boolean
  /** Open AND measured: the pages can render. */
  readonly isReady: boolean
  readonly totalPages: number
  readonly currentPage: number
  readonly canGoPrev: boolean
  readonly canGoNext: boolean
  readonly zoomMode: ZoomMode
  readonly scale: number
  readonly canZoomIn: boolean
  readonly canZoomOut: boolean
  readonly layoutMode: LayoutMode
  /** Pages per row (1 or 2). */
  readonly columns: number
  /** true = one row at a time (single / facing). */
  readonly isPaged: boolean
  readonly activeTool: ToolId
  /** The active tool was chosen with setTool(id, { keep: true }) (the toolbar: a double-click): it stays after each drawing. */
  readonly toolKept: boolean
  /** The tools offered, in toolbar order (the `tools` option / setTools()). */
  readonly tools: readonly ToolId[]
  readonly readOnly: boolean
  readonly user: Readonly<PdfAnnotatorUser> | null
  /** The live list: read it, never change it. */
  readonly annotations: readonly Annotation[]
  readonly selectedId: string | null
  readonly selectedAnnotation: Annotation | null
  /** undo() would change something. */
  readonly canUndo: boolean
  /** redo() would change something. */
  readonly canRedo: boolean
  /** The look of NEW annotations, per type. */
  readonly toolStyles: Readonly<{ [T in StyledAnnotationType]: Readonly<AppearanceMap[T]> }>
  /** Find in the PDF. */
  readonly find: FindState
  /** Replay a review: on, the step shown, playing, the speed. */
  readonly replay: ReplayState
  /** How many comments are open: annotations with a conversation that are not resolved. */
  readonly openComments: number
}

// ===========================================================================
// The review summary
// ===========================================================================

/** One row of getReviewSummary(): a comment or a text change (a copy). */
export interface ReviewSummaryRow {
  id: string
  type: AnnotationType
  pageNumber: number
  /** What the mark is, with its words: 'Replacement “recieve” → “receive”', 'Comment', 'Rectangle'... */
  mark: string
  /** Who wrote the comment (for a text change without one: who made it). */
  author: AnnotationAuthor | null
  createdAt: string
  /** The comment: '' when there is none yet; null for a text change without a conversation. */
  comment: string | null
  /** The answers after the comment, oldest first. */
  answers: { author: AnnotationAuthor | null; text: string; createdAt: string }[]
  /** null for a text change without a conversation (it has no state). */
  state: 'open' | 'resolved' | null
  resolvedBy: AnnotationAuthor | null
  resolvedAt: string | null
}

/** getReviewSummary(): every comment and text change, by page, with the counts. */
export interface ReviewSummary {
  /** The viewer's `title`, otherwise the PDF's file name without '.pdf' ('' while no PDF is open). */
  title: string
  pageCount: number
  counts: { comments: number; open: number; resolved: number; textChanges: number }
  rows: ReviewSummaryRow[]
}

/** The summary as a file's text: 'csv' (for Excel), 'text' (for an email or a chat), 'html' (a page to print). */
export type ReviewSummaryFormat = 'csv' | 'text' | 'html'

/** nextOpenComment() and previousOpenComment(). */
export interface OpenCommentOptions {
  /**
   * Only the comments this person started (their `author.id`; a number counts as its text).
   * null or left out: everyone's. A Comments panel's People choice does not change it.
   */
  author?: string | number | null
}

export interface ReviewSummaryOptions {
  /** Instead of the viewer's title or the file name. */
  title?: string
  /** Default true. false: only the comments (text changes without one are left out). */
  textChanges?: boolean
}

// ===========================================================================
// The activity of a review
// ===========================================================================

/** What a step of the activity is: a mark was made, someone answered, a conversation was resolved. */
export type ActivityStepKind = 'made' | 'reply' | 'resolve'

/**
 * One step of getActivity() (a copy). The steps come from the times the annotations keep, so
 * moving a mark, changing its colour, editing words, reopening and deleting are not steps.
 */
export interface ActivityStep {
  /** 1 for the first thing that happened. */
  number: number
  kind: ActivityStepKind
  /** When: the mark's createdAt, the reply's createdAt or resolved.at. */
  at: string
  /** Who made the mark, wrote the reply or resolved it (null: nobody known). */
  author: AnnotationAuthor | null
  annotationId: string
  /** The reply of a 'reply' step, or the first comment that came with a mark ('made'); otherwise null. */
  replyId: string | null
  /** The annotation's type and page. */
  type: AnnotationType
  pageNumber: number
  /** What was said: a comment pin's or page comment's words, the reply, or that first comment; otherwise null. */
  text: string | null
}

/**
 * Where an annotation is on screen, in CSS pixels relative to the browser
 * window (like element.getBoundingClientRect()).
 */
export interface AnnotationRect {
  pageNumber: number
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
  /** At least partly inside the scrolling area. */
  visible: boolean
}

/** A plain, non-reactive snapshot (deep copies, safe to log or send). */
export type PdfAnnotatorStateSnapshot = {
  -readonly [K in keyof PdfAnnotatorState]: PdfAnnotatorState[K]
}

export interface PdfAnnotator {
  readonly state: PdfAnnotatorState
  getState(): PdfAnnotatorStateSnapshot

  // ----- Events -----
  /** @returns A function that removes the listener. */
  on<K extends EventName>(name: K, listener: EventListener<K>): () => void
  /** Every event. */
  on(name: '*', listener: WildcardListener): () => void
  on(name: '*', listener: ShortWildcardListener): () => void
  on(name: '*', listener: (name: EventName) => void): () => void
  off<K extends EventName>(name: K, listener: EventListener<K>): void
  off(name: '*', listener: WildcardListener): void
  off(name: '*', listener: ShortWildcardListener): void
  off(name: '*', listener: (name: EventName) => void): void
  /** Only the next time. @returns A function that removes the listener. */
  once<K extends EventName>(name: K, listener: EventListener<K>): () => void
  once(name: '*', listener: WildcardListener): () => void
  once(name: '*', listener: ShortWildcardListener): () => void
  once(name: '*', listener: (name: EventName) => void): () => void

  // ----- Hooks -----
  /** @returns A function that removes the hook. */
  addHook<K extends HookName>(name: K, hook: HookMap[K]): () => void

  // ----- Document -----
  /**
   * Open a PDF ('' / null closes it). Resolves true when this document opened.
   * A protected PDF: `password` is tried first; missing or wrong, the load waits
   * (state.passwordPrompt) and resolves after submitPassword() / cancelPassword().
   * The current annotations stay.
   */
  load(src: PdfSource, options?: { password?: string }): Promise<boolean>
  /**
   * The same, with the annotations of the new PDF. They replace the current ones when the PDF
   * has opened (just before `document-loaded`); if it does not open, the current ones stay.
   * `[]` starts without any. Fires no `annotations-change`.
   * Not a list (also null / undefined), or none of it can be read: refused. Nothing changes,
   * `error` fires with code 'invalid-options', and it resolves false.
   */
  load(src: PdfSource, options: { password?: string; annotations: readonly object[] }): Promise<boolean>
  /**
   * Answer the password question (no new download). Resolves true when the PDF opened;
   * false when the password was wrong (passwordPrompt becomes 'incorrect') or nothing was asked.
   */
  submitPassword(password: string): Promise<boolean>
  /** Give up on the PDF that waits for a password: it stays closed. false when nothing was asked. */
  cancelPassword(): boolean
  /**
   * After cancelPassword(): ask for the same PDF's password again (passwordPrompt becomes 'required').
   * Resolves true when it opened; false when nothing was cancelled, or it fails / is cancelled again.
   */
  retryPassword(): Promise<boolean>
  /** Change the worker URL and reload the current document with it. */
  setWorkerSrc(url: string): Promise<boolean>

  // ----- Navigation (out-of-range values are corrected) -----
  /** @returns The page now current. */
  goToPage(page: number): number
  nextPage(): number
  prevPage(): number

  // ----- Zoom and layout -----
  setZoom(value: ZoomValue): { mode: ZoomMode; scale: number }
  zoomIn(): { mode: ZoomMode; scale: number }
  zoomOut(): { mode: ZoomMode; scale: number }
  getZoom(): { mode: ZoomMode; scale: number }
  /** @returns false for an unknown layout. */
  setLayoutMode(mode: LayoutMode): boolean

  // ----- Tools, user, read-only -----
  /**
   * `{ keep: true }`: keep it after each drawing, until another tool or Esc. (Only matters
   * where the pages go back to Select after a drawing: the full viewer, or keep-tool off.)
   * @returns false if unknown, not available yet, or a drawing tool while read-only.
   */
  setTool(toolId: ToolId, options?: { keep?: boolean }): boolean
  /**
   * Choose the tools offered: toolbar buttons in this order, and what setTool() accepts.
   * 'select' is always included; null = all. If the active tool is left out, Select becomes active.
   * @returns The tools now offered.
   */
  setTools(tools: readonly ToolId[] | null): ToolId[]
  setReadOnly(readOnly: boolean): void
  setUser(user: PdfAnnotatorUser | null): void

  // ----- Annotations (before-hooks run for the four that change data) -----
  /** Resolves a copy of the stored annotation, or null (invalid, id exists, or a hook cancelled). */
  addAnnotation(input: AnnotationInput): Promise<Annotation | null>
  /** Resolves a copy of the result, or null. */
  updateAnnotation(id: string, patch: AnnotationPatch): Promise<Annotation | null>
  /** Resolves true if it was removed. */
  deleteAnnotation(id: string): Promise<boolean>
  /** Resolves how many were removed (hooks may keep some). */
  clearAnnotations(): Promise<number>
  /** Replace everything (invalid items dropped, older formats upgraded). No hooks run. */
  setAnnotations(list: readonly object[]): void
  /** null clears the selection. @returns false for an unknown id. */
  selectAnnotation(id: string | null): boolean
  /** A copy, or null. */
  getAnnotation(id: string): Annotation | null
  getSelectedAnnotation(): Annotation | null
  /** Deep copies of all annotations, ready to save. */
  exportAnnotations(): Annotation[]
  /** true if the USER may not change it (read-only instance, or a locked annotation). */
  isAnnotationLocked(idOrAnnotation: string | Annotation): boolean

  // ----- Conversations (any annotation can have replies) -----
  // Like updateAnnotation(): `before-update` hooks run (context.reply says what),
  // each is one undo step, `annotation-updated` fires, then the reply event.
  // Code is not stopped by locks or read-only; the interface is.
  /** Answer as the current user. Resolves a copy of the reply, or null (unknown id, empty text, cancelled). */
  addReply(id: string, text: string): Promise<Reply | null>
  /** Change the text of a reply. Resolves a copy of it, or null. */
  updateReply(id: string, replyId: string, text: string): Promise<Reply | null>
  /** Resolves true if it was removed. */
  deleteReply(id: string, replyId: string): Promise<boolean>
  /** Mark the conversation done, by the current user. Resolves a copy of the annotation, or null (already resolved...). */
  resolve(id: string): Promise<Annotation | null>
  /** Open a resolved conversation again. Resolves a copy of the annotation, or null. */
  reopen(id: string): Promise<Annotation | null>

  // ----- Undo / redo -----
  // Recorded: changes by the user and by code (add / update / delete / clear).
  // Not recorded: setAnnotations() and v-model, which clear the history (so does load()).
  // No before-hooks run; the events carry meta.cause = 'undo' | 'redo'.
  /** Go back one step. @returns true if something changed. */
  undo(): boolean
  /** Go forward again. @returns true if something changed. */
  redo(): boolean
  /** Forget every step (for example after saving). */
  clearHistory(): void

  // ----- Where annotations are on screen (to place your own UI next to them) -----
  /**
   * Where it is on screen now. null when nothing renders the instance, the id
   * is unknown, or its page is not shown.
   */
  getAnnotationRect(id: string): AnnotationRect | null
  /**
   * `callback(rect)` now and whenever it moves on screen (scroll, zoom, layout,
   * resize, the annotation changing), at most once per frame and only when it
   * changed. `target`: an id, or a function returning one, e.g.
   * `() => annotator.state.selectedId`. Stopped automatically by destroy().
   * @returns Stop tracking.
   */
  trackAnnotationRect(
    target: string | null | (() => string | null | undefined),
    callback: (rect: AnnotationRect | null) => void,
  ): () => void
  /**
   * Bring an annotation into view: go to its page and center it. Selects it
   * too, unless `{ select: false }`.
   * @returns true when it is on screen; false for an unknown id or when nothing renders the instance.
   */
  scrollToAnnotation(id: string, options?: { select?: boolean }): Promise<boolean>
  /**
   * Where each mark is in the whole PDF, from 0 (top of page 1) to 1 (end of the last
   * page), sorted from top to bottom: for your own strip of marks next to a scrollbar.
   * Measured from the scrolling pages when they are on screen in a continuous layout;
   * otherwise each page counts as an equal part. [] while no PDF is open.
   * `only: 'comments'`: only marks with a comment.
   */
  getMarkPositions(options?: { only?: 'all' | 'comments' }): MarkPosition[]

  // ----- The end of a review: the open comments, the summary -----
  /**
   * Go to the next open comment, from the selected annotation (or from the top of the page
   * being read), by page; after the last, the first. Selects it, shows the viewer's
   * Comments tab and brings it into view.
   * @returns A copy of it, or null when none is open.
   */
  nextOpenComment(options?: OpenCommentOptions): Promise<Annotation | null>
  /** The same, backwards: before the first, the last. */
  previousOpenComment(options?: OpenCommentOptions): Promise<Annotation | null>
  /** Every comment and text change, by page (in reading order on a page), with the counts. */
  getReviewSummary(options?: ReviewSummaryOptions & { format?: undefined | null }): ReviewSummary
  /** The same as the text of a file: CSV (with a BOM, for Excel), plain text or a whole HTML page. */
  getReviewSummary(options: ReviewSummaryOptions & { format: ReviewSummaryFormat }): string
  /**
   * Every step of the review, oldest first: each mark made, each reply, each resolve. A mark's
   * first comment, written by who made it within 10 minutes, is part of making it (one step).
   * At the same time: page order. Copies; [] once destroyed.
   */
  getActivity(): ActivityStep[]

  // ----- Replay a review -----
  // The pages (and the strip next to the scrollbar) show the annotations as they were after a
  // step of getActivity(), with a ring around that step's mark. It only shows: the annotations,
  // undo and what is saved stay as they are, and no annotation events are sent. While it is on,
  // the user can only look: no drawing, selecting, answering or undo (selectAnnotation() is
  // refused too). Your code can still change the annotations; the steps are then counted again.
  // load() and destroy() end it.
  /** Start at step 1, paused; the pages go to its mark. false when there is nothing to replay. */
  startReplay(): Promise<boolean>
  /** Show step n (rounded, kept between 1 and the last); off: the replay starts there. Playing goes on from it. */
  replayTo(step: number): Promise<boolean>
  /** Play from the step shown (off: from step 1; at the last step: from step 1 again). It stops at the last step. */
  playReplay(options?: { speed?: ReplaySpeed }): Promise<boolean>
  /** true when it was playing. */
  pauseReplay(): boolean
  /** 1, 2 or 4; it does not start playing. false (and a warning) for any other speed. */
  setReplaySpeed(speed: ReplaySpeed): boolean
  /** Back to now: every annotation shows again; the tool you had comes back. true when it was on. */
  stopReplay(): boolean

  // ----- Find in the PDF -----
  // The found words are marked on the pages (and on the strip next to the scrollbar);
  // the current one has a ring. One search at a time: a new one stops the last.
  /**
   * Find words in the whole PDF: upper and lower case alike (unless `matchCase`), any run
   * of spaces or line breaks as one space, every other character as itself. The first
   * match on or after the page being read becomes the current one and is brought into
   * view. Waits for a PDF that is still opening.
   * @returns Every match, in page order ([] when nothing is found, no PDF opens, or another search starts first).
   */
  find(words: string, options?: FindOptions): Promise<FindResult[]>
  /** The next match becomes the current one, brought into view; after the last, the first. @returns It, or null without matches. */
  findNext(): Promise<FindResult | null>
  /** The match before; before the first, the last. @returns It, or null without matches. */
  findPrevious(): Promise<FindResult | null>
  /** Match `index` (0 = the first) becomes the current one, brought into view. @returns It, or null (a warning for a wrong number). */
  goToFindResult(index: number): Promise<FindResult | null>
  /** No search any more: the marks go. The find bar stays open or closed. */
  clearFind(): void
  /** Every match of the last search (copies). */
  getFindResults(): FindResult[]
  /** Open the find bar (the viewer's or <PdfFindBar>), ready to type; it searches the last words again. */
  openFind(): void
  /** Close the find bar; the search is cleared. */
  closeFind(): void

  // ----- Tool styles: the look of NEW annotations (not part of undo) -----
  /**
   * Merge `style` into the style of a type; `null` goes back to the defaults.
   * Bad values fall back to the defaults. @returns The full new style, or null for an unknown type.
   */
  setToolStyle<T extends StyledAnnotationType>(type: T, style: Partial<AppearanceMap[T]> | null): AppearanceMap[T] | null
  /** A copy of the style of a type, or null for an unknown type. */
  getToolStyle<T extends StyledAnnotationType>(type: T): AppearanceMap[T] | null

  // ----- Thumbnails (PDF only, no annotations) -----
  renderThumbnail(options: ThumbnailOptions): Promise<Thumbnail>
  createThumbnailUrl(options: ThumbnailOptions): Promise<ThumbnailUrl>

  // ----- Life-cycle -----
  /** Free the PDF, the worker, the listeners and the hooks. Safe to call twice. */
  destroy(): void
  isDestroyed(): boolean
}

/**
 * Create an annotator instance. Inside a component's setup() it is destroyed
 * automatically with the component; elsewhere call destroy() yourself.
 */
export declare function createPdfAnnotator(options?: PdfAnnotatorOptions): PdfAnnotator

/** Share an instance with every building block inside the current component (call in setup()). */
export declare function provideAnnotator<T extends PdfAnnotator>(instance: T): T

/** The instance given as `fromProp`, or the one a parent provided. Throws when there is none. */
export declare function useAnnotator(fromProp?: PdfAnnotator | null, componentName?: string): PdfAnnotator

// ===========================================================================
// PDF.js worker
// ===========================================================================

/** Set the PDF.js worker file once at app start (optional: a matching one is bundled). */
export declare function configurePdfWorker(options?: { workerSrc?: string }): void

/** The PDF.js version the worker file must match. */
export declare const pdfjsVersion: string

// ===========================================================================
// Components
// ===========================================================================

/** Props every component accepts on top of its own (class, style, key, ref...). */
type BaseProps = AllowedComponentProps & ComponentCustomProps & VNodeProps

/** Slot functions; what they return is up to Vue. */
type SlotFn<P = Record<string, never>> = (props: P) => any

/** A component type: props (incl. on... listeners), slots, and what a template ref exposes. */
type ComponentType<Props, Slots, Exposed = {}> = new () => {
  $props: BaseProps & Props
  $slots: Slots
} & Exposed

/** Shared by blocks: the instance (or a provided one) and the theme. */
export interface BlockProps {
  /** Optional when a parent called provideAnnotator(). */
  annotator?: PdfAnnotator | null
  /** Used when the block is on its own; inside <PdfAnnotatorViewer> it inherits the viewer's. Default 'light'. */
  theme?: Theme
}

/** What the `annotation-item` / `item` slot receives. */
export interface AnnotationItemSlotProps {
  /** Read-only: use select() / remove() or the instance's methods. */
  annotation: Readonly<Annotation>
  selected: boolean
  locked: boolean
  /** 'Rectangle', 'Highlight', ... */
  label: string
  /** Icon name used by the built-in list. */
  icon: string
  /** The text, or the highlighted words in quotes; '' otherwise. */
  snippet: string
  /**
   * Its opening comment: the first reply, typed with Comment in its menu. null when it
   * has none, and on a comment pin, whose note (in `annotation.content.text`) is its own.
   */
  comment: Readonly<Reply> | null
  /** How many answers its conversation has: the replies after the opening comment (on a pin: all). */
  replyCount: number
  /** Select it and go to its page. */
  select: () => void
  /** Delete it like the trash button (lock rules and hooks apply). */
  remove: () => void
}

/** What the #selection-menu and #selection-popover slots receive. */
export interface SelectionMenuSlotProps {
  /** The selected annotation (read-only). */
  annotation: Readonly<Annotation>
  /** The user may not change it (locked annotation or read-only viewer). */
  locked: boolean
  /** The viewer is read-only (your slot is still shown; the built-in buttons are not). */
  readOnly: boolean
  /** Where it was placed: point your arrow up ('below') or down ('above'). */
  placement: 'below' | 'above'
  /** Change it like the user would (lock rules, hooks, one undo step). Returns updateAnnotation's Promise, or undefined when refused. */
  update: (patch: AnnotationPatch) => Promise<Annotation | null> | undefined
  /**
   * Show a look on the page WITHOUT saving it (no event, no undo step), e.g.
   * while a slider is dragged; then save it once with update(), which ends it. null stops it.
   * It also stops when the selection changes. Ignored while locked.
   */
  preview: (appearance: Partial<AppearanceMap[StyledAnnotationType]> | null) => void
  /** Delete it like the user would. */
  remove: () => void
  /** Deselect it (closes the menu). */
  close: () => void
  /** Comments, replacements, insertions: open the box for editing the text. false when it can not be edited (another type, or locked). */
  editNote: () => boolean
  /** The user may comment on it or answer (not read-only, not locked). */
  canReply: boolean
  /** Its conversation: the comments panel when there is one (cursor in the reply field), else the box on the page. false when not allowed. */
  reply: () => boolean
  /** Open the box next to it on the page; what is typed becomes a reply. false when not allowed. */
  comment: () => boolean
}

/** What the #error slot receives. */
export interface ErrorSlotProps {
  message: string
  /** The password question of a protected PDF was cancelled. */
  passwordCancelled: boolean
  /** Ask for that password again. Resolves true when the PDF opened. */
  retryPassword: () => Promise<boolean>
}

/** Why a protected PDF waits: no password yet, or the last one was wrong. */
export type PasswordPrompt = 'required' | 'incorrect' | null

/** What the #password-prompt slot receives (a protected PDF waits for its password). */
export interface PasswordPromptSlotProps {
  /** The last password was wrong. */
  incorrect: boolean
  /** Try a password. Resolves true when the PDF opened. */
  submit: (password: string) => Promise<boolean>
  /** Give up: the PDF stays closed. */
  cancel: () => boolean
}

/** What the #text-selection-menu slot receives (Select text tool). */
export interface TextSelectionMenuSlotProps {
  /** The selected words. */
  text: string
  /** What was selected on each page (a selection may cross pages). */
  pages: { pageNumber: number; quote: string; rects: Box[]; rotation: TextRotation }[]
  /** Make the mark (one per page, each an undo step) and close the menu. Resolves with the new annotations (null = refused by a hook). */
  highlight: () => Promise<(Annotation | null)[]>
  underline: () => Promise<(Annotation | null)[]>
  strikeout: () => Promise<(Annotation | null)[]>
  /**
   * Replace the words. With `text`: at once. Without: our box asks for it; resolves when it closes
   * ([] when cancelled). Across pages the new text goes on the first page, the rest is struck out.
   */
  replace: (text?: string) => Promise<(Annotation | null)[]>
  /** Drop the selection; nothing is created. */
  close: () => void
}

/** Where a mark is in the whole PDF: getMarkPositions() and the #scroll-mark slot. */
export interface MarkPosition {
  id: string
  /** A copy from getMarkPositions(); read-only in the #scroll-mark slot. */
  annotation: Annotation
  pageNumber: number
  /** 0 = the top of page 1, 1 = the end of the last page. */
  position: number
  /** Its main colour (the one the menu's Color changes). A page comment: the colour of new comment pins. */
  color: string | null
  /** Its comments are resolved. */
  resolved: boolean
  /** It has a comment: a comment pin, a page comment, or a mark with replies. */
  hasComment: boolean
}

/** The strip next to the scrollbar with one line per mark. 'comments': only marks with a comment. */
export type ScrollMarks = boolean | 'comments'

/** What the #scroll-mark slot receives: one line of the strip next to the scrollbar. */
export interface ScrollMarkSlotProps {
  /** The marks of this line, top first (several when they are close together). A click goes to the first. */
  marks: MarkPosition[]
  /** The first mark's colour. */
  color: string | null
  /** Every mark of the line is resolved (ours is grey then). */
  resolved: boolean
  /** The selected annotation is one of them. */
  selected: boolean
}

/** What the #text-insert-menu slot receives (Select text tool, after a click between words). */
export interface TextInsertMenuSlotProps {
  pageNumber: number
  /** Up to three words on each side of the spot. */
  before: string
  after: string
  /** Insert here. With `text`: at once. Without: our box asks for it; resolves when it closes ([] when cancelled). */
  insert: (text?: string) => Promise<(Annotation | null)[]>
  /** Drop the spot; nothing is created. */
  close: () => void
}

/** What the panel slots of the viewer receive. */
export interface PanelSlotProps {
  annotator: PdfAnnotator
  state: PdfAnnotatorState
}

// ----- <PdfAnnotatorViewer> -----

/** One `on…` listener per instance event, plus the v-model updates. */
export type PdfAnnotatorViewerListeners = {
  [K in EventName as `on${Capitalize<CamelCase<K>>}`]?: EventListener<K>
} & {
  /** The live list (read it; to change annotations use the instance's methods or set a new array). */
  'onUpdate:annotations'?: (list: Annotation[]) => void
  'onUpdate:layoutMode'?: (mode: LayoutMode) => void
}

type CamelCase<S extends string> = S extends `${infer Head}-${infer Tail}` ? `${Head}${Capitalize<CamelCase<Tail>>}` : S

export interface PdfAnnotatorViewerProps extends PdfAnnotatorViewerListeners {
  /** The PDF: a URL, a File, bytes, or { url, httpHeaders }. Change it to open another. */
  src?: PdfSource
  workerSrc?: string
  /** Password of `src`, if protected. Missing or wrong: the viewer asks. A new value while it asks is tried. */
  password?: string
  /** A URL: download only the parts the viewed pages need, not the whole file. Read once. Default false. */
  loadOnDemand?: boolean
  /** Text in the header. */
  title?: string
  theme?: Theme
  user?: PdfAnnotatorUser | null
  readOnly?: boolean
  initialPage?: number
  initialZoom?: ZoomValue
  /** Works with v-model:layout-mode. */
  layoutMode?: LayoutMode
  /** Works with v-model:annotations. */
  annotations?: readonly object[]
  /** Read once, when the viewer is created. Later: instance.addHook(). */
  hooks?: HookOptions | null
  defaultShowSidebar?: boolean
  defaultShowAnnotationsSidebar?: boolean
  /**
   * The tabs of the right panel, in this order; the first is open at the start.
   * Default ['comments']: only the comments and their replies. ['annotations', 'comments']
   * adds the list of annotations (needed for the #annotation-item and #empty-annotations slots);
   * ['comments', 'activity'] adds every step of the review by day (<PdfActivity>).
   */
  panelTabs?: PanelTab[]
  /** Extra inline styles for the outer box, e.g. { height: '600px' }. */
  layoutStyle?: Record<string, string | number>
  /** The look of NEW annotations, per type. Read once; later: instance.setToolStyle(). */
  toolStyles?: PdfAnnotatorOptions['toolStyles']
  /** The tools in the toolbar, in this order. Others are hidden and refused. 'select' is always there. Default: all. */
  tools?: readonly ToolId[] | null
  /**
   * Show the style bar over the pages: the look of what is drawn next. Default true
   * (hidden while read-only). It also styles a selected annotation that has no
   * comment yet (one just drawn, say), and any selected annotation when our
   * selection menu is off or replaced by a slot.
   */
  showStyleBar?: boolean
  /**
   * Show the floating menu next to the selected annotation (Color and style, Delete…).
   * Default true. false: the style bar styles the selected annotation instead.
   */
  showSelectionMenu?: boolean
  /**
   * Ask for a comment right after a shape is drawn or words are marked. Default true:
   * Esc or a click elsewhere skips it. 'required': then the drawing is taken back.
   */
  commentAfterDraw?: CommentAfterDraw
  /**
   * Default false: after each drawing the tool goes back to Select and the new annotation
   * is selected (not the freehand pen, or a tool kept with a double-click). true: tools stay.
   */
  keepTool?: boolean
  /** A box at the bottom of the Comments panel for a comment on the page being read (type 'page-comment'). Default true. */
  pageComments?: boolean
  /** A badge with the number of comments on annotations that have some. Default true. */
  commentBadges?: boolean
  /** A strip next to the scrollbar with one line per mark; a click goes there. Default true. 'comments': only marks with a comment. */
  scrollMarks?: ScrollMarks
  /** Ctrl + mouse wheel and a touchpad pinch zoom the pages, around the pointer. Default true. false: the browser zooms the whole website. */
  wheelZoom?: boolean
  /**
   * Find in the PDF: a Find button in the toolbar and Ctrl+F open a bar over the pages.
   * Default true. false: none, and Ctrl+F stays the browser's own Find.
   */
  find?: boolean
  /** Two arrows next to the Comments tabs, and N / Shift+N: the next or previous open comment. Default true. */
  commentArrows?: boolean
  /** A Summary button in the Comments panel: every comment and text change, to copy, print or save as CSV. Default true. */
  summary?: boolean
  /** A People button in the Comments panel (with 2 or more people): only the comments one person started. Default true. */
  personFilter?: boolean
  /**
   * A Replay button in the toolbar: the review played back step by step, with a bar at the
   * bottom of the pages and the story in the side panel. Default true. false: none (and a
   * replay that is on ends).
   */
  replay?: boolean
  /** The colors the style bar offers (any CSS colors). */
  colors?: string[] | null
}

export interface PdfAnnotatorViewerSlots {
  /** Extra buttons in the header. */
  'header-actions'?: SlotFn
  /** Replaces the whole toolbar. The header then shows the page count ("5 pages"). */
  toolbar?: SlotFn<PanelSlotProps>
  /** Replaces the style bar (not shown while read-only). */
  'style-bar'?: SlotFn<PanelSlotProps>
  /** Replaces the whole left panel. */
  sidebar?: SlotFn<PanelSlotProps>
  /** Replaces the whole right panel (its header included). */
  'annotation-panel'?: SlotFn<PanelSlotProps>
  /** Replaces one row of the annotation list. Needs 'annotations' in panelTabs. */
  'annotation-item'?: SlotFn<AnnotationItemSlotProps>
  /** Replaces the list's "No annotations yet". Needs 'annotations' in panelTabs. */
  'empty-annotations'?: SlotFn<{ readOnly: boolean }>
  /** While the PDF opens. */
  loading?: SlotFn
  /** Your own box for a protected PDF's password (instead of ours). */
  'password-prompt'?: SlotFn<PasswordPromptSlotProps>
  /** When opening failed. */
  error?: SlotFn<ErrorSlotProps>
  /** When no PDF is given. */
  empty?: SlotFn
  /** The buttons of the floating menu next to the selected annotation (our box stays). The style bar then styles the selection too. */
  'selection-menu'?: SlotFn<SelectionMenuSlotProps>
  /** Your own component instead of the whole floating menu; we only place it. The style bar then styles the selection too. */
  'selection-popover'?: SlotFn<SelectionMenuSlotProps>
  /** The buttons of the menu over text picked with the Select text tool (our box stays). */
  'text-selection-menu'?: SlotFn<TextSelectionMenuSlotProps>
  'text-insert-menu'?: SlotFn<TextInsertMenuSlotProps>
  /** Your own look for one line of the strip next to the scrollbar (a click on it still goes there). */
  'scroll-mark'?: SlotFn<ScrollMarkSlotProps>
  /** Your own find bar, shown while Find is open (the Find button, Ctrl+F, openFind()). */
  'find-bar'?: SlotFn<PanelSlotProps>
  /** Your own replay bar, shown while a replay is on (at the bottom of the pages). */
  'replay-bar'?: SlotFn<PanelSlotProps>
}

/** What a template ref to <PdfAnnotatorViewer> exposes. */
export interface PdfAnnotatorViewerExposed {
  /** The full API. */
  instance: PdfAnnotator
  setLayoutMode: PdfAnnotator['setLayoutMode']
  getLayoutMode(): LayoutMode
  setTool: PdfAnnotator['setTool']
  addAnnotation: PdfAnnotator['addAnnotation']
  updateAnnotation: PdfAnnotator['updateAnnotation']
  selectAnnotation: PdfAnnotator['selectAnnotation']
  getSelectedAnnotation: PdfAnnotator['getSelectedAnnotation']
  deleteAnnotation: PdfAnnotator['deleteAnnotation']
  clearAnnotations: PdfAnnotator['clearAnnotations']
  exportAnnotations: PdfAnnotator['exportAnnotations']
  undo: PdfAnnotator['undo']
  redo: PdfAnnotator['redo']
}

/** The full viewer. */
export declare const PdfAnnotatorViewer: ComponentType<PdfAnnotatorViewerProps, PdfAnnotatorViewerSlots, PdfAnnotatorViewerExposed>

// ----- Building blocks -----

export interface PdfPagesProps extends BlockProps {
  /** Show the floating menu next to the selected annotation. Default true. */
  selectionMenu?: boolean
  /** The colors its Color button offers (any CSS colors). */
  colors?: string[]
  /** Ask for a comment right after a shape is drawn or words are marked. Default false. 'required': without one, the drawing is taken back. */
  commentAfterDraw?: CommentAfterDraw
  /** A badge with the number of comments on annotations that have some. Default true. */
  commentBadges?: boolean
  /** Default true: tools stay. false: after each drawing, back to Select with the new annotation selected. */
  keepTool?: boolean
  /** A strip next to the scrollbar with one line per mark; a click goes there. Default false. 'comments': only marks with a comment. */
  scrollMarks?: ScrollMarks
  /** Ctrl + mouse wheel and a touchpad pinch zoom the pages, around the pointer. Default true. false: the browser zooms the whole website. */
  wheelZoom?: boolean
}

export interface PdfPagesSlots {
  loading?: SlotFn
  /** Your own box for a protected PDF's password (instead of ours). */
  'password-prompt'?: SlotFn<PasswordPromptSlotProps>
  error?: SlotFn<ErrorSlotProps>
  empty?: SlotFn
  'selection-menu'?: SlotFn<SelectionMenuSlotProps>
  'selection-popover'?: SlotFn<SelectionMenuSlotProps>
  /** The buttons of the menu over text picked with the Select text tool (our box stays). */
  'text-selection-menu'?: SlotFn<TextSelectionMenuSlotProps>
  'text-insert-menu'?: SlotFn<TextInsertMenuSlotProps>
  /** Your own look for one line of the strip next to the scrollbar (scrollMarks). */
  'scroll-mark'?: SlotFn<ScrollMarkSlotProps>
}

/** The pages: rendering, drawing, selecting, keys, loading / error / empty states. */
export declare const PdfPages: ComponentType<
  PdfPagesProps,
  PdfPagesSlots,
  {
    /** Scroll this view to a page (without changing the current page). */
    scrollToPage(pageNumber: number): void
  }
>

// ----- mountPages(): the pages without a Vue template -----

/** What a part given as a function may return. */
export interface MountPartHandle<Data = {}> {
  /** The data changed. Without it, your function is called again with a new, empty box. */
  update?: (data: Data) => void
  /** The box is about to be removed: stop timers, unmount what you put in it. */
  cleanup?: () => void
}

/**
 * One of your own parts: a text (shown as text, never as HTML), a Vue component
 * (gets the data as props) or a function that fills `box` with HTML elements.
 */
export type MountPart<Data = {}> =
  | string
  | VueComponentPart
  | ((box: HTMLElement, data: Data) => MountPartHandle<Data> | void)

/** A Vue component: an imported .vue file, defineComponent(...) or a plain options object. */
type VueComponentPart = Exclude<Component, (...args: any[]) => any>

/** The same places as the slots of <PdfPages>. null = the built-in part again. */
export interface MountPagesParts {
  loading?: MountPart | null
  empty?: MountPart | null
  error?: MountPart<ErrorSlotProps> | null
  /** Your own box for a protected PDF's password. */
  passwordPrompt?: MountPart<PasswordPromptSlotProps> | null
  /** The buttons in the menu next to the selected annotation (our box stays). */
  selectionMenu?: MountPart<SelectionMenuSlotProps> | null
  /** Your own box instead of that whole menu. */
  selectionPopover?: MountPart<SelectionMenuSlotProps> | null
  /** The buttons in the menu over selected text (our box stays). */
  textSelectionMenu?: MountPart<TextSelectionMenuSlotProps> | null
  /** The buttons after a click between two words (our box stays). */
  textInsertMenu?: MountPart<TextInsertMenuSlotProps> | null
  /** Your own look for one line of the strip next to the scrollbar (scrollMarks). */
  scrollMark?: MountPart<ScrollMarkSlotProps> | null
}

/** What update() can change. */
export interface MountPagesLook {
  /** Default 'light'. */
  theme?: Theme
  /** The colors of the menu's Color button (any CSS colors). */
  colors?: string[]
  /** Show the menu next to the selected annotation. Default true. */
  selectionMenu?: boolean
  /** Ask for a comment right after a shape is drawn or words are marked. Default false. 'required': without one, the drawing is taken back. */
  commentAfterDraw?: CommentAfterDraw
  /** A badge with the number of comments on annotations that have some. Default true. */
  commentBadges?: boolean
  /** Default true: tools stay. false: after each drawing, back to Select with the new annotation selected. */
  keepTool?: boolean
  /** A strip next to the scrollbar with one line per mark; a click goes there. Default false. 'comments': only marks with a comment. */
  scrollMarks?: ScrollMarks
  /** Ctrl + mouse wheel and a touchpad pinch zoom the pages, around the pointer. Default true. false: the browser zooms the whole website. */
  wheelZoom?: boolean
  parts?: MountPagesParts
}

export interface MountPagesOptions extends MountPagesLook {
  /** The element that gets the pages. Give it a height. What is already in it stays. */
  container: Element
}

export interface MountedPages {
  /** Change some options; the others stay. Parts are changed one by one. */
  update(options: MountPagesLook): void
  /** Remove the pages. The annotator and its PDF stay. Safe to call twice. */
  unmount(): void
}

/**
 * Show the pages in an element, without a Vue template. Everything <PdfPages> does works:
 * scrolling, zoom, drawing, text selection, passwords. annotator.destroy() also unmounts.
 */
export declare function mountPages(annotator: PdfAnnotator, options: MountPagesOptions): MountedPages

// ----- renderPage(): one page in a box of yours -----

/** How the page fills the box: all of it ('page'), its width ('width'), or a zoom (1 = 100%). */
export type RenderPageFit = 'page' | 'width' | number

/** What update() can change. */
/** One page has no scrollbar to mark (no scrollMarks, no scrollMark part), and keeps its own size (no wheelZoom). */
export interface RenderPageLook extends Omit<MountPagesLook, 'scrollMarks' | 'wheelZoom' | 'parts'> {
  parts?: Omit<MountPagesParts, 'scrollMark'>
  /**
   * The page, starting at 1. Default 1. Outside the document: the nearest page, with a
   * warning. Not a number: a TypeError.
   */
  pageNumber?: number
  /**
   * Default 'page': the whole page inside the box. 'width': as wide as the box, and a
   * taller page scrolls inside it. A number: that zoom. A box without a height grows to
   * the page's height, at the box's width.
   */
  fit?: RenderPageFit
}

export interface RenderPageOptions extends RenderPageLook {
  /** The box for the page. What is already in it stays. */
  container: Element
}

export interface RenderedPage {
  /** Change some options, such as the page; the others stay. */
  update(options: RenderPageLook): void
  /** Remove the page. The annotator and its PDF stay. Safe to call twice. */
  unmount(): void
}

/**
 * Show ONE page in an element, fitted to it, with drawing, marks and menus. It has its own
 * page and size: goToPage() and the zoom do not move it, and it does not change the current
 * page. getAnnotationRect() and scrollToAnnotation() work with the scrolling pages only.
 * annotator.destroy() also unmounts it.
 */
export declare function renderPage(annotator: PdfAnnotator, options: RenderPageOptions): RenderedPage

export interface PdfThumbnailsProps extends BlockProps {
  /** Image width in CSS pixels. Default 132. */
  width?: number
  /** After the instance went to that page. */
  onSelect?: (pageNumber: number) => void
}

/** A scrolling column of page previews. */
export declare const PdfThumbnails: ComponentType<PdfThumbnailsProps, {}>

export interface PdfOutlineProps extends BlockProps {
  onSelect?: (pageNumber: number) => void
}

/** The document's table of contents. */
export declare const PdfOutline: ComponentType<PdfOutlineProps, {}>

/** Page, zoom, layout, undo / redo and tool buttons; a Find button while a find bar is on screen. */
export declare const PdfToolbar: ComponentType<BlockProps, {}>

/**
 * The find bar: the words, "2 of 9", the arrows, Match case and Whole words. It shows
 * only while Find is open, where you put it; while it is on screen the toolbar has a
 * Find button and Ctrl+F in the pages opens it.
 */
export declare const PdfFindBar: ComponentType<BlockProps, {}>

export interface PdfStyleBarProps extends BlockProps {
  /** The colors offered (any CSS colors). A custom color can always be picked too. */
  colors?: string[]
  /**
   * A small floating bar (as the full viewer shows it over the pages), shown
   * only while there is something to style: no hint when there is not.
   * Default false.
   */
  floating?: boolean
  /**
   * Edit the selected annotation. Default true. false: only the style of the next
   * annotation (a drawing tool's), for a page that styles the selection elsewhere,
   * such as in the menu next to it, as the full viewer does.
   */
  followSelection?: boolean
}

/**
 * Colors, widths and fonts. Edits the selected annotation (one undo step per
 * change), or, with a drawing tool active, the style of the next annotation.
 * With follow-selection false, only the latter.
 */
export declare const PdfStyleBar: ComponentType<PdfStyleBarProps, {}>

export interface PdfAnnotationListProps extends BlockProps {
  /** After an item was selected. */
  onSelect?: (annotation: Annotation | null) => void
}

export interface PdfAnnotationListSlots {
  /** One row (the <li> around it stays ours). */
  item?: SlotFn<AnnotationItemSlotProps>
  /** When there are no annotations. */
  empty?: SlotFn<{ readOnly: boolean }>
}

/** All annotations, sorted by page. */
export declare const PdfAnnotationList: ComponentType<PdfAnnotationListProps, PdfAnnotationListSlots>

/** A tab of the full viewer's right panel. */
export type PanelTab = 'annotations' | 'comments' | 'activity'

/** comment-after-draw: ask for a comment after each drawing (true), require one ('required'), or not (false). */
export type CommentAfterDraw = boolean | 'required'

/** Which conversations <PdfComments> shows. */
export type CommentFilter = 'open' | 'resolved' | 'all'

export interface PdfCommentsProps extends BlockProps {
  /** Which conversations show first. Default 'open'. */
  defaultFilter?: CommentFilter
  /** A box at the bottom for a comment on the page being read (type 'page-comment'). Default false. */
  pageComments?: boolean
  /** Two arrows next to the tabs, and N / Shift+N (in the panel and on the pages): the next or previous open comment. Default true. */
  commentArrows?: boolean
  /** A Summary button in the header that opens <PdfReviewSummary>. Default true. */
  summary?: boolean
  /**
   * A People button in the header (with 2 or more people): only the comments one person started.
   * The arrows, N and the strip of <PdfPages> follow. Default true.
   */
  personFilter?: boolean
  /** After a card was clicked and its annotation selected. */
  onSelect?: (annotation: Annotation | null) => void
}

export interface PdfCommentsSlots {
  /** When no conversation matches the filter. `person`: the one chosen with the People button, or null (everyone). */
  empty?: SlotFn<{ filter: CommentFilter; readOnly: boolean; person: { id: string; name: string } | null }>
}

/** Conversations: comment pins and every annotation with replies. Answer, edit your own replies, resolve. */
export declare const PdfComments: ComponentType<PdfCommentsProps, PdfCommentsSlots>

export interface PdfReviewSummaryProps extends BlockProps {
  /** Shown (a window over the page). Use v-model:open. */
  open?: boolean
  /** What the summary is about. Default: the viewer's title, otherwise the PDF's file name. */
  title?: string
  /** Default true. false: only the comments. */
  textChanges?: boolean
  /** It closed (Esc, ×, a click outside, a row). */
  'onUpdate:open'?: (open: boolean) => void
}

/** The review summary in a window: a row per comment and text change; Copy, Print and Save as CSV. A row goes to its mark. */
export declare const PdfReviewSummary: ComponentType<PdfReviewSummaryProps, {}>

export interface PdfActivityProps extends BlockProps {
  /** After a step was clicked and its annotation selected (not during a replay: a click goes to that step). */
  onSelect?: (annotation: Annotation | null) => void
}

/** What happened in the review, day by day: every mark made, reply and resolve, with who and when. A step goes to its mark. */
export declare const PdfActivity: ComponentType<PdfActivityProps, {}>

/**
 * The bar of a replay: who did what and when, Play, the steps, a slider with the days, the
 * speed and Close. It shows only while a replay is on; while it is on the screen, <PdfToolbar>
 * has a Replay button.
 */
export declare const PdfReplayBar: ComponentType<BlockProps, {}>

// ===========================================================================
// Plugin
// ===========================================================================

/** app.use(VuePdfAnnotator) registers <PdfAnnotatorViewer> globally. */
declare const VuePdfAnnotator: Plugin & { install(app: App): void }
export default VuePdfAnnotator

declare module 'vue' {
  export interface GlobalComponents {
    PdfAnnotatorViewer: typeof PdfAnnotatorViewer
  }
}
