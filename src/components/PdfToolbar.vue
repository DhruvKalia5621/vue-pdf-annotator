<!--
  src/components/PdfToolbar.vue
  BUILDING BLOCK: the control bar for an annotator instance: page navigation,
  zoom, page layout, undo / redo and annotation tools. A Find button too, while
  a find bar is on screen (the viewer's, or a <PdfFindBar>) to open, and a
  Replay button right before it, while a replay bar is (the viewer's, or a
  <PdfReplayBar>). During a replay the tools and undo / redo are off, and the
  page arrows pause playing.

    <PdfToolbar :annotator="annotator" />

  It reads everything from the instance and changes it through the instance's
  methods (reported with source 'user'), so it always matches any other block
  or code that uses the same instance. Want a different toolbar? Build your
  own from annotator.state and the methods: this one has no special access.
-->
<script setup>
import { computed, ref, watch } from 'vue'
import PdfIcon from './PdfIcon.vue'
import PdfMenu from './PdfMenu.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator } from '../core/context.js'
import { LAYOUTS } from '../layouts.js'
import { TOOLS } from '../tools.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
})

const annotator = useAnnotator(props.annotator, '<PdfToolbar>')
const internal = annotator[INTERNAL]
const state = annotator.state
const themeAttrs = useBlockTheme(props)

// What the template shows (same names the template has always used).
const totalPages = computed(() => state.totalPages)
const canGoPrev = computed(() => state.canGoPrev)
const canGoNext = computed(() => state.canGoNext)
const canZoomIn = computed(() => state.canZoomIn)
const canZoomOut = computed(() => state.canZoomOut)
const zoomOptions = internal.zoomOptions
const zoomValue = internal.zoomSelectValue
const layoutOptions = LAYOUTS.map(({ id, label, icon }) => ({ value: id, label, icon }))
const layoutValue = computed(() => state.layoutMode)
// The instance decides which tools are offered, and in which order (the `tools` option / setTools()).
const tools = computed(() => state.tools.map((id) => TOOLS.find((tool) => tool.id === id)).filter(Boolean))
const activeTool = computed(() => state.activeTool)
// Read-only, or a replay is on: the tools that draw are off
const readOnly = computed(() => internal.viewOnly.value)
const replaying = computed(() => state.replay.on)
// Everything is disabled while loading or without a document.
const disabled = computed(() => state.isLoading || !internal.pdfDocument.value)

/** Run an instance method as a USER action (meta.source === 'user'). */
const asUser = (fn) => (...args) => internal.act('user', () => fn(...args))
/** Going to another page yourself pauses a playing replay, like scrolling. */
const moving = (fn) => (...args) => {
  internal.userMovedDuringReplay()
  return fn(...args)
}
const actions = {
  prev: moving(asUser(annotator.prevPage)),
  next: moving(asUser(annotator.nextPage)),
  goToPage: moving(asUser(annotator.goToPage)),
  zoomIn: asUser(annotator.zoomIn),
  zoomOut: asUser(annotator.zoomOut),
  setZoom: asUser(annotator.setZoom),
  setLayoutMode: asUser(annotator.setLayoutMode),
  setTool: asUser(annotator.setTool),
  // Same rules as Ctrl+Z: refused while read-only or for locked annotations.
  undo: () => internal.userUndo(),
  redo: () => internal.userRedo(),
}
const canUndo = computed(() => state.canUndo && !readOnly.value)
const canRedo = computed(() => state.canRedo && !readOnly.value)

// Find: the button opens (or closes) the find bar, so it shows only where there is one.
const hasFindBar = internal.hasFindBar
const toggleFind = () => (state.find.open ? internal.userCloseFind() : internal.userOpenFind())

// Replay: the button starts (or ends) it, so it shows only where there is a replay bar.
const hasReplayBar = internal.hasReplayBar
const nothingToReplay = computed(() => !state.replay.total)

// What the user is typing in the page box. Kept separate from the current
// page, so half-typed text never changes the real page.
const pageDraft = ref(state.currentPage)
watch(
  () => state.currentPage,
  (page) => (pageDraft.value = page),
)

/** Called when the user finishes typing (Enter or leaving the box). */
function commitPage() {
  const number = Number(pageDraft.value)
  if (Number.isFinite(number)) actions.goToPage(number)
  // Show the real page again; the instance corrects out-of-range numbers.
  pageDraft.value = state.currentPage
}

/** A tool is disabled while loading, when it is not built yet, or (if it draws) in a read-only instance. */
function isToolDisabled(tool) {
  return disabled.value || !tool.available || (readOnly.value && Boolean(tool.annotationType))
}

/** Tooltip text that explains WHY a tool is disabled. */
function toolTitle(tool) {
  if (!tool.available) return `${tool.label} (coming soon)`
  if (replaying.value && tool.annotationType) return `${tool.label} (not during a replay)`
  if (readOnly.value && tool.annotationType) return `${tool.label} (viewer is read-only)`
  if (tool.id === activeTool.value && state.toolKept) return `${tool.label} (kept: Esc to stop)`
  return tool.id === 'select' ? tool.label : `${tool.label} (double-click to keep it)`
}

