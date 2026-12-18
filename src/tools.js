// src/tools.js
// ---------------------------------------------------------------------------
// The list of annotation tools shown in the toolbar.
//
// This is DATA, not UI: the toolbar simply loops over it. To enable a tool
// when its drawing code is finished, flip `available` to true: no other UI
// change is needed. (A tool that is not available is shown disabled, so we
// never pretend something works when it does not.)
// ---------------------------------------------------------------------------

/**
 * @typedef {object} ToolDefinition
 * @property {string}  id        - Unique name, used by `setTool(id)` and the `tools` option.
 * @property {string}  label     - Text for tooltips and screen readers.
 * @property {string}  icon      - Icon name (see PdfIcon.vue).
 * @property {boolean} available - true when the tool really works.
 * @property {string}  [annotationType] - For drawing tools: the annotation type it creates
 *                                      ('text-select': text marks, chosen after selecting).
 * @property {boolean} [toolbar]    - false: only for code (setTool), not shown in the toolbar.
 */

/** @type {ToolDefinition[]} */
export const TOOLS = [
  { id: 'select', label: 'Select', icon: 'cursor', available: true },
  { id: 'rectangle', label: 'Rectangle', icon: 'square', available: true, annotationType: 'rectangle' },
  { id: 'ellipse', label: 'Ellipse', icon: 'circle', available: true, annotationType: 'ellipse' },
  { id: 'arrow', label: 'Arrow', icon: 'arrow', available: true, annotationType: 'arrow' },
  { id: 'freehand', label: 'Freehand', icon: 'pen', available: true, annotationType: 'freehand' },
  // Select words, then choose Highlight / Underline / Strikeout / Replace; or click between words: Insert text.
  { id: 'text-select', label: 'Select text', icon: 'text-select', available: true, annotationType: 'text-select' },
  // Mark the selected words at once (no menu). For code only: setTool('highlight' | 'underline' | 'strikeout').
  { id: 'highlight', label: 'Highlight text', icon: 'highlighter', available: true, annotationType: 'highlight', toolbar: false },
  { id: 'underline', label: 'Underline text', icon: 'underline', available: true, annotationType: 'underline', toolbar: false },
  { id: 'strikeout', label: 'Strikeout text', icon: 'strikeout', available: true, annotationType: 'strikeout', toolbar: false },
  // Correct the PDF's words: select words and type the new ones / click between words and type.
  // (Select text offers both too.) For code only: setTool('replace' | 'insert').
  { id: 'replace', label: 'Replace text', icon: 'text-replace', available: true, annotationType: 'replace', toolbar: false },
  { id: 'insert', label: 'Insert text', icon: 'text-insert', available: true, annotationType: 'insert', toolbar: false },
  { id: 'text', label: 'Text', icon: 'text', available: true, annotationType: 'text' },
  { id: 'comment', label: 'Comment', icon: 'message', available: true, annotationType: 'comment' },
]

/** The tool that is active when the viewer opens. */
export const DEFAULT_TOOL = 'select'
