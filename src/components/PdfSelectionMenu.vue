<!--
  src/components/PdfSelectionMenu.vue
  The BUILT-IN content of the floating menu next to the selected annotation.
  <PdfPages> places it; developers can replace it with the #selection-menu or
  #selection-popover slots.

    main view:   [● Color] [🗑 Delete]        (or "🔒 Locked")
                 a comment shows its note above (a replacement / insertion its words):
                 [✎ Edit] [● Color] [🗑 Delete]
                 and [💬 Comment] (no conversation yet: a box on the page) or [↩ Reply 2]
                 (the number: the answers, not the opening comment)
    Color  ->    panel:  ‹ Color
                         swatches + custom color
                         the few most-used controls for this type
                         (QUICK_CONTROLS: stroke, fill, opacity, strength, size)
    Back / Esc / a click outside -> the main view again

  Every change goes through the same path as the rest of the interface (lock
  rules, hooks, ONE undo step each). Sliders show the change live while you
  drag (preview(): nothing saved, no events) and save once, on release.
-->
<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import PdfIcon from './PdfIcon.vue'
import { ANNOTATION_LABELS, NOTE_TYPES, answerCount } from '../annotations/annotationModel.js'
import {
  QUICK_CONTROLS,
  MAIN_COLOR_KEY,
  mainColorPatch,
  STROKE_RANGE,
  OPACITY_RANGE,
  HIGHLIGHT_STRENGTHS,
  FONT_SIZES,
  stepFontSize,
  percent,
} from '../annotations/styleControls.js'

const props = defineProps({
  annotation: { type: Object, required: true },
  locked: { type: Boolean, default: false },
  colors: { type: Array, required: true },
  update: { type: Function, required: true },
  remove: { type: Function, required: true },
  // Show an appearance patch on the page without saving it; null to stop.
  preview: { type: Function, default: () => {} },
  // Comments, replacements, insertions: open the box for editing the text.
  editNote: { type: Function, default: () => {} },
  // The user may comment / answer: show the Comment (no replies yet) or Reply button.
  canReply: { type: Boolean, default: false },
  // Reply: the comments panel (or the box on the page). Comment: the box on the page.
  reply: { type: Function, default: () => {} },
  comment: { type: Function, default: () => {} },
})

const isComment = computed(() => props.annotation.type === 'comment')
// No conversation yet: the button says Comment (a pin's note already starts one).
const startsConversation = computed(() => !isComment.value && !props.annotation.replies?.length)
const hasNote = computed(() => NOTE_TYPES.includes(props.annotation.type))
const noteText = computed(() => {
  const { type, content } = props.annotation
  return type === 'replace' && content.text ? `“${content.quote}” → “${content.text}”` : (content?.text ?? '')
})
const noteTitle = computed(() => (isComment.value && props.annotation.author?.name) || ANNOTATION_LABELS[props.annotation.type])

const view = ref('main') // 'main' | 'panel'
const rootRef = ref(null)
const colorButtonRef = ref(null)
const backButtonRef = ref(null)

const look = computed(() => props.annotation.appearance)
const controls = computed(() => QUICK_CONTROLS[props.annotation.type] ?? [])
const has = (control) => controls.value.includes(control)

// ---------------------------------------------------------------------------
// Live values while a slider / the custom color is being dragged
// ---------------------------------------------------------------------------
/** The patch being previewed, or null. */
const live = ref(null)
const shown = (key) => (live.value && key in live.value ? live.value[key] : look.value[key])

const color = computed(() => shown(MAIN_COLOR_KEY[props.annotation.type]) ?? null)
const same = (a, b) => (a ?? '').toString().toLowerCase() === (b ?? '').toString().toLowerCase()

function slide(patch) {
  live.value = patch
  props.preview(patch)
}

let commitToken = 0
/** Save a change: one undo step. The preview stays until it is saved (an async hook may wait). */
function commit(patch) {
  live.value = null
  const changed = Object.keys(patch).some((key) => !same(patch[key], look.value[key]))
  if (!changed) {
    props.preview(null)
    return
  }
  const token = ++commitToken
  Promise.resolve(props.update({ appearance: patch }))
    .catch(() => {}) // refused by a hook: the instance reports it through its events
    .finally(() => {
      if (token === commitToken && !live.value) props.preview(null)
    })
}

const isHex6 = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const customValue = computed(() => (isHex6(color.value) ? color.value : '#000000'))

