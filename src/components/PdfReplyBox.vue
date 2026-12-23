<!--
  src/components/PdfReplyBox.vue
  The field for writing a reply (or changing one) in <PdfComments>.

  A new reply: one line that grows as you type, with a round send button in it.
  Changing one (cancellable): the field, then Cancel and Save under it.

    Enter          send            Shift+Enter   new line
    Esc            cancel (an edit) or empty the field (a new reply)
-->
<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import PdfIcon from './PdfIcon.vue'

const props = defineProps({
  text: { type: String, default: '' },
  placeholder: { type: String, default: 'Reply…' },
  // The name of the field, for screen readers.
  label: { type: String, default: 'Reply' },
  // The text of the send button (its tooltip, for a new reply).
  action: { type: String, default: 'Reply' },
  // Show Cancel and Save buttons (changing a reply).
  cancellable: { type: Boolean, default: false },
  // Take the focus when shown.
  autofocus: { type: Boolean, default: false },
})

const emit = defineEmits(['save', 'cancel'])

const value = ref(props.text)
const fieldRef = ref(null)
const canSave = computed(() => value.value.trim() !== '' && value.value.trim() !== props.text.trim())

/** As tall as its text, up to the max-height in the CSS (then it scrolls). */
function fit() {
  const field = fieldRef.value
  if (!field) return
  field.style.height = 'auto'
  field.style.height = `${field.scrollHeight + 2}px` // + the borders
}
watch(value, () => nextTick(fit))

function save() {
  if (!canSave.value) return
  emit('save', value.value)
  if (!props.cancellable) value.value = '' // a new reply: ready for the next one
}

function onKeydown(event) {
  if (event.key === 'Escape') {
    event.stopPropagation() // do not also deselect the annotation
    event.preventDefault()
    if (props.cancellable) emit('cancel')
    else value.value = ''
  } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    save()
  }
}

/** Put the cursor at the end of the field. */
function focus() {
  const field = fieldRef.value
  if (!field) return
  field.focus({ preventScroll: true })
  field.setSelectionRange(field.value.length, field.value.length)
}

onMounted(() => {
  fit()
  if (props.autofocus) focus()
})

defineExpose({ focus })
</script>

<template>
  <div class="pdfpv-replybox" :class="{ 'is-editing': cancellable, 'has-text': canSave }" @keydown="onKeydown">
    <textarea
      ref="fieldRef"
      v-model="value"
      class="pdfpv-replybox__field"
      rows="1"
      :placeholder="placeholder"
      :aria-label="label"
      data-reply-field
    />
    <button
      v-if="!cancellable"
      type="button"
      class="pdfpv-replybox__send"
      :title="`${action} (Enter)`"
      :aria-label="action"
      data-reply-action="save"
      :disabled="!canSave"
      @click="save"
    >
      <PdfIcon name="send" :size="15" />
    </button>
    <div v-else class="pdfpv-replybox__actions">
      <button type="button" class="pdfpv-replybox__btn" data-reply-action="cancel" @click="emit('cancel')">Cancel</button>
      <button
        type="button"
        class="pdfpv-replybox__btn pdfpv-replybox__btn--primary"
        data-reply-action="save"
        :disabled="!canSave"
        @click="save"
      >
        {{ action }}
      </button>
    </div>
  </div>
</template>
