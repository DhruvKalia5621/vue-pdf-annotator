<!--
  src/components/PdfTextBox.vue
  ONE text annotation, as HTML positioned over the page (SVG text cannot wrap).

  Two modes:
    view     shows the text (plain text, never HTML: safe for any content)
    editing  an editable field; it reports the result ONCE, when editing ends

  Sizes:
    - Position is in page fractions (left/top in %), like every annotation.
    - fontSize is in PDF points, multiplied by the page `scale`, so the text
      grows and shrinks with zoom exactly like the page underneath.
    - autoSize: the box is as wide as its longest line (but never past the
      right edge of the page, where it wraps). Otherwise the width is fixed.
    - The height always follows the text.

  Editing ends on: click outside (blur), Escape, or Ctrl/Cmd + Enter.
  Enter alone adds a new line.
-->
<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  // { geometry, appearance, content: { text, autoSize } } (a saved annotation or a new draft)
  annotation: { type: Object, required: true },
  // Page zoom (1 = 100%), to turn PDF points into screen pixels.
  scale: { type: Number, required: true },
  editing: { type: Boolean, default: false },
})

const emit = defineEmits([
  // Editing ended: { text, size: { width, height } } with size in page fractions.
  'commit',
  // Not editing, and the look changed (font, size, border...): the box now has
  // this size { width, height } (page fractions), so the stored one can follow.
  'fit',
])

const FONT_STACKS = {
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
}

const rootRef = ref(null)
const editorRef = ref(null)

const boxStyle = computed(() => {
  const { x, y, width } = props.annotation.geometry
  const a = props.annotation.appearance
  const autoSize = props.annotation.content?.autoSize !== false
  return {
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    width: autoSize ? 'max-content' : `${width * 100}%`,
    maxWidth: `${(1 - x) * 100}%`, // never past the right edge of the page
    fontSize: `${a.fontSize * props.scale}px`,
    fontFamily: FONT_STACKS[a.fontFamily] ?? FONT_STACKS.sans,
    fontWeight: a.bold ? 700 : 400,
    fontStyle: a.italic ? 'italic' : 'normal',
    textAlign: a.textAlign,
    color: a.textColor,
    background: a.fillColor ?? 'transparent',
    border: a.strokeColor ? `${a.strokeWidth}px solid ${a.strokeColor}` : undefined,
    opacity: a.opacity,
  }
})

// ----- Editing -----

/** Does this browser support contenteditable="plaintext-only" (no HTML pasted in)? */
const PLAINTEXT_ONLY = (() => {
  try {
    const probe = document.createElement('div')
    probe.contentEditable = 'plaintext-only'
    return probe.contentEditable === 'plaintext-only'
  } catch {
    return false
  }
})()

let finished = false

/** The box size in page fractions (the layer around it is exactly one page). */
function measure() {
  const element = rootRef.value
  const page = element?.offsetParent
  if (!element || !page?.clientWidth || !page?.clientHeight) return { width: 0, height: 0 }
  return { width: element.offsetWidth / page.clientWidth, height: element.offsetHeight / page.clientHeight }
}

/** End editing and report the result exactly once. */
function finish() {
  if (finished || !props.editing) return
  finished = true
  const text = (editorRef.value?.innerText ?? '').replace(/\s+$/, '') // trailing blank lines / spaces
  emit('commit', { text, size: measure() })
}

function onKeydown(event) {
  if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
    event.preventDefault()
    event.stopPropagation() // the viewer's own Escape ("deselect") must not also run
    editorRef.value?.blur() // -> finish()
  }
}

/** Browsers without plaintext-only: paste as plain text, never HTML. */
function onPaste(event) {
  if (PLAINTEXT_ONLY) return
  event.preventDefault()
  const text = event.clipboardData?.getData('text/plain') ?? ''
  document.execCommand('insertText', false, text)
}

/** Editing begins (on creation, or again later on the same box): fill and focus the field. */
function startEditing() {
  if (!props.editing || !editorRef.value) return
  finished = false
  const editor = editorRef.value
  editor.textContent = props.annotation.content?.text ?? '' // set once; Vue does not manage it
  editor.focus({ preventScroll: true })
  // Caret at the end of the existing text.
  const range = document.createRange()
  range.selectNodeContents(editor)
  range.collapse(false)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
}

onMounted(startEditing)

// ----- The look changed while NOT editing (style bar, undo, code) -----
// Text boxes size themselves to their text, but the stored box (used for
// selecting) is only measured when editing ends. Report the new size so the
// stored box follows. Only on CHANGES: opening saved data never rewrites it.
const SIZE_KEYS = ['fontSize', 'fontFamily', 'bold', 'italic', 'strokeColor', 'strokeWidth']
watch(
  () => SIZE_KEYS.map((key) => props.annotation.appearance[key]).join('|'),
  () => {
    if (props.editing) return
    const size = measure()
    if (size.width > 0 && size.height > 0) emit('fit', size)
  },
  { flush: 'post' },
)
// flush 'post': the editable field exists in the DOM only after Vue re-rendered.
watch(() => props.editing, (editing) => editing && startEditing(), { flush: 'post' })

// Removed while still editing (page scrolled away in a paged layout...): keep the text.
onBeforeUnmount(finish)
</script>

<template>
  <div
    ref="rootRef"
    class="pdfpv-text"
    :class="{ 'is-editing': editing, 'is-empty': !editing && !annotation.content?.text }"
    :style="boxStyle"
  >
    <div
      v-if="editing"
      ref="editorRef"
      class="pdfpv-text__editor"
      :contenteditable="PLAINTEXT_ONLY ? 'plaintext-only' : 'true'"
      role="textbox"
      aria-multiline="true"
      aria-label="Annotation text"
      spellcheck="true"
      @keydown="onKeydown"
      @paste="onPaste"
      @blur="finish"
    />
    <template v-else>{{ annotation.content?.text }}</template>
  </div>
</template>
