// src/annotations/annotationStore.js
// ---------------------------------------------------------------------------
// The annotation ENGINE STATE: the list of annotations, the selected one and
// the active tool, plus the safe ways to change them. No UI in here, so this
// same store will power the headless API for developers who build their own
// interface.
//
// IMMUTABLE UPDATES: we never edit the list in place; every change creates a
// NEW array. That is what lets Vue (and the parent's v-model) notice changes
// cheaply, and it makes undo/redo simple (see src/core/history.js).
// ---------------------------------------------------------------------------
import { ref, shallowRef, computed } from 'vue'
import { createAnnotation, sanitizeList, cloneAnnotation, patchAnnotation, PLACELESS_TYPES } from './annotationModel.js'
import { TOOLS, DEFAULT_TOOL } from '../tools.js'

/** Key used to share the annotation state with the page layers (provide/inject). */
export const ANNOTATIONS_KEY = Symbol('pdfpv-annotations')

/**
 * @param {unknown[]} [initial] - Annotations to start with (cleaned automatically).
 */
/**
 * Annotations grouped by page: Map { pageNumber -> [annotation, ...] }. Only what is drawn on
 * the page: a page comment has no place on it.
 * @param {object[]} list
 */
export function groupByPage(list) {
  const map = new Map()
  for (const annotation of list) {
    if (PLACELESS_TYPES.includes(annotation.type)) continue
    const onPage = map.get(annotation.pageNumber)
    if (onPage) onPage.push(annotation)
    else map.set(annotation.pageNumber, [annotation])
  }
  return map
}

