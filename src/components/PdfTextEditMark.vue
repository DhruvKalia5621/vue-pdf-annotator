<!--
  src/components/PdfTextEditMark.vue
  The HTML part of a text edit (replace / insert) on the page:

    replace:  a tag with the new words above the old ones
              (the line through the old words is SVG: PdfAnnotationShape)
    insert:   a caret under the line, and a tag with the new words below it
              (so it never covers the tag of a replacement right next to it)

  Everything here follows the height of the text line, so it zooms with the
  page, and turns with the text (geometry.rotation). Long text is cut with "..." in the tag; hovering it, the selection menu
  and the annotation list show more.
-->
<script setup>
import { computed } from 'vue'
import { contrastColor } from '../utils/contrast.js'
import { startCorner } from '../annotations/textDirection.js'

const props = defineProps({
  // { type: 'replace' | 'insert', geometry, appearance, content }
  annotation: { type: Object, required: true },
  // The page size on screen in CSS pixels.
  pageWidth: { type: Number, required: true },
  pageHeight: { type: Number, required: true },
  selected: { type: Boolean, default: false },
  // Not saved yet (its text is being typed, or the user may still choose).
  draft: { type: Boolean, default: false },
})

/** The smallest readable tag text, in screen pixels (when zoomed far out). */
const MIN_FONT_PX = 9

const isInsert = computed(() => props.annotation.type === 'insert')
/** The line of text it belongs to: the caret's, or the first struck line. */
const line = computed(() => (isInsert.value ? props.annotation.geometry : props.annotation.geometry.rects[0]))
const rotation = computed(() => props.annotation.geometry.rotation ?? 0)
const isSideways = computed(() => rotation.value % 180 === 90)
const text = computed(() => props.annotation.content?.text ?? '')

const style = computed(() => {
  const { strokeColor, opacity } = props.annotation.appearance
  const lineHeight = isSideways.value ? line.value.width * props.pageWidth : line.value.height * props.pageHeight
  const corner = startCorner(line.value, rotation.value)
  return {
    left: `${corner.x * 100}%`,
    top: `${corner.y * 100}%`,
    height: `${lineHeight}px`,
    transform: rotation.value ? `rotate(${rotation.value}deg)` : undefined,
    opacity: opacity ?? 1,
    '--pdfpv-edit-line': `${lineHeight}px`,
    '--pdfpv-edit-font': `${Math.max(MIN_FONT_PX, lineHeight * 0.72)}px`,
    '--pdfpv-edit-color': strokeColor,
    '--pdfpv-edit-text': contrastColor(strokeColor),
  }
})

// Near the edge the text runs to, the tag grows the other way, so it stays on the page.
const growsLeft = computed(() => {
  const { x, y } = startCorner(line.value, rotation.value)
  return { 0: x, 90: y, 180: 1 - x, 270: 1 - y }[rotation.value] > 0.65
})

const title = computed(() => (text.value ? `${isInsert.value ? 'Insert' : 'Replace with'}: ${text.value}` : undefined))
</script>

<template>
  <div
    class="pdfpv-edit"
    :class="{ 'is-selected': selected, 'is-draft': draft, 'is-left': growsLeft, 'is-insert': isInsert }"
    :style="style"
    :title="title"
    role="img"
    :aria-label="title"
  >
    <svg v-if="isInsert" class="pdfpv-edit__caret" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M5 0L10 10H7.4L5 4.8L2.6 10H0Z" fill="currentColor" />
    </svg>
    <span v-if="text" class="pdfpv-edit__tag">{{ text }}</span>
  </div>
</template>
