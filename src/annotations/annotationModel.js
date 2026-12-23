// src/annotations/annotationModel.js
// ---------------------------------------------------------------------------
// WHAT AN ANNOTATION IS. One consistent shape, always plain JSON, so
// developers can save it straight into their own database.
//
//   {
//     schemaVersion: 2                      format version of this object (see "Versions" below)
//     id:         'ann_...'                 unique id
//     type:       'rectangle'               what it is (see ANNOTATION_TYPES)
//     pageNumber: 1                         1-based page it sits on
//
//     geometry:   { x, y, width, height }   WHERE: a box, as fractions of the page (0 to 1)
//     appearance: { strokeColor, ... }      LOOK: colors, thickness, opacity
//     content:    { ... }                   WHAT IT SAYS (only text and highlight, see below)
//
//     author:     { id, name } | null       who made it (from the viewer's `user` prop)
//     createdAt:  '2026-11-09T17:09:38Z'    ISO 8601 dates (JavaScript can parse them)
//     updatedAt:  '2026-11-09T17:09:38Z'
//     readOnly:   false                     true = the USER cannot move/resize/edit/delete it
//     custom:     {}                        the developer's own data; we store it, never touch it
//
//     replies:    [{ id, author, text,      the conversation about it (see "Replies" below)
//                    createdAt, updatedAt }]
//     resolved:   { by, at } | null         who marked the conversation done, and when
//   }
//
// Rules of the model:
//   - Fields are grouped by purpose: geometry (where), appearance (look),
//     content (what it says), author/dates (who/when). Nothing is repeated.
//   - Every type has a bounding box (x, y, width, height), so selecting, moving
//     and resizing work the same way for all of them.
//   - Type-specific data is added ONLY where the type needs it:
//
//     type        geometry extra                  content                 appearance
//     ----------  ------------------------------  ----------------------  -----------------------------------
//     rectangle   -                               -                       stroke + fill
//     ellipse     -                               -                       stroke + fill
//     arrow       points [start, end]             -                       stroke + startStyle / endStyle
//     freehand    points [{x,y}, ...]             -                       stroke
//     highlight   rects  [{x,y,width,height}...]  { quote }               fill (drawn with "multiply")
//     underline   rects  (one per line, like      { quote }               line color (a line under each rect)
//     strikeout     a highlight)                  { quote }               line color (a line through each rect)
//     replace     rects  (like a strikeout)       { quote, text }         line + tag color (old words, new words)
//     insert      a spot ON a line of text:       { text, before, after } caret + tag color (before / after: the
//                 { x, y, width: 0, height }                              words around it, so it can be found again)
//     text        -                               { text, autoSize }      text color, font, optional box
//     comment     a POINT: { x, y, width: 0,      { text }  (the note)    the pin color
//                 height: 0 } (the pin's tip)
//
//     For arrow / freehand / highlight / underline / strikeout the box is
//     DERIVED from points / rects. The last three are "text marks": made from
//     selected text (the Select text tool), never moved or resized.
//     replace / insert are "text edits": they belong to the words too, so they
//     are not moved or resized either; their new text can be edited.
//     comment: a pin drawn at a constant screen size, so its box is a point
//     (zero size); it is moved, never resized. Its content.text is the first
//     note of a conversation; the answers are in `replies`.
//     text: fontSize is in PDF POINTS, so text grows with zoom like the page.
//     autoSize true = the box grows with the text (made by a click);
//     false = fixed width, the text wraps (made by dragging, or resized).
//     rotation (text marks and text edits only, in geometry): 90, 180 or 270 when
//     the words are turned clockwise on the page; left out for normal text.
//     An insertion in sideways text has a width (the line height) and no height.
//   - No library internals leak into the data (no PDF.js objects): the JSON
//     stays valid even if we change how things are drawn.
//
// Replies: ANY annotation can have a conversation. `replies` is a list of
// { id, author: { id, name } | null, text, createdAt, updatedAt }, oldest first;
// `resolved` is { by: author | null, at: date } once someone marked it done.
// It is all in the annotation's JSON: the library still sends nothing anywhere.
//
// Versions: every annotation carries `schemaVersion` (SCHEMA_VERSION). When
// a future release changes the shape, SCHEMA_VERSION goes up and a step is
// added to MIGRATIONS, so annotations saved by older releases are upgraded
// automatically when they are loaded. Data WITHOUT a version is version 0
// (saved before versions existed). Data from a NEWER release is refused with
// a warning instead of being shown wrongly.
//
// Everything that enters the library from outside (API, v-model, saved JSON)
// passes through createAnnotation(), so the rest of the code can trust the data.
// ---------------------------------------------------------------------------
import { createId } from '../utils/id.js'
import { clamp } from '../utils/clamp.js'
import { isColor } from '../utils/color.js'
import { normalizeRotation } from './textDirection.js'
import { normalizeBounds, normalizePoints, boundsOfPoints, unionBounds, fitGeometryToBounds } from './geometry.js'

