<!--
  src/components/PdfStyleBar.vue
  BUILDING BLOCK: change how annotations LOOK (colors, line width, font...).

    <PdfStyleBar :annotator="annotator" :colors="['#e11d48', '#2563eb', '#16a34a']" />

  What it edits follows what the user is doing:
    an annotation is selected  -> THAT annotation (each change = one undo step;
                                  locked annotations are shown, not editable).
                                  Not with :follow-selection="false": then the
                                  bar is only for what is drawn next (the full
                                  viewer, where the menu next to the selected
                                  annotation styles it: one place for each job)
    a drawing tool is active   -> the style of the NEXT annotation of that tool
                                  (annotator.setToolStyle; not an undo step)
    the Select text tool       -> the colors of the next highlight, underline,
                                  strikeout, replacement and insertion
    neither                    -> a short hint (with `floating`: nothing at all)
  In a read-only instance it shows nothing to change.

  `floating`: the full viewer shows it as a small bar over the top of the pages,
  only while there is something to style (so the pages never move).

  Each type gets only the controls that make sense for it (STYLE_CONTROLS in
  annotations/styleControls.js, shared with the selection menu).
  Like every block it has no special powers: your own style bar can do the
  same with annotator.updateAnnotation() and annotator.setToolStyle().
-->
<script setup>
import { computed } from 'vue'
import PdfIcon from './PdfIcon.vue'
import PdfColorPicker from './PdfColorPicker.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator } from '../core/context.js'
import { ANNOTATION_LABELS, PLACELESS_TYPES } from '../annotations/annotationModel.js'
import { TOOLS } from '../tools.js'
import { DEFAULT_COLORS } from '../constants.js'
import {
  STYLE_CONTROLS as CONTROLS,
  LINE_WIDTHS,
  BORDER_WIDTHS,
  FONT_SIZES,
  FONTS,
  OPACITIES,
  FILL_OPACITIES,
  ALIGNS,
  percent,
} from '../annotations/styleControls.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
  // The colors offered (any CSS colors). A custom color can always be picked too.
  colors: { type: Array, default: () => DEFAULT_COLORS },
  // A small floating bar, shown only while there is something to style (no hint).
  floating: { type: Boolean, default: false },
  // false: never the selected annotation, only the style of the next one (a drawing tool's).
  followSelection: { type: Boolean, default: true },
})

const annotator = useAnnotator(props.annotator, '<PdfStyleBar>')
const internal = annotator[INTERNAL]
const state = annotator.state
const themeAttrs = useBlockTheme(props)

/**
 * What the bar edits now:
 * { mode: 'annotation' | 'tool', type, appearance, locked, id? } or null.
 */
const target = computed(() => {
  if (internal.viewOnly.value) return null // read-only, or a replay is on
  const selected = props.followSelection ? state.selectedAnnotation : null
  if (selected && PLACELESS_TYPES.includes(selected.type)) return null // a page comment has no look
  if (selected) {
    return { mode: 'annotation', id: selected.id, type: selected.type, appearance: selected.appearance, locked: annotator.isAnnotationLocked(selected) }
  }
  const type = TOOLS.find((tool) => tool.id === state.activeTool)?.annotationType
  if (type === 'text-select') return { mode: 'marks', type, appearance: {}, locked: false }
  if (type) return { mode: 'tool', type, appearance: state.toolStyles[type], locked: false }
  return null
})

const look = computed(() => target.value?.appearance ?? {})
const locked = computed(() => Boolean(target.value?.locked))

/** Is this control shown for the current target? */
function shows(control) {
  const t = target.value
  if (!t || !CONTROLS[t.type]?.includes(control)) return false
  if (control === 'fillOpacity') return t.appearance.fillColor !== null // no fill, nothing to fade
  if (control === 'strokeWidth' && t.type === 'text') return t.appearance.strokeColor !== null // no border
  return true
}

const title = computed(() => {
  const t = target.value
  if (!t) return ''
  if (t.mode === 'marks') return 'New text marks'
  const label = ANNOTATION_LABELS[t.type]
  return t.mode === 'tool' ? `New ${label.toLowerCase()}` : label
})

/** Change the look of the target. */
function apply(patch) {
  const t = target.value
  if (!t || t.locked) return
  if (t.mode === 'annotation') internal.userUpdate(t.id, { appearance: patch }) // lock rules + hooks + one undo step
  else internal.act('user', () => annotator.setToolStyle(t.type, patch))
}

