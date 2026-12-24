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
    Color  ->    panel:  ‹ Color and style
                         [Line | Fill]  (more than one color: COLOR_PARTS)
                         swatches + custom color ("None" where it may be none)
                         everything the style bar has for this type
                         (QUICK_CONTROLS: stroke, fill strength, arrowheads,
                         strength, font, size, bold / italic, alignment,
                         border width, opacity)
    Back / Esc / a click outside -> the main view again

  One job each: in the full viewer the bar over the pages styles only what is
  drawn next, and this panel styles the selected annotation.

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
  COLOR_PARTS,
  MAIN_COLOR_KEY,
  mainColorPatch,
  sameColor,
  STROKE_RANGE,
  OPACITY_RANGE,
  FILL_OPACITY_RANGE,
  HIGHLIGHT_STRENGTHS,
  FONT_SIZES,
  FONTS,
  ALIGNS,
  BORDER_WIDTHS,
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

// Which color the swatches change: the line or the fill, the text, the background or the border.
const parts = computed(() => COLOR_PARTS[props.annotation.type] ?? [])
const partKey = ref(null) // null: the main color
const part = computed(() => parts.value.find((option) => option.key === partKey.value) ?? parts.value[0] ?? null)
const colorKey = computed(() => part.value?.key ?? MAIN_COLOR_KEY[props.annotation.type])

// ---------------------------------------------------------------------------
// Live values while a slider / the custom color is being dragged
// ---------------------------------------------------------------------------
/** The patch being previewed, or null. */
const live = ref(null)
const shown = (key) => (live.value && key in live.value ? live.value[key] : look.value[key])

/** The main color: the swatch on the Color button. */
const mainColor = computed(() => shown(MAIN_COLOR_KEY[props.annotation.type]) ?? null)
/** The color the swatches change (null: none). */
const color = computed(() => shown(colorKey.value) ?? null)
const same = (a, b) => (a ?? '').toString().toLowerCase() === (b ?? '').toString().toLowerCase()
/** A color that is not one of the swatches: the custom color button shows it. */
const customCurrent = computed(() => color.value !== null && !props.colors.some((option) => sameColor(option, color.value)))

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

/** The main color takes a fill of the same color along; the other colors change alone. */
const colorPatch = (value) =>
  colorKey.value === MAIN_COLOR_KEY[props.annotation.type] ? mainColorPatch(props.annotation, value) : { [colorKey.value]: value }
const setColor = (value) => commit(colorPatch(value))
const slideColor = (value) => slide(colorPatch(value))

const hasFill = computed(() => look.value.fillColor != null)
const hasBorder = computed(() => look.value.strokeColor != null)

const fontSize = computed(() => look.value.fontSize)
const canGrow = computed(() => fontSize.value < FONT_SIZES.at(-1))
const canShrink = computed(() => fontSize.value > FONT_SIZES[0])
const stepSize = (direction) => commit({ fontSize: stepFontSize(fontSize.value, direction) })

const widthLabel = computed(() => `${Math.round(shown('strokeWidth') * 10) / 10}px`)