/** Annotation types that exist today. */
export const ANNOTATION_TYPES = ['rectangle', 'ellipse', 'arrow', 'freehand', 'highlight', 'underline', 'strikeout', 'replace', 'insert', 'text', 'comment', 'page-comment']

/**
 * Types that belong to a page but have no place on it: `geometry` is null, nothing is drawn.
 * A page comment is typed in the comments panel ("Comment on page 3").
 */
export const PLACELESS_TYPES = ['page-comment']

/** Types whose own text (content.text) opens their conversation: the pin's note, the page comment. */
const SELF_COMMENT_TYPES = ['comment', 'page-comment']

/** Marks made on selected text: one rect per line + the quoted words. */
export const TEXT_MARK_TYPES = ['highlight', 'underline', 'strikeout']

/** Corrections of the PDF's words: "put this instead" and "add this here". */
export const TEXT_EDIT_TYPES = ['replace', 'insert']

/** Types whose content.text is typed in the small note box (new, or with Edit). */
export const NOTE_TYPES = ['comment', ...TEXT_EDIT_TYPES]

/** Tools that work on the PDF's words only: the marks and edits, plus Select text (which asks which one). */
export const TEXT_TOOL_TYPES = ['text-select', ...TEXT_MARK_TYPES, ...TEXT_EDIT_TYPES]

/** Human-readable names (annotations panel, tooltips). */
export const ANNOTATION_LABELS = {
  rectangle: 'Rectangle',
  ellipse: 'Ellipse',
  arrow: 'Arrow',
  freehand: 'Freehand',
  highlight: 'Highlight',
  underline: 'Underline',
  strikeout: 'Strikeout',
  replace: 'Replacement',
  insert: 'Insertion',
  text: 'Text',
  comment: 'Comment',
  'page-comment': 'Page comment',
}

/** Icon (see PdfIcon.vue) used for each type in the annotations panel. */
export const ANNOTATION_ICONS = {
  rectangle: 'square',
  ellipse: 'circle',
  arrow: 'arrow',
  freehand: 'pen',
  highlight: 'highlighter',
  underline: 'underline',
  strikeout: 'strikeout',
  replace: 'text-replace',
  insert: 'text-insert',
  text: 'text',
  comment: 'message',
  'page-comment': 'file-text',
}

/** Allowed values of the "choice" appearance keys. */
export const FONT_FAMILIES = ['sans', 'serif', 'mono']
export const TEXT_ALIGNS = ['left', 'center', 'right']
export const LINE_END_STYLES = ['none', 'arrow']

// ---------------------------------------------------------------------------
// Appearance
// ---------------------------------------------------------------------------

/** The proofing red used by every drawing tool. */
const PROOF_RED = '#e11d48'

/**
 * Default look per type. Only keys listed here are kept for that type.
 *   fillColor / strokeColor: null means "none" (allowed where the default is null,
 *                            and always for fillColor).
 *   opacity: applies to the whole annotation.
 */
