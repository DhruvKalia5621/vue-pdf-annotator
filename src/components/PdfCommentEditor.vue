<!--
  src/components/PdfCommentEditor.vue
  The small box for typing a comment's note, or the new words of a text edit
  (replace / insert). <PdfPages> places it next to the pin or the words (like
  the selection menu) and decides what saving means.

    Enter          save            Shift+Enter   new line
    Esc            cancel          a click outside: <PdfPages> saves (or drops an empty new one)
-->
<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({
  text: { type: String, default: '' },
  // The name of the box, for screen readers.
  label: { type: String, default: 'Comment' },
  // Optional line above the field ('Replace "colour" with:').
  heading: { type: String, default: '' },
  placeholder: { type: String, default: 'Add a comment…' },
})

const emit = defineEmits(['save', 'cancel'])

const value = ref(props.text)
const fieldRef = ref(null)
const canSave = computed(() => value.value.trim() !== '')

function save() {
  if (canSave.value) emit('save', value.value)
}

function onKeydown(event) {
  if (event.key === 'Escape') {
    event.stopPropagation() // do not also deselect
    event.preventDefault()
    emit('cancel')
  } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    save()
  }
}

onMounted(() => {
  const field = fieldRef.value
  if (!field) return
  field.focus({ preventScroll: true })
  field.setSelectionRange(field.value.length, field.value.length) // cursor at the end
})

defineExpose({
  /** The text typed so far (a click outside saves it). */
  getText: () => value.value,
})
</script>

<template>
  <div class="pdfpv-note" role="dialog" :aria-label="label" @keydown="onKeydown">
    <p v-if="heading" class="pdfpv-note__heading" :title="heading">{{ heading }}</p>
    <textarea
      ref="fieldRef"
      v-model="value"
      class="pdfpv-note__field"
      rows="3"
      :placeholder="placeholder"
      :aria-label="heading || label"
      data-note-field
    />
    <div class="pdfpv-note__actions">
      <span class="pdfpv-note__hint">Enter to save</span>
      <button type="button" class="pdfpv-note__btn" data-note-action="cancel" @click="emit('cancel')">Cancel</button>
      <button
        type="button"
        class="pdfpv-note__btn pdfpv-note__btn--primary"
        data-note-action="save"
        :disabled="!canSave"
        @click="save"
      >
        Save
      </button>
    </div>
  </div>
</template>
