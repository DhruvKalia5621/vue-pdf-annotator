<!--
  src/components/PdfPasswordPrompt.vue
  The box that asks for the password of a protected PDF. <PdfPages> shows it
  while the instance waits (state.passwordPrompt) and gives it what to call.

    Enter / Open   submit(password)     a wrong one: shown again with "incorrect"
    Esc / Cancel   cancel()             the PDF stays closed

  The password lives only in the field: it is cleared after each try.
-->
<script>
// Module level (shared by every prompt), so each one gets its own ids.
let idCounter = 0
</script>

<script setup>
import { onMounted, ref } from 'vue'
import PdfIcon from './PdfIcon.vue'

const props = defineProps({
  // The last password was wrong.
  incorrect: { type: Boolean, default: false },
  submit: { type: Function, required: true },
  cancel: { type: Function, required: true },
})

const value = ref('')
// Unique ids (several viewers may ask at once). Vue 3.4 has no useId().
const uid = `pdfpv-password-${++idCounter}`
const fieldRef = ref(null)

function open() {
  if (!value.value) return
  const password = value.value
  value.value = '' // never kept around
  props.submit(password)
}

function onKeydown(event) {
  if (event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  props.cancel()
}

onMounted(() => fieldRef.value?.focus({ preventScroll: true }))
</script>

<template>
  <form
    class="pdfpv-password"
    role="dialog"
    :aria-labelledby="`${uid}-title`"
    data-password-prompt
    @submit.prevent="open"
    @keydown="onKeydown"
  >
    <span class="pdfpv-password__icon" aria-hidden="true"><PdfIcon name="lock" :size="20" /></span>
    <h2 :id="`${uid}-title`" class="pdfpv-password__title">This PDF is protected</h2>
    <p class="pdfpv-password__text">Enter the password to open it.</p>
    <input
      ref="fieldRef"
      v-model="value"
      class="pdfpv-password__field"
      :class="{ 'is-incorrect': incorrect }"
      type="password"
      autocomplete="off"
      placeholder="Password"
      aria-label="Password"
      :aria-invalid="incorrect"
      :aria-describedby="incorrect ? `${uid}-error` : undefined"
      data-password-field
    />
    <p v-if="incorrect" :id="`${uid}-error`" class="pdfpv-password__error" role="alert" data-password-error>
      Incorrect password. Try again.
    </p>
    <div class="pdfpv-password__actions">
      <button type="button" class="pdfpv-password__btn" data-password-action="cancel" @click="cancel()">Cancel</button>
      <button type="submit" class="pdfpv-password__btn pdfpv-password__btn--primary" data-password-action="open" :disabled="!value">
        Open
      </button>
    </div>
  </form>
</template>