const setColor = (value) => commit(mainColorPatch(props.annotation, value))
const slideColor = (value) => slide(mainColorPatch(props.annotation, value))

// The fill of rectangles and ellipses: on = the line color, off = none.
const hasFill = computed(() => look.value.fillColor !== null && look.value.fillColor !== undefined)
const toggleFill = () => commit({ fillColor: hasFill.value ? null : look.value.strokeColor })

const fontSize = computed(() => look.value.fontSize)
const canGrow = computed(() => fontSize.value < FONT_SIZES.at(-1))
const canShrink = computed(() => fontSize.value > FONT_SIZES[0])
const stepSize = (direction) => commit({ fontSize: stepFontSize(fontSize.value, direction) })

const widthLabel = computed(() => `${Math.round(shown('strokeWidth') * 10) / 10}px`)

// ---------------------------------------------------------------------------
// Opening and closing the panel
// ---------------------------------------------------------------------------
async function openPanel() {
  view.value = 'panel'
  await nextTick()
  backButtonRef.value?.focus({ preventScroll: true })
}

/** Back to the main view. `focus`: give focus to the Color button (keyboard users). */
async function closePanel(focus = true) {
  if (view.value !== 'panel') return
  if (live.value) {
    live.value = null
    props.preview(null)
  }
  view.value = 'main'
  if (!focus) return
  await nextTick()
  colorButtonRef.value?.focus({ preventScroll: true })
}

function onPanelKeydown(event) {
  if (event.key === 'Escape') {
    event.stopPropagation() // back to the menu; do not also deselect
    event.preventDefault()
    closePanel()
  }
}

function onOutsidePointerDown(event) {
  if (!rootRef.value?.contains(event.target)) closePanel(false)
}
watch(view, (current) => {
  if (current === 'panel') document.addEventListener('pointerdown', onOutsidePointerDown, true)
  else document.removeEventListener('pointerdown', onOutsidePointerDown, true)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutsidePointerDown, true))

// Another annotation, or it became locked: start from the main view again.
watch(
  () => `${props.annotation.id}|${props.locked}`, // a string: changes only when one of them does
  () => {
    live.value = null
    view.value = 'main'
  },
)
</script>

