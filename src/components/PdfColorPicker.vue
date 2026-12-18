<!--
  src/components/PdfColorPicker.vue
  A color button for the style bar: shows the current color; a click opens a
  small panel with the palette, "none" (when allowed) and a custom color.

    <PdfColorPicker :model-value="color" :colors="palette" label="Line" @update:model-value="..." />

  Picking reports ONE value (the custom color field reports when its dialog
  closes, not on every move), so each pick is one change and one undo step.
-->
<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  // A CSS color, or null = none.
  modelValue: { type: String, default: null },
  colors: { type: Array, required: true },
  // Short name, also used for the accessible labels: 'Line', 'Fill'...
  label: { type: String, required: true },
  // Offer "none" (no fill, no border).
  allowNone: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

const open = ref(false)
const rootRef = ref(null)
const panelRef = ref(null)
/** Open the panel upward when there is no room below (e.g. a menu near the bottom of the pages). */
const openUp = ref(false)
const buttonRef = ref(null)

const isHex6 = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
/** <input type="color"> only accepts #rrggbb. */
const customValue = computed(() => (isHex6(props.modelValue) ? props.modelValue : '#000000'))
const same = (a, b) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase()

/** Closing removes the focused option: give focus back to the swatch, so keys (Ctrl+Z...) still reach the viewer. */
function closePanel() {
  const hadFocus = panelRef.value?.contains(document.activeElement)
  open.value = false
  if (hadFocus) buttonRef.value?.focus({ preventScroll: true })
}

function pick(value) {
  closePanel()
  if (!same(value, props.modelValue)) emit('update:modelValue', value) // picking the current one changes nothing
}

// Close on a click outside or Escape (listeners only while open).
function onPointerDown(event) {
  if (!rootRef.value?.contains(event.target)) open.value = false
}
function onKeydown(event) {
  if (event.key === 'Escape') {
    event.stopPropagation() // do not also deselect the annotation
    closePanel()
  }
}
watch(open, async (isOpen) => {
  if (isOpen) document.addEventListener('pointerdown', onPointerDown, true)
  else document.removeEventListener('pointerdown', onPointerDown, true)
  if (!isOpen) return
  openUp.value = false
  await nextTick()
  const panel = panelRef.value?.getBoundingClientRect()
  const button = rootRef.value?.getBoundingClientRect()
  if (!panel || !button) return
  // The area it must stay in: the pages block or the viewer, and the window.
  const box = rootRef.value.closest('.pdfpv-pages, .pdfpv, .pdfpv-root')?.getBoundingClientRect()
  const bottom = Math.min(box?.bottom ?? window.innerHeight, window.innerHeight)
  const top = Math.max(box?.top ?? 0, 0)
  openUp.value = panel.bottom > bottom && button.top - panel.height - 6 >= top
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown, true))
watch(() => props.disabled, (disabled) => disabled && (open.value = false))
</script>

<template>
  <div ref="rootRef" class="pdfpv-color" @keydown="onKeydown">
    <button
      ref="buttonRef"
      type="button"
      class="pdfpv-color__button"
      :title="`${label} color`"
      :aria-label="`${label} color: ${modelValue ?? 'none'}`"
      :aria-expanded="open"
      :disabled="disabled"
      :data-style-control="label.toLowerCase()"
      @click="open = !open"
    >
      <span class="pdfpv-swatch" :class="{ 'is-none': modelValue === null }" :style="{ background: modelValue ?? undefined }" />
      <span class="pdfpv-color__label">{{ label }}</span>
    </button>

    <div v-if="open" ref="panelRef" class="pdfpv-color__panel" :class="{ 'is-up': openUp }" role="dialog" :aria-label="`${label} color`">
      <button
        v-for="color in colors"
        :key="color"
        type="button"
        class="pdfpv-color__option"
        :class="{ 'is-current': same(color, modelValue) }"
        :title="color"
        :aria-label="color"
        :aria-pressed="same(color, modelValue)"
        :data-color="color"
        @click="pick(color)"
      >
        <span class="pdfpv-swatch" :style="{ background: color }" />
      </button>
      <button
        v-if="allowNone"
        type="button"
        class="pdfpv-color__option"
        :class="{ 'is-current': modelValue === null }"
        title="None"
        aria-label="None"
        :aria-pressed="modelValue === null"
        data-color="none"
        @click="pick(null)"
      >
        <span class="pdfpv-swatch is-none" />
      </button>
      <label class="pdfpv-color__custom" title="Custom color">
        <input type="color" :value="customValue" aria-label="Custom color" @change="pick($event.target.value)" />
        <span>Custom</span>
      </label>
    </div>
  </div>
</template>