/** A double-click keeps a tool for several drawings, until Esc or another tool. */
const keepTool = (tool) => tool.id !== 'select' && actions.setTool(tool.id, { keep: true })
</script>

<template>
  <div class="pdfpv-toolbar" v-bind="themeAttrs" role="toolbar" aria-label="PDF controls">
    <!-- Left: the page and the zoom -->
    <div class="pdfpv-toolbar__area pdfpv-toolbar__area--start">
      <div class="pdfpv-toolbar__group">
        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Previous page"
          aria-label="Previous page"
          :disabled="disabled || !canGoPrev"
          @click="actions.prev()"
        >
          <PdfIcon name="chevron-up" />
        </button>

        <input
          v-model="pageDraft"
          class="pdfpv-toolbar__page-input"
          type="number"
          min="1"
          :max="totalPages"
          aria-label="Page number"
          :disabled="disabled"
          @change="commitPage"
          @keydown.enter="commitPage"
        />
        <span class="pdfpv-toolbar__text">of {{ totalPages }}</span>

        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Next page"
          aria-label="Next page"
          :disabled="disabled || !canGoNext"
          @click="actions.next()"
        >
          <PdfIcon name="chevron-down" />
        </button>
      </div>

      <div class="pdfpv-toolbar__group">
        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Zoom out"
          aria-label="Zoom out"
          :disabled="disabled || !canZoomOut"
          @click="actions.zoomOut()"
        >
          <PdfIcon name="minus" />
        </button>

        <PdfMenu
          class="pdfpv-toolbar__zoom"
          label="Zoom level"
          :options="zoomOptions"
          :value="zoomValue"
          :disabled="disabled"
          @select="actions.setZoom"
        />

        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Zoom in"
          aria-label="Zoom in"
          :disabled="disabled || !canZoomIn"
          @click="actions.zoomIn()"
        >
          <PdfIcon name="plus" />
        </button>
      </div>
    </div>

    <!-- Middle: the annotation tools the instance offers (state.tools), in that order -->
    <div class="pdfpv-toolbar__area pdfpv-toolbar__area--center">
      <div v-if="tools.length" class="pdfpv-toolbar__group pdfpv-toolbar__tools" role="group" aria-label="Annotation tools">
        <button
          v-for="tool in tools"
          :key="tool.id"
          type="button"
          class="pdfpv-iconbtn pdfpv-tool"
          :class="{ 'is-active': tool.id === activeTool, 'is-kept': tool.id === activeTool && state.toolKept }"
          :title="toolTitle(tool)"
          :aria-label="tool.label"
          :aria-pressed="tool.id === activeTool"
          :disabled="isToolDisabled(tool)"
          :data-tool="tool.id"
          @click="actions.setTool(tool.id)"
          @dblclick="keepTool(tool)"
        >
          <PdfIcon :name="tool.icon" />
        </button>
      </div>
    </div>

    <!-- Right: Replay, Find, the page layout (one button with a list: see src/layouts.js), undo and redo -->
    <div class="pdfpv-toolbar__area pdfpv-toolbar__area--end">
      <button
        v-if="hasReplayBar"
        type="button"
        class="pdfpv-iconbtn pdfpv-toolbar__replay"
        :title="nothingToReplay ? 'Nothing to replay yet' : replaying ? 'End the replay' : 'Replay the review'"
        aria-label="Replay"
        data-action="replay"
        :aria-pressed="replaying"
        :disabled="nothingToReplay && !replaying"
        @click="internal.userToggleReplay()"
      >
        <PdfIcon name="history" />
      </button>
      <button
        v-if="hasFindBar"
        type="button"
        class="pdfpv-iconbtn pdfpv-toolbar__find"
        title="Find in the PDF (Ctrl+F)"
        aria-label="Find"
        data-action="find"
        :aria-pressed="state.find.open"
        :disabled="!state.isReady"
        @click="toggleFind"
      >
        <PdfIcon name="search" />
      </button>

      <PdfMenu
        class="pdfpv-toolbar__layout"
        label="Page layout"
        icon-only
        align="end"
        :options="layoutOptions"
        :value="layoutValue"
        :disabled="disabled"
        @select="actions.setLayoutMode"
      />

      <div class="pdfpv-toolbar__group" role="group" aria-label="History">
        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          data-action="undo"
          :disabled="!canUndo"
          @click="actions.undo()"
        >
          <PdfIcon name="undo" />
        </button>
        <button
          type="button"
          class="pdfpv-iconbtn"
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          data-action="redo"
          :disabled="!canRedo"
          @click="actions.redo()"
        >
          <PdfIcon name="redo" />
        </button>
      </div>
    </div>
  </div>
</template>