const APPEARANCE_DEFAULTS = {
  rectangle: { strokeColor: PROOF_RED, strokeWidth: 2, fillColor: PROOF_RED, fillOpacity: 0.08, opacity: 1 },
  ellipse: { strokeColor: PROOF_RED, strokeWidth: 2, fillColor: PROOF_RED, fillOpacity: 0.08, opacity: 1 },
  arrow: { strokeColor: PROOF_RED, strokeWidth: 2, opacity: 1, startStyle: 'none', endStyle: 'arrow' },
  freehand: { strokeColor: PROOF_RED, strokeWidth: 3, opacity: 1 },
  highlight: { fillColor: '#facc15', fillOpacity: 0.45, opacity: 1 },
  underline: { strokeColor: '#2563eb', opacity: 1 },
  strikeout: { strokeColor: PROOF_RED, opacity: 1 },
  replace: { strokeColor: PROOF_RED, opacity: 1 },
  insert: { strokeColor: '#2563eb', opacity: 1 },
  text: {
    textColor: '#000000',
    fontSize: 14, // PDF points
    fontFamily: 'sans',
    bold: false,
    italic: false,
    textAlign: 'left',
    fillColor: null, // background: none
    strokeColor: null, // border: none
    strokeWidth: 1,
    opacity: 1,
  },
  comment: { fillColor: '#f59e0b', opacity: 1 }, // the pin color (never none: it would be invisible)
  'page-comment': {}, // not drawn: no look
}
Object.values(APPEARANCE_DEFAULTS).forEach(Object.freeze)

/**
 * A fresh copy of the default appearance of a type.
 * @param {string} type
 */
export function defaultAppearance(type) {
  return { ...(APPEARANCE_DEFAULTS[type] ?? APPEARANCE_DEFAULTS.rectangle) }
}

/** Upper limits: more is a mistake, and would cover the page or freeze the browser. */
const MAX_SIZE = { strokeWidth: 100, fontSize: 1000 }

/** Check ONE appearance value; return a safe value (the fallback if it is unusable). */
function sanitizeAppearanceValue(key, value, fallback) {
  // null = "none": always allowed for fills, and for keys whose default is none.
  if (value === null && (key === 'fillColor' || fallback === null)) return null
  if (value === undefined || value === null) return fallback

  switch (key) {
    case 'strokeColor':
    case 'fillColor':
    case 'textColor':
      return isColor(value) ? value : fallback // never url(...) and the like: see utils/color.js
    case 'strokeWidth':
    case 'fontSize': {
      const number = Number(value)
      return Number.isFinite(number) && number > 0 ? Math.min(number, MAX_SIZE[key]) : fallback
    }
    case 'fillOpacity':
    case 'opacity': {
      const number = Number(value)
      return Number.isFinite(number) ? clamp(number, 0, 1) : fallback
    }
    case 'bold':
    case 'italic':
      return typeof value === 'boolean' ? value : fallback
    case 'fontFamily':
      return FONT_FAMILIES.includes(value) ? value : fallback
    case 'textAlign':
      return TEXT_ALIGNS.includes(value) ? value : fallback
    case 'startStyle':
    case 'endStyle':
      return LINE_END_STYLES.includes(value) ? value : fallback
    default:
      return fallback
  }
}

/**
 * A complete, valid appearance of a type from any input: unknown keys are
 * dropped, bad values replaced by the defaults. (Used for tool styles.)
 * @param {string} type
 * @param {object} [input]
 */
export function resolveAppearance(type, input) {
  return buildAppearance(type, input)
}

/**
 * Build a complete appearance: every known key present, unknown keys dropped.
 * (Developers who need extra data use `custom`, not `appearance`.)
 */
function buildAppearance(type, input) {
  const defaults = defaultAppearance(type)
  const given = isPlainObject(input) ? input : {}
  const appearance = {}
  for (const key of Object.keys(defaults)) {
    appearance[key] = sanitizeAppearanceValue(key, given[key], defaults[key])
  }
  if (type === 'comment' && appearance.fillColor === null) appearance.fillColor = defaults.fillColor
  return appearance
}

// ---------------------------------------------------------------------------
// Geometry and content per type
// ---------------------------------------------------------------------------

/**
 * Build the geometry of a type from input, or null when unusable.
 * `source` is the `geometry` object of the input.
 */