export function useAnnotationStore(initial = []) {
  // shallowRef: we only track the array being REPLACED, not every field inside
  // every annotation (that would be wasted work).
  const annotations = shallowRef(sanitizeList(initial))

  // Annotations grouped by page (see groupByPage): each page layer reads only its own entry
  // instead of filtering the full list.
  const annotationsByPage = computed(() => groupByPage(annotations.value))

  // ----- Selection (one annotation at a time) -----
  const selectedId = ref(null)

  /** The selected annotation object, or null. */
  const selectedAnnotation = computed(
    () => annotations.value.find((annotation) => annotation.id === selectedId.value) ?? null,
  )

  /**
   * Select an annotation by id, or pass null to clear the selection.
   * @returns {boolean} false if no annotation has that id.
   */
  function selectAnnotation(id) {
    if (id === null || id === undefined) {
      selectedId.value = null
      return true
    }
    if (!annotations.value.some((annotation) => annotation.id === id)) return false
    selectedId.value = id
    return true
  }

  /**
   * After the list changed: forget the selection if that annotation is gone.
   * The store does NOT call this by itself after delete/clear/set: the owner
   * (src/core/createPdfAnnotator.js) calls it after announcing the deletion, so
   * listeners hear "annotation-deleted" first and "annotation-selected: null" second.
   */
  function dropStaleSelection() {
    if (selectedId.value !== null && !annotations.value.some((annotation) => annotation.id === selectedId.value)) {
      selectedId.value = null
    }
  }

  // ----- Tools -----
  const activeTool = ref(DEFAULT_TOOL)

  /**
   * The annotation type the active tool draws ('rectangle'...), or null when
   * the active tool does not draw (like "select").
   */
  const drawingType = computed(() => TOOLS.find((tool) => tool.id === activeTool.value)?.annotationType ?? null)

  /**
   * Activate a tool. Unknown or not-yet-available tools are refused.
   * @returns {boolean} true if the tool is now active.
   */
  function setTool(toolId) {
    const tool = TOOLS.find((t) => t.id === toolId)
    if (!tool?.available) return false
    activeTool.value = toolId
    if (tool.annotationType) selectedId.value = null // drawing tools start from a clean slate
    return true
  }

  // ----- Changing annotations -----

  /**
   * Add an annotation. Missing fields get defaults.
   * @returns {object|null} The stored annotation, or null if the input was
   *          invalid or its id already exists.
   */
  function addAnnotation(input) {
    const annotation = createAnnotation(input)
    if (!annotation) return null
    if (annotations.value.some((existing) => existing.id === annotation.id)) return null
    annotations.value = [...annotations.value, annotation]
    return annotation
  }

  /**
   * Put an annotation back at a position in the list (undo of a delete, redo
   * of a create). The position keeps the drawing order: later ones are drawn on top.
   * @returns {object|null} The stored annotation, or null if invalid or the id exists.
   */
  function insertAnnotation(input, index) {
    const annotation = createAnnotation(input)
    if (!annotation) return null
    if (annotations.value.some((existing) => existing.id === annotation.id)) return null
    const next = [...annotations.value]
    const at = Math.min(Math.max(Number.isInteger(index) ? index : next.length, 0), next.length)
    next.splice(at, 0, annotation)
    annotations.value = next
    return annotation
  }

  /** @returns {boolean} true if an annotation with this id existed and was removed. */
  function deleteAnnotation(id) {
    if (!annotations.value.some((annotation) => annotation.id === id)) return false
    annotations.value = annotations.value.filter((annotation) => annotation.id !== id)
    return true
  }

  /**
   * Change an annotation (see patchAnnotation in annotationModel.js for the rules).
   * @returns {object|null} The updated annotation, or null if the id is unknown
   *          or the change would make it invalid.
   */
  function updateAnnotation(id, patch) {
    const index = annotations.value.findIndex((annotation) => annotation.id === id)
    if (index < 0) return null
    const updated = patchAnnotation(annotations.value[index], patch)
    if (!updated) return null
    const next = [...annotations.value]
    next[index] = updated
    annotations.value = next
    return updated
  }

  /**
   * Put a complete annotation in place of the one with this id (used after a
   * before-update hook decided the final version). `schemaVersion`, `id`,
   * `type`, `pageNumber` and `createdAt` always stay those of the stored annotation.
   * @returns {object|null} The stored result, or null if the id is unknown or the candidate is invalid.
   */
  function replaceAnnotation(id, candidate) {
    const index = annotations.value.findIndex((annotation) => annotation.id === id)
    if (index < 0) return null
    const current = annotations.value[index]
    const replacement = createAnnotation({
      ...candidate,
      schemaVersion: current.schemaVersion,
      id: current.id,
      type: current.type,
      pageNumber: current.pageNumber,
      createdAt: current.createdAt,
    })
    if (!replacement) return null
    const next = [...annotations.value]
    next[index] = replacement
    annotations.value = next
    return replacement
  }

  /**
   * Remove several annotations in ONE change of the list.
   * @returns {string[]} The ids that existed and were removed (in list order).
   */
  function deleteAnnotations(ids) {
    const wanted = new Set(ids)
    const removed = annotations.value.filter((annotation) => wanted.has(annotation.id)).map((annotation) => annotation.id)
    if (removed.length) annotations.value = annotations.value.filter((annotation) => !wanted.has(annotation.id))
    return removed
  }

  /** Remove every annotation. */
  function clearAnnotations() {
    if (annotations.value.length) annotations.value = []
  }

  /** Replace everything with a new list (used when the parent changes v-model). */
  function setAnnotations(list) {
    annotations.value = sanitizeList(list)
  }

  /**
   * A plain-JSON copy of all annotations, safe to send to a server.
   * DEEP copies are returned (including geometry, appearance, custom...), so
   * outside code can never change our internal data by accident.
   */
  function exportAnnotations() {
    return annotations.value.map(cloneAnnotation)
  }

  return {
    annotations,
    annotationsByPage,
    selectedId,
    selectedAnnotation,
    selectAnnotation,
    dropStaleSelection,
    activeTool,
    drawingType,
    setTool,
    addAnnotation,
    insertAnnotation,
    deleteAnnotation,
    updateAnnotation,
    replaceAnnotation,
    deleteAnnotations,
    clearAnnotations,
    setAnnotations,
    exportAnnotations,
  }
}