function resetToolStyle() {
  const t = target.value
  const types = t?.mode === 'tool' ? [t.type] : t?.mode === 'marks' ? MARKS.map((mark) => mark.type) : []
  internal.act('user', () => types.forEach((type) => annotator.setToolStyle(type, null)))
}

/** Select text tool: the color of each mark it can make (their tool styles). */
const MARKS = [
  { type: 'highlight', key: 'fillColor', label: 'Highlight' },
  { type: 'underline', key: 'strokeColor', label: 'Underline' },
  { type: 'strikeout', key: 'strokeColor', label: 'Strikeout' },
  { type: 'replace', key: 'strokeColor', label: 'Replace' },
  { type: 'insert', key: 'strokeColor', label: 'Insert' },
]
const setMarkColor = (mark, value) => internal.act('user', () => annotator.setToolStyle(mark.type, { [mark.key]: value }))

/** The options of a list, plus the current value if it is not in it (set by code). */
function withCurrent(values, current) {
  return values.includes(current) || current === undefined ? values : [...values, current].sort((a, b) => a - b)
}
</script>

<template>
  <div
    v-if="!floating || target"
    class="pdfpv-stylebar"
    :class="{ 'is-floating': floating }"
    v-bind="themeAttrs"
    role="toolbar"
    aria-label="Annotation style"
  >
    <template v-if="target">
      <span class="pdfpv-stylebar__title" data-style-title>
        {{ title }}
        <span v-if="locked" class="pdfpv-stylebar__locked"><PdfIcon name="lock" :size="13" /> Locked</span>
      </span>

      <!-- Select text tool: the colors of the marks it makes -->
      <template v-if="target.mode === 'marks'">
        <PdfColorPicker
          v-for="mark in MARKS"
          :key="mark.type"
          :model-value="state.toolStyles[mark.type][mark.key]"
          :colors="colors"
          :label="mark.label"
          @update:model-value="setMarkColor(mark, $event)"
        />
      </template>

      <!-- Colors -->
      <PdfColorPicker
        v-if="shows('textColor')"
        :model-value="look.textColor"
        :colors="colors"
        label="Text"
        :disabled="locked"
        @update:model-value="apply({ textColor: $event })"
      />
      <PdfColorPicker
        v-if="shows('strokeColor')"
        :model-value="look.strokeColor"
        :colors="colors"
        :label="target.type === 'text' ? 'Border' : ['underline', 'strikeout', 'replace', 'insert'].includes(target.type) ? 'Color' : 'Line'"
        :allow-none="target.type === 'text'"
        :disabled="locked"
        @update:model-value="apply({ strokeColor: $event })"
      />
      <PdfColorPicker
        v-if="shows('fillColor')"
        :model-value="look.fillColor"
        :colors="colors"
        :label="target.type === 'text' ? 'Background' : target.type === 'highlight' || target.type === 'comment' ? 'Color' : 'Fill'"
        :allow-none="target.type !== 'highlight' && target.type !== 'comment'"
        :disabled="locked"
        @update:model-value="apply({ fillColor: $event })"
      />

      <!-- Line / border width -->
      <div v-if="shows('strokeWidth')" class="pdfpv-toolbar__group" role="group" aria-label="Line width">
        <button
          v-for="width in target.type === 'text' ? BORDER_WIDTHS : LINE_WIDTHS"
          :key="width"
          type="button"
          class="pdfpv-iconbtn"
          :title="`Width ${width}`"
          :aria-label="`Width ${width}`"
          :aria-pressed="look.strokeWidth === width"
          :data-width="width"
          :disabled="locked"
          @click="apply({ strokeWidth: width })"
        >
          <span class="pdfpv-stylebar__line" :style="{ height: `${width}px` }" />
        </button>
      </div>

      <!-- Arrow ends -->
      <div v-if="shows('lineEnds')" class="pdfpv-toolbar__group" role="group" aria-label="Arrowheads">
        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Arrowhead at the start"
          aria-label="Arrowhead at the start"
          :aria-pressed="look.startStyle === 'arrow'"
          data-style-control="start"
          :disabled="locked"
          @click="apply({ startStyle: look.startStyle === 'arrow' ? 'none' : 'arrow' })"
        >
          <PdfIcon name="arrow-start" />
        </button>
        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Arrowhead at the end"
          aria-label="Arrowhead at the end"
          :aria-pressed="look.endStyle === 'arrow'"
          data-style-control="end"
          :disabled="locked"
          @click="apply({ endStyle: look.endStyle === 'arrow' ? 'none' : 'arrow' })"
        >
          <PdfIcon name="arrow-end" />
        </button>
      </div>

      <!-- Font -->
      <select
        v-if="shows('fontFamily')"
        class="pdfpv-toolbar__select pdfpv-stylebar__select"
        aria-label="Font"
        data-style-control="font"
        :value="look.fontFamily"
        :disabled="locked"
        @change="apply({ fontFamily: $event.target.value })"
      >
        <option v-for="font in FONTS" :key="font.value" :value="font.value">{{ font.label }}</option>
      </select>
      <select
        v-if="shows('fontSize')"
        class="pdfpv-toolbar__select pdfpv-stylebar__select pdfpv-stylebar__select--narrow"
        aria-label="Font size"
        data-style-control="size"
        :value="look.fontSize"
        :disabled="locked"
        @change="apply({ fontSize: Number($event.target.value) })"
      >
        <option v-for="size in withCurrent(FONT_SIZES, look.fontSize)" :key="size" :value="size">{{ size }}</option>
      </select>
      <div v-if="shows('fontStyle')" class="pdfpv-toolbar__group" role="group" aria-label="Font style">
        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Bold"
          aria-label="Bold"
          :aria-pressed="look.bold"
          data-style-control="bold"
          :disabled="locked"
          @click="apply({ bold: !look.bold })"
        >
          <PdfIcon name="bold" />
        </button>
        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Italic"
          aria-label="Italic"
          :aria-pressed="look.italic"
          data-style-control="italic"
          :disabled="locked"
          @click="apply({ italic: !look.italic })"
        >
          <PdfIcon name="italic" />
        </button>
      </div>
      <div v-if="shows('textAlign')" class="pdfpv-toolbar__group" role="group" aria-label="Alignment">
        <button
          v-for="align in ALIGNS"
          :key="align"
          type="button"
          class="pdfpv-iconbtn"
          :title="`Align ${align}`"
          :aria-label="`Align ${align}`"
          :aria-pressed="look.textAlign === align"
          :data-align="align"
          :disabled="locked"
          @click="apply({ textAlign: align })"
        >
          <PdfIcon :name="`align-${align}`" />
        </button>
      </div>

      <!-- Transparency -->
      <label v-if="shows('fillOpacity')" class="pdfpv-stylebar__field">
        <span>{{ target.type === 'highlight' ? 'Strength' : 'Fill' }}</span>
        <select
          class="pdfpv-toolbar__select pdfpv-stylebar__select pdfpv-stylebar__select--narrow"
          data-style-control="fill-opacity"
          :value="look.fillOpacity"
          :disabled="locked"
          @change="apply({ fillOpacity: Number($event.target.value) })"
        >
          <option v-for="value in withCurrent(FILL_OPACITIES, look.fillOpacity)" :key="value" :value="value">{{ percent(value) }}</option>
        </select>
      </label>
      <label v-if="shows('opacity')" class="pdfpv-stylebar__field">
        <span>Opacity</span>
        <select
          class="pdfpv-toolbar__select pdfpv-stylebar__select pdfpv-stylebar__select--narrow"
          data-style-control="opacity"
          :value="look.opacity"
          :disabled="locked"
          @change="apply({ opacity: Number($event.target.value) })"
        >
          <option v-for="value in withCurrent(OPACITIES, look.opacity)" :key="value" :value="value">{{ percent(value) }}</option>
        </select>
      </label>

      <button
        v-if="target.mode === 'tool' || target.mode === 'marks'"
        type="button"
        class="pdfpv-iconbtn pdfpv-stylebar__reset"
        title="Back to the default style"
        aria-label="Back to the default style"
        data-style-control="reset"
        @click="resetToolStyle"
      >
        <PdfIcon name="reset" />
      </button>
    </template>

    <span v-else-if="!internal.viewOnly.value" class="pdfpv-stylebar__hint">
      {{ followSelection ? 'Select an annotation, or pick a drawing tool, to change how it looks.' : 'Pick a drawing tool to choose how it draws.' }}
    </span>
  </div>
</template>