// ---------------------------------------------------------------------------
// Opening and closing the panel
// ---------------------------------------------------------------------------
async function openPanel() {
  partKey.value = null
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
        :aria-label="`Color and style: ${mainColor ?? 'none'}`"
        @click="openPanel"
      >
        <span class="pdfpv-swatch" :class="{ 'is-none': mainColor === null }" :style="{ background: mainColor ?? undefined }" />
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
        <span class="pdfpv-selpanel__title">Color and style</span>
      </div>

      <!-- Which color: the line or the fill; the text, the background or the border -->
      <div
        v-if="parts.length"
        class="pdfpv-selpanel__segments pdfpv-selpanel__parts"
        :style="{ gridTemplateColumns: `repeat(${parts.length}, 1fr)` }"
        role="group"
        aria-label="Which color"
      >
        <button
          v-for="option in parts"
          :key="option.key"
          type="button"
          :aria-pressed="option.key === colorKey"
          :data-color-part="option.key"
          @click="partKey = option.key"
        >
          {{ option.label }}
        </button>
      </div>

      <!-- Colors -->
      <div class="pdfpv-selpanel__swatches" role="group" :aria-label="part ? `${part.label} color` : 'Color'">
        <button
          v-if="part?.none"
          type="button"
          class="pdfpv-selpanel__swatch"
          :class="{ 'is-current': color === null }"
          title="None"
          aria-label="None"
          :aria-pressed="color === null"
          data-color="none"
          @click="setColor(null)"
        >
          <span class="pdfpv-swatch is-none" />
        </button>
        <button
          v-for="option in colors"
          :key="option"
          type="button"
          class="pdfpv-selpanel__swatch"
          :class="{ 'is-current': sameColor(option, color) }"
          :title="option"
          :aria-label="option"
          :aria-pressed="sameColor(option, color)"
          :data-color="option"
          @click="setColor(option)"
        >
          <span class="pdfpv-swatch" :style="{ background: option }" />
        </button>
        <!-- A color that is not in the list shows here, marked like the others -->
        <label
          class="pdfpv-selpanel__swatch pdfpv-selpanel__custom"
          :class="{ 'is-current': customCurrent }"
          :style="customCurrent ? { '--pdfpv-custom-color': color } : undefined"
          :title="customCurrent ? `Custom color ${color}` : 'Custom color'"
        >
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

      <!-- Fill strength (a fill of None has none) -->
      <label v-if="has('fillOpacity') && hasFill" class="pdfpv-selpanel__row">
        <span class="pdfpv-selpanel__label">Fill strength <b data-value="fillOpacity">{{ percent(shown('fillOpacity')) }}</b></span>
        <input
          type="range"
          class="pdfpv-selpanel__range"
          :min="FILL_OPACITY_RANGE.min"
          :max="FILL_OPACITY_RANGE.max"
          :step="FILL_OPACITY_RANGE.step"
          :value="shown('fillOpacity')"
          data-style-control="fill-opacity"
          @input="slide({ fillOpacity: Number($event.target.value) })"
          @change="commit({ fillOpacity: Number($event.target.value) })"
        />
      </label>

      <!-- Arrowheads -->
      <div v-if="has('lineEnds')" class="pdfpv-selpanel__row pdfpv-selpanel__row--inline">
        <span class="pdfpv-selpanel__label">Arrowheads</span>
        <div class="pdfpv-selpanel__segments pdfpv-selpanel__segments--icons" role="group" aria-label="Arrowheads">
          <button
            type="button"
            title="Arrowhead at the start"
            aria-label="Arrowhead at the start"
            :aria-pressed="look.startStyle === 'arrow'"
            data-style-control="start"
            @click="commit({ startStyle: look.startStyle === 'arrow' ? 'none' : 'arrow' })"
          >
            <PdfIcon name="arrow-start" :size="15" />
          </button>
          <button
            type="button"
            title="Arrowhead at the end"
            aria-label="Arrowhead at the end"
            :aria-pressed="look.endStyle === 'arrow'"
            data-style-control="end"
            @click="commit({ endStyle: look.endStyle === 'arrow' ? 'none' : 'arrow' })"
          >
            <PdfIcon name="arrow-end" :size="15" />
          </button>
        </div>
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

      <!-- Font -->
      <div v-if="has('fontFamily')" class="pdfpv-selpanel__row pdfpv-selpanel__row--inline">
        <span class="pdfpv-selpanel__label">Font</span>
        <div class="pdfpv-selpanel__segments pdfpv-selpanel__segments--words" role="group" aria-label="Font">
          <button
            v-for="font in FONTS"
            :key="font.value"
            type="button"
            :aria-pressed="look.fontFamily === font.value"
            :data-font="font.value"
            @click="commit({ fontFamily: font.value })"
          >
            {{ font.label }}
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

      <!-- Bold, italic -->
      <div v-if="has('fontStyle')" class="pdfpv-selpanel__row pdfpv-selpanel__row--inline">
        <span class="pdfpv-selpanel__label">Style</span>
        <div class="pdfpv-selpanel__segments pdfpv-selpanel__segments--icons" role="group" aria-label="Font style">
          <button type="button" title="Bold" aria-label="Bold" :aria-pressed="look.bold" data-style-control="bold" @click="commit({ bold: !look.bold })">
            <PdfIcon name="bold" :size="15" />
          </button>
          <button
            type="button"
            title="Italic"
            aria-label="Italic"
            :aria-pressed="look.italic"
            data-style-control="italic"
            @click="commit({ italic: !look.italic })"
          >
            <PdfIcon name="italic" :size="15" />
          </button>
        </div>
      </div>

      <!-- Alignment -->
      <div v-if="has('textAlign')" class="pdfpv-selpanel__row pdfpv-selpanel__row--inline">
        <span class="pdfpv-selpanel__label">Align</span>
        <div class="pdfpv-selpanel__segments pdfpv-selpanel__segments--icons" role="group" aria-label="Alignment">
          <button
            v-for="align in ALIGNS"
            :key="align"
            type="button"
            :title="`Align ${align}`"
            :aria-label="`Align ${align}`"
            :aria-pressed="look.textAlign === align"
            :data-align="align"
            @click="commit({ textAlign: align })"
          >
            <PdfIcon :name="`align-${align}`" :size="15" />
          </button>
        </div>
      </div>

      <!-- Border width (a border of None has none) -->
      <div v-if="has('borderWidth') && hasBorder" class="pdfpv-selpanel__row pdfpv-selpanel__row--inline">
        <span class="pdfpv-selpanel__label">Border width</span>
        <div class="pdfpv-selpanel__segments pdfpv-selpanel__segments--icons" role="group" aria-label="Border width">
          <button
            v-for="width in BORDER_WIDTHS"
            :key="width"
            type="button"
            :title="`Width ${width}`"
            :aria-label="`Width ${width}`"
            :aria-pressed="look.strokeWidth === width"
            :data-border-width="width"
            @click="commit({ strokeWidth: width })"
          >
            <span class="pdfpv-stylebar__line" :style="{ height: `${width}px` }" />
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