function buildGeometry(type, source) {
  switch (type) {
    case 'arrow': {
      const points = normalizePoints(source.points, 2)
      if (!points) return null
      const ends = [points[0], points[points.length - 1]] // an arrow has exactly two points
      if (ends[0].x === ends[1].x && ends[0].y === ends[1].y) return null // zero length
      return { ...boundsOfPoints(ends), points: ends }
    }
    case 'freehand': {
      const points = normalizePoints(source.points, 2)
      if (!points) return null
      const box = boundsOfPoints(points)
      if (box.width === 0 && box.height === 0) return null // a dot that went nowhere
      return { ...box, points }
    }
    case 'highlight':
    case 'underline':
    case 'strikeout':
    case 'replace': {
      if (!Array.isArray(source.rects) || !source.rects.length) return null
      const rects = source.rects.map(normalizeBounds)
      if (!rects.every(Boolean)) return null
      return { ...unionBounds(rects), rects, ...rotationOf(source) }
    }
    case 'insert': {
      // A spot between two letters: no width, as tall as its line of text (the caret's size follows it).
      const [x, y] = [source.x, source.y].map(Number)
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null
      const rotation = rotationOf(source)
      const isSideways = rotation.rotation === 90 || rotation.rotation === 270 // then the line height is a width
      const given = Number(isSideways ? source.width : source.height)
      const size = clamp(Number.isFinite(given) && given > 0 ? given : DEFAULT_LINE_HEIGHT, 0, 1)
      const [width, height] = isSideways ? [size, 0] : [0, size]
      return {
        x: round6(clamp(x, 0, 1 - width)),
        y: round6(clamp(y, 0, 1 - height)),
        width: round6(width),
        height: round6(height),
        ...rotation,
      }
    }
    case 'comment': {
      // A point (the pin's tip), kept as a zero-size box so moving works like for every type.
      const [x, y] = [source.x, source.y].map(Number)
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null
      return { x: round6(clamp(x, 0, 1)), y: round6(clamp(y, 0, 1)), width: 0, height: 0 }
    }
    default:
      return normalizeBounds(source) // rectangle, ellipse, text
  }
}

/** Text marks and edits on turned text: { rotation: 90 | 180 | 270 }; nothing for normal text. */
function rotationOf(source) {
  const rotation = normalizeRotation(source.rotation)
  return rotation ? { rotation } : {}
}

/** Line height of an insertion given without one: about a 12 pt line on a Letter / A4 page. */
const DEFAULT_LINE_HEIGHT = 0.015

const round6 = (value) => Math.round(value * 1e6) / 1e6

/** Build the content of a type (undefined for types without content). */
function buildContent(type, input) {
  const given = isPlainObject(input) ? input : {}
  if (type === 'text') {
    return { text: typeof given.text === 'string' ? given.text : '', autoSize: given.autoSize !== false }
  }
  if (TEXT_MARK_TYPES.includes(type)) {
    return { quote: typeof given.quote === 'string' ? given.quote : '' }
  }
  const string = (key) => (typeof given[key] === 'string' ? given[key] : '')
  if (type === 'replace') return { quote: string('quote'), text: string('text') }
  if (type === 'insert') return { text: string('text'), before: string('before'), after: string('after') }
  if (SELF_COMMENT_TYPES.includes(type)) return { text: string('text') }
  return undefined
}

// ---------------------------------------------------------------------------
// Small validators
// ---------------------------------------------------------------------------

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** An ISO date string, or the fallback (default: now). */
function isoDate(value, fallback = new Date().toISOString()) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : fallback
}

/** { id, name } or null. A number id is converted to text. */
function buildAuthor(input) {
  if (!isPlainObject(input)) return null
  const id = input.id === undefined || input.id === null ? '' : String(input.id)
  if (!id) return null
  return { id, name: typeof input.name === 'string' ? input.name : '' }
}

/**
 * The list of replies: broken items (no text) and repeated ids are dropped,
 * a missing id or date is filled in. Oldest first, as given.
 */