<template>
  <div
    ref="rootRef"
    class="pdfpv-selmenu__content"
    :class="{ 'is-panel': view === 'panel' && !locked, 'is-note': hasNote && (view === 'main' || locked) }"
  >
    <div v-if="hasNote && (view === 'main' || locked)" class="pdfpv-selmenu__note" data-note>
      <b>{{ noteTitle }}</b>
      <p :class="{ 'is-empty': !noteText }">{{ noteText || (isComment ? 'No note' : 'No text') }}</p>
    </div>

    <div v-if="locked" class="pdfpv-selmenu__row">
      <span class="pdfpv-selmenu__locked"><PdfIcon name="lock" :size="14" /> Locked</span>
    </div>

    <div v-else-if="view === 'main'" class="pdfpv-selmenu__row">
      <button v-if="hasNote" type="button" class="pdfpv-selmenu__btn" data-menu-action="edit" @click="editNote()">
        <PdfIcon name="pen" :size="15" />
        <span>Edit</span>
      </button>
      <button
        ref="colorButtonRef"
        type="button"
        class="pdfpv-selmenu__btn"
        data-style-control="color"
        aria-haspopup="dialog"
        :aria-label="`Color and style: ${color ?? 'none'}`"
        @click="openPanel"
      >
        <span class="pdfpv-swatch" :class="{ 'is-none': color === null }" :style="{ background: color ?? undefined }" />
        <span>Color</span>
      </button>
      <button v-if="canReply && startsConversation" type="button" class="pdfpv-selmenu__btn" data-menu-action="comment" @click="comment()">
        <PdfIcon name="message" :size="15" />
        <span>Comment</span>
      </button>
      <button v-else-if="canReply" type="button" class="pdfpv-selmenu__btn" data-menu-action="reply" @click="reply()">
        <PdfIcon name="reply" :size="15" />
        <span>Reply</span>
        <span v-if="answerCount(annotation)" class="pdfpv-selmenu__count">{{ answerCount(annotation) }}</span>
      </button>
      <button type="button" class="pdfpv-selmenu__btn" data-menu-action="delete" @click="remove()">
        <PdfIcon name="trash" :size="16" />
        <span>Delete</span>
      </button>
    </div>

    <div v-else class="pdfpv-selpanel" role="dialog" aria-label="Color and style" @keydown="onPanelKeydown">
      <div class="pdfpv-selpanel__head">
        <button
          ref="backButtonRef"
          type="button"
          class="pdfpv-selpanel__back"
          aria-label="Back"
          title="Back"
          data-menu-action="back"
          @click="closePanel()"
        >
          <PdfIcon name="chevron-left" :size="16" />
        </button>
        <span class="pdfpv-selpanel__title">Color</span>
      </div>

      <!-- Colors -->
      <div class="pdfpv-selpanel__swatches" role="group" aria-label="Color">
        <button
          v-for="option in colors"
          :key="option"
          type="button"
          class="pdfpv-selpanel__swatch"
          :class="{ 'is-current': same(option, color) }"
          :title="option"
          :aria-label="option"
          :aria-pressed="same(option, color)"
          :data-color="option"
          @click="setColor(option)"
        >
          <span class="pdfpv-swatch" :style="{ background: option }" />
        </button>
        <label class="pdfpv-selpanel__swatch pdfpv-selpanel__custom" title="Custom color">
          <input
            type="color"
            :value="customValue"
            aria-label="Custom color"
            data-color="custom"
            @input="slideColor($event.target.value)"
            @change="setColor($event.target.value)"
          />
        </label>
      </div>

      <div v-if="controls.length" class="pdfpv-selpanel__sep" />

      <!-- Line width -->
      <label v-if="has('strokeWidth')" class="pdfpv-selpanel__row">
        <span class="pdfpv-selpanel__label">Stroke <b data-value="strokeWidth">{{ widthLabel }}</b></span>
        <input
          type="range"
          class="pdfpv-selpanel__range"
          :min="STROKE_RANGE.min"
          :max="STROKE_RANGE.max"
          :step="STROKE_RANGE.step"
          :value="shown('strokeWidth')"
          data-style-control="stroke"
          @input="slide({ strokeWidth: Number($event.target.value) })"
          @change="commit({ strokeWidth: Number($event.target.value) })"
        />
      </label>

      <!-- Fill on / off -->
      <div v-if="has('fill')" class="pdfpv-selpanel__row pdfpv-selpanel__row--inline">
        <span class="pdfpv-selpanel__label">Fill</span>
        <button
          type="button"
          class="pdfpv-selpanel__switch"
          role="switch"
          :aria-checked="hasFill"
          aria-label="Fill"
          data-style-control="fill"
          @click="toggleFill"
        >
          <span />
        </button>
      </div>

      <!-- Highlight strength -->
      <div v-if="has('strength')" class="pdfpv-selpanel__row">
        <span class="pdfpv-selpanel__label">Strength</span>
        <div class="pdfpv-selpanel__segments" role="group" aria-label="Strength">
          <button
            v-for="option in HIGHLIGHT_STRENGTHS"
            :key="option.value"
            type="button"
            :aria-pressed="look.fillOpacity === option.value"
            :data-strength="option.label.toLowerCase()"
            @click="commit({ fillOpacity: option.value })"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <!-- Font size -->
      <div v-if="has('fontSize')" class="pdfpv-selpanel__row pdfpv-selpanel__row--inline">
        <span class="pdfpv-selpanel__label">Size</span>
        <div class="pdfpv-selpanel__stepper">
          <button type="button" aria-label="Smaller text" data-font-step="-1" :disabled="!canShrink" @click="stepSize(-1)">
            <PdfIcon name="minus" :size="14" />
          </button>
          <b data-value="fontSize">{{ fontSize }}</b>
          <button type="button" aria-label="Larger text" data-font-step="1" :disabled="!canGrow" @click="stepSize(1)">
            <PdfIcon name="plus" :size="14" />
          </button>
        </div>
      </div>

      <!-- Opacity -->
      <label v-if="has('opacity')" class="pdfpv-selpanel__row">
        <span class="pdfpv-selpanel__label">Opacity <b data-value="opacity">{{ percent(shown('opacity')) }}</b></span>
        <input
          type="range"
          class="pdfpv-selpanel__range"
          :min="OPACITY_RANGE.min"
          :max="OPACITY_RANGE.max"
          :step="OPACITY_RANGE.step"
          :value="shown('opacity')"
          data-style-control="opacity"
          @input="slide({ opacity: Number($event.target.value) })"
          @change="commit({ opacity: Number($event.target.value) })"
        />
      </label>
    </div>
  </div>
</template>
