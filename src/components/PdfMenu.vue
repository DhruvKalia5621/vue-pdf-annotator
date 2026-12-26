<!--
  src/components/PdfMenu.vue
  A small drop-down choice: a button that shows the current value, and a list
  that opens under it. Used by the toolbar for the zoom and the page layout,
  so they look like the rest of the viewer (the browser's own <select> does not).

    <PdfMenu :options="[{ value: 'fit-width', label: 'Fit width' }]" :value="zoom" label="Zoom level" @select="setZoom" />

  Keyboard, like a <select>:
    on the button   Enter, Space, Arrow down / up    open the list
    in the list     Arrow keys, Home, End            move
                    Enter or Space                   choose
                    Esc                              close (back to the button)
                    Tab                              close
  A click outside closes it.

  Slots (the caret and the tick stay):
    #button="{ option }"               what the button shows of the current option
    #option="{ option, selected }"     an option in the list
-->
<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import PdfIcon from './PdfIcon.vue'

const props = defineProps({
  // [{ value, label, icon? }]
  options: { type: Array, required: true },
  value: { type: [String, Number], default: null },
  // The name of the choice, for screen readers and the tooltip ("Zoom level").
  label: { type: String, required: true },
  disabled: { type: Boolean, default: false },
  // Show only the current option's icon on the button (the label stays in the list).
  iconOnly: { type: Boolean, default: false },
  // Which edge the list lines up with: 'start' (left) or 'end' (right).
  align: { type: String, default: 'start' },
})

const emit = defineEmits(['select'])

const open = ref(false)
const active = ref(0) // the option the keyboard is on
const rootRef = ref(null)
const buttonRef = ref(null)
const listRef = ref(null)
const id = `pdfpv-menu-${Math.random().toString(36).slice(2, 9)}`

const current = computed(() => props.options.find((option) => String(option.value) === String(props.value)) ?? null)
const selectedIndex = computed(() => Math.max(0, props.options.indexOf(current.value)))

function onOutside(event) {
  if (!rootRef.value?.contains(event.target)) close(false)
}

async function show() {
  if (props.disabled || open.value) return
  open.value = true
  active.value = selectedIndex.value
  document.addEventListener('pointerdown', onOutside, true)
  await nextTick()
  focusActive()
}

function close(backToButton = true) {
  if (!open.value) return
  open.value = false
  document.removeEventListener('pointerdown', onOutside, true)
  if (backToButton) buttonRef.value?.focus()
}
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true))

function focusActive() {
  listRef.value?.querySelectorAll('[role="option"]')[active.value]?.focus()
}

function choose(option) {
  close()
  if (String(option.value) !== String(props.value)) emit('select', option.value)
}

function onButtonKeydown(event) {
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
    event.preventDefault()
    show()
  }
}

function onListKeydown(event) {
  const last = props.options.length - 1
  const moves = { ArrowDown: active.value + 1, ArrowUp: active.value - 1, Home: 0, End: last }
  if (event.key in moves) {
    event.preventDefault()
    active.value = Math.min(last, Math.max(0, moves[event.key]))
    focusActive()
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    choose(props.options[active.value])
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation() // do not also deselect an annotation
    close()
  } else if (event.key === 'Tab') {
    close(false)
  }
}
</script>

<template>
  <div ref="rootRef" class="pdfpv-menu" :class="{ 'is-open': open }">
    <button
      ref="buttonRef"
      type="button"
      class="pdfpv-menu__button"
      :class="{ 'is-icon': iconOnly }"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="open ? id : undefined"
      :aria-label="`${label}: ${current?.label ?? ''}`"
      :title="label"
      :disabled="disabled"
      @click="open ? close() : show()"
      @keydown="onButtonKeydown"
    >
      <slot name="button" :option="current">
        <PdfIcon v-if="current?.icon" :name="current.icon" :size="18" />
        <span v-if="!iconOnly" class="pdfpv-menu__value">{{ current?.label ?? '' }}</span>
      </slot>
      <PdfIcon name="chevron-down" :size="14" class="pdfpv-menu__caret" />
    </button>
    <ul
      v-if="open"
      :id="id"
      ref="listRef"
      class="pdfpv-menu__list"
      :class="`is-${align}`"
      role="listbox"
      :aria-label="label"
      @keydown="onListKeydown"
    >
      <li
        v-for="(option, index) in options"
        :key="option.value"
        class="pdfpv-menu__option"
        :class="{ 'is-selected': option === current, 'is-active': index === active }"
        role="option"
        tabindex="-1"
        :aria-selected="option === current"
        :data-value="option.value"
        @click="choose(option)"
        @pointermove="active = index"
      >
        <slot name="option" :option="option" :selected="option === current">
          <PdfIcon v-if="option.icon" :name="option.icon" :size="18" />
          <span>{{ option.label }}</span>
        </slot>
        <PdfIcon v-if="option === current" name="check" :size="15" class="pdfpv-menu__check" />
      </li>
    </ul>
  </div>
</template>