function buildReplies(input) {
  if (!Array.isArray(input)) return []
  const seen = new Set()
  const replies = []
  for (const item of input) {
    const reply = buildReply(item)
    if (reply && !seen.has(reply.id)) {
      seen.add(reply.id)
      replies.push(reply)
    }
  }
  return replies
}

/** One reply, or null when it has no text. */
export function buildReply(input) {
  if (!isPlainObject(input) || typeof input.text !== 'string' || !input.text.trim()) return null
  const createdAt = isoDate(input.createdAt)
  return {
    id: typeof input.id === 'string' && input.id ? input.id : createId(),
    author: buildAuthor(input.author),
    text: input.text,
    createdAt,
    updatedAt: isoDate(input.updatedAt, createdAt),
  }
}

/** { by, at } or null. `true` means "resolved, by nobody known, now". */
function buildResolved(input) {
  if (input === true) return { by: null, at: new Date().toISOString() }
  if (!isPlainObject(input)) return null
  return { by: buildAuthor(input.by), at: isoDate(input.at) }
}

/** A deep, JSON-safe copy (so outside code can never change our internal data). */
function cloneJson(value, fallback) {
  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    return fallback // circular or otherwise not JSON
  }
}

/**
 * Deep copy of an annotation, for exports and anything handed to outside code.
 * @param {object} annotation
 */
export function cloneAnnotation(annotation) {
  return cloneJson(annotation, annotation)
}

// ---------------------------------------------------------------------------
// Versions and upgrades
// ---------------------------------------------------------------------------

/**
 * The format version this release writes (as `schemaVersion` on every annotation).
 * Raise it ONLY together with a new step in MIGRATIONS.
 */
export const SCHEMA_VERSION = 2

/**
 * Upgrade steps: MIGRATIONS[n] turns version n into version n + 1.
 * Each step gets a plain object and returns a new one (never edits its input).
 */
const MIGRATIONS = {
  /**
   * 0 -> 1. Version 0 = saved before versions existed. Two shapes exist:
   *   - the first, FLAT format: { x, y, width, height, color, strokeWidth }
   *   - the geometry / appearance format (the same as version 1, minus the number)
   * Flat values move into `geometry` / `appearance`; values already given
   * in `appearance` win over the old top-level `color` / `strokeWidth`.
   */
  0: (input) => {
    const { x, y, width, height, color, strokeWidth, ...rest } = input
    const appearance = {}
    if (typeof color === 'string' && color) {
      appearance.strokeColor = color
      appearance.fillColor = color
    }
    if (strokeWidth !== undefined) appearance.strokeWidth = strokeWidth
    return {
      ...rest,
      geometry: isPlainObject(input.geometry) ? input.geometry : { x, y, width, height },
      appearance: { ...appearance, ...(isPlainObject(input.appearance) ? input.appearance : {}) },
      schemaVersion: 1,
    }
  },

  /**
   * 1 -> 2. `replies` and `resolved` were added. Old annotations get none
   * (createAnnotation fills in [] and null); any given are kept, so data
   * written by hand without a version keeps its replies.
   */
  1: (input) => ({ ...input, schemaVersion: 2 }),
}

// Each kind of warning is logged once, not once per annotation of a big list.
const warned = new Set()
function warnOnce(key, message) {
  if (warned.has(key)) return
  warned.add(key)
  console.warn(`[vue-pdf-annotator] ${message}`)
}

/**
 * Bring saved data up to the current format, one step at a time.
 * @param {object} input
 * @returns {object|null} Data in the current format, or null when it cannot be read
 *          (a version newer than this release, or an invalid version value).
 */
export function upgradeAnnotation(input) {
  if (!isPlainObject(input)) return null
  const given = input.schemaVersion
  let version = given === undefined || given === null ? 0 : given

  if (!Number.isInteger(version) || version < 0) {
    warnOnce(`invalid:${String(given)}`, `An annotation has an invalid schemaVersion (${JSON.stringify(given)}); it is ignored.`)
    return null
  }
  if (version > SCHEMA_VERSION) {
    warnOnce(
      `newer:${version}`,
      `An annotation was saved with schemaVersion ${version}, but this release of vue-pdf-annotator reads up to ` +
        `version ${SCHEMA_VERSION}. It is ignored (not shown, not changed): update vue-pdf-annotator to load it.`,
    )
    return null
  }

  let data = input
  while (version < SCHEMA_VERSION) {
    data = MIGRATIONS[version](data)
    version++
  }
  return data
}

