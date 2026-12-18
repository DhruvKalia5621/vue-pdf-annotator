<!--
  src/components/PdfCommentPin.vue
  A comment on the page: a small speech-bubble pin whose bottom-left corner
  (its tip) is the annotation's point. It has the same size at every zoom
  (PIN_SIZE), like a map marker. Hovering shows the note.
-->
<script setup>
import { computed } from 'vue'
import PdfIcon from './PdfIcon.vue'
import { PIN_SIZE } from '../constants.js'
import { contrastColor } from '../utils/contrast.js'

const props = defineProps({
  annotation: { type: Object, required: true },
  selected: { type: Boolean, default: false },
  // An unsaved pin (its note is being typed).
  draft: { type: Boolean, default: false },
})

const color = computed(() => props.annotation.appearance?.fillColor ?? '#f59e0b')

const iconColor = computed(() => contrastColor(color.value))

const style = computed(() => ({
  left: `${props.annotation.geometry.x * 100}%`,
  top: `${props.annotation.geometry.y * 100}%`,
  width: `${PIN_SIZE}px`,
  height: `${PIN_SIZE}px`,
  opacity: props.annotation.appearance?.opacity ?? 1,
  '--pdfpv-pin-color': color.value,
  '--pdfpv-pin-icon': iconColor.value,
}))

const note = computed(() => props.annotation.content?.text ?? '')
</script>

<template>
  <div
    class="pdfpv-pin"
    :class="{ 'is-selected': selected, 'is-draft': draft }"
    :style="style"
    :title="note || undefined"
    role="img"
    :aria-label="note ? `Comment: ${note}` : 'Comment'"
  >
    <PdfIcon name="message" :size="15" />
  </div>
</template>