// ---------------------------------------------------------------------------
// Creating annotations
// ---------------------------------------------------------------------------

/**
 * Build a complete, valid annotation from partial input.
 * Missing fields get defaults; broken input returns null (never throws).
 *
 * Older saved data is UPGRADED first (see upgradeAnnotation), so annotations
 * saved by earlier releases keep loading. The result always carries the
 * current `schemaVersion`.
 *
 * @param {object} input - At least { type, pageNumber, geometry }. See the table at the top.
 * @returns {object|null} A full annotation, or null when the input is unusable.
 */
export function createAnnotation(input) {
  const data = upgradeAnnotation(input)
  if (!data) return null
  if (!ANNOTATION_TYPES.includes(data.type)) return null

  const pageNumber = Number(data.pageNumber)
  if (!Number.isInteger(pageNumber) || pageNumber < 1) return null

  let geometry = null // a page comment: whatever was given, it has no place
  if (!PLACELESS_TYPES.includes(data.type)) {
    if (!isPlainObject(data.geometry)) return null
    geometry = buildGeometry(data.type, data.geometry)
    if (!geometry) return null
  }

  const createdAt = isoDate(data.createdAt)
  const content = buildContent(data.type, data.content)

  return {
    schemaVersion: SCHEMA_VERSION,
    id: typeof data.id === 'string' && data.id ? data.id : createId(),
    type: data.type,
    pageNumber,
    geometry,
    appearance: buildAppearance(data.type, isPlainObject(data.appearance) ? data.appearance : {}),
    ...(content ? { content } : {}),
    author: buildAuthor(data.author),
    createdAt,
    updatedAt: isoDate(data.updatedAt, createdAt),
    readOnly: data.readOnly === true,
    custom: isPlainObject(data.custom) ? cloneJson(data.custom, {}) : {},
    replies: buildReplies(data.replies),
    resolved: buildResolved(data.resolved),
  }
}

/**
 * Clean a whole list: invalid items and duplicate ids are dropped.
 * Used for data coming from outside (initial value, v-model).
 *
 * @param {unknown} list
 * @returns {object[]}
 */
export function sanitizeList(list) {
  if (!Array.isArray(list)) return []
  const seenIds = new Set()
  const clean = []
  for (const item of list) {
    const annotation = createAnnotation(item)
    if (annotation && !seenIds.has(annotation.id)) {
      seenIds.add(annotation.id)
      clean.push(annotation)
    }
  }
  return clean
}

/**
 * Build the UPDATED version of an annotation from a partial change (a "patch").
 * The original is never modified; a new object is returned.
 *
 *   patchAnnotation(a, { geometry: { x: 0.3 } })            // move left edge only
 *   patchAnnotation(a, { appearance: { strokeColor: 'blue' } })
 *   patchAnnotation(a, { content: { text: 'Fix this' } })   // text annotations
 *   patchAnnotation(a, { readOnly: true, custom: { ok: 1 } })
 *
 * - `geometry`, `appearance` and `content` are MERGED with the existing values.
 * - For arrow / freehand / highlight, changing only the box (x, y, width,
 *   height) moves and scales their points / rects along with it.
 * - `author`, `readOnly`, `custom`, `replies` and `resolved` are REPLACED when present in the patch.
 * - `id`, `type`, `pageNumber` and `createdAt` can NOT be changed.
 * - `updatedAt` is set to now.
 * - The result is validated like any new annotation; a patch that would make
 *   it invalid (for example a zero-size box) returns null.
 *
 * @param {object} existing - A complete annotation.
 * @param {object} patch - The fields to change.
 * @returns {object|null}
 */
export function patchAnnotation(existing, patch) {
  if (!isPlainObject(existing) || !isPlainObject(patch)) return null

  const geometryPatch = isPlainObject(patch.geometry) ? patch.geometry : {}
  let geometry = { ...existing.geometry, ...geometryPatch }
  const hasShapes = Array.isArray(existing.geometry?.points) || Array.isArray(existing.geometry?.rects)
  const changesShapes = 'points' in geometryPatch || 'rects' in geometryPatch
  const changesBox = ['x', 'y', 'width', 'height'].some((key) => key in geometryPatch)
  if (hasShapes && changesBox && !changesShapes) {
    geometry = fitGeometryToBounds(existing.geometry, {
      x: Number(geometry.x),
      y: Number(geometry.y),
      width: Number(geometry.width),
      height: Number(geometry.height),
    })
  }

  return createAnnotation({
    ...existing,
    geometry,
    appearance: { ...existing.appearance, ...(isPlainObject(patch.appearance) ? patch.appearance : {}) },
    content: { ...existing.content, ...(isPlainObject(patch.content) ? patch.content : {}) },
    author: 'author' in patch ? patch.author : existing.author,
    readOnly: 'readOnly' in patch ? patch.readOnly : existing.readOnly,
    custom: 'custom' in patch ? patch.custom : existing.custom,
    replies: 'replies' in patch ? patch.replies : existing.replies,
    resolved: 'resolved' in patch ? patch.resolved : existing.resolved,
    updatedAt: new Date().toISOString(),
  })
}

// ---------------------------------------------------------------------------
// Behaviour rules per type
// ---------------------------------------------------------------------------

/**
 * Can the user drag this annotation to a new place? Text marks (highlight,
 * underline, strikeout) and text edits (replace, insert) belong to the text
 * under them: selected and deleted, never moved.
 */
export const isMovable = ({ type }) => !TEXT_MARK_TYPES.includes(type) && !TEXT_EDIT_TYPES.includes(type) && !PLACELESS_TYPES.includes(type)

/**
 * Which resize handles an annotation offers:
 *   'box'    8 handles around the box (rectangle, ellipse, freehand)
 *   'sides'  left + right only: text width (its height follows the text)
 *   'ends'   one handle on each end (arrow)
 *   'none'   (text marks, text edits, comment)
 */
export function resizeMode(annotation) {
  switch (annotation.type) {
    case 'arrow':
      return 'ends'
    case 'text':
      return 'sides'
    case 'highlight':
    case 'underline':
    case 'strikeout':
    case 'replace':
    case 'insert':
    case 'comment':
    case 'page-comment':
      return 'none'
    default:
      return 'box'
  }
}

// ---------------------------------------------------------------------------
// Read-only rules
// ---------------------------------------------------------------------------

/**
 * Can the USER not change this annotation (move, resize, recolor, edit text, delete)?
 * It is locked when the whole viewer is read-only OR the annotation itself is.
 *
 * NOTE: this only stops the user's actions in the interface. Code calls such as
 * deleteAnnotation(id) still work: the developer decides when to unlock.
 * It is NOT security; a server must also check its own rules.
 *
 * @param {{ readOnly?: boolean }} annotation
 * @param {boolean} [viewerReadOnly] - The viewer's `readOnly` prop.
 */
/**
 * Is it shown in the Comments panel? Comment pins and page comments always are
 * (their text starts a conversation); any other annotation once it has a reply.
 */
export const isConversation = (annotation) => SELF_COMMENT_TYPES.includes(annotation?.type) || annotation?.replies?.length > 0

/**
 * The comment that starts its conversation, or null. A comment pin's note and a
 * page comment's text are their own opening comment (so null here); on any other
 * annotation it is the first reply: what was typed with Comment in its menu.
 */
export const openingComment = (annotation) =>
  annotation && !SELF_COMMENT_TYPES.includes(annotation.type) && annotation.replies?.length ? annotation.replies[0] : null

/** The answers in its conversation: the replies after the opening comment (on a pin: all of them). */
export const answerCount = (annotation) => (annotation?.replies?.length ?? 0) - (openingComment(annotation) ? 1 : 0)

export function isAnnotationLocked(annotation, viewerReadOnly = false) {
  return viewerReadOnly || annotation?.readOnly === true
}
