<!--
  src/components/PdfScrollMarks.vue
  The strip of marks next to the scrollbar of <PdfPages> (its scroll-marks prop).

  One line per mark, at its place in the WHOLE PDF and in the mark's main colour:
  measured from the pages in a continuous layout (so a mark on screen sits next to
  the scrollbar thumb), each page an equal part in a paged one. Lines closer than
  GROUP_GAP px share one thicker line. Pointing at a line shows what it is; a click
  scrolls THESE pages to its (first) mark and selects it, so its menu opens.

  It is for the mouse: hidden from screen readers and out of the Tab order. The
  comments panel and the annotations list do the same job for the keyboard.

  Slot:
    #mark="{ marks, color, resolved, selected }"   your own look for one line
                                                   (it stays a button: clicks still work)
-->
<script setup>
import { computed, onBeforeUnmount, readonly, ref, shallowRef, useSlots, watch } from 'vue'
import PdfIcon from './PdfIcon.vue'
import { ANNOTATION_LABELS, openingComment } from '../annotations/annotationModel.js'
import { INTERNAL } from '../core/createPdfAnnotator.js'

const props = defineProps({
  annotator: { type: Object, required: true },
  // The scrolling pages (PdfScrollView): getScrollElement(), getPageLayer(n).
  view: { type: Object, default: null },
  // 'all' | 'comments'
  only: { type: String, default: 'all' },
})

const STRIP_WIDTH = 10 // px (style.css keeps the same room free next to the pages)
const GROUP_GAP = 5 // px: lines closer than this share one
const LINE = 4 // px: the height of one line (style.css)
const TIP_ROWS = 4 // marks listed in the box of a shared line

const slots = useSlots()
const internal = props.annotator[INTERNAL]
const state = props.annotator.state

const box = ref(null) // { left, top, height } of the strip in <PdfPages>, or null when the pages do not scroll
const positions = shallowRef([])
const hovered = ref(null) // the line under the pointer

// ----- Measuring (the DOM is read once per frame, never while rendering) -----
let frame = 0
function schedule() {
  if (!frame) frame = requestAnimationFrame(measure)
}
function measure() {
  frame = 0
  const area = props.view?.getScrollElement?.()
  if (!area || !area.isConnected) {
    box.value = null
    return
  }
  const scrolls = state.isPaged ? state.totalPages > state.columns : area.scrollHeight > area.clientHeight + 1
  if (!scrolls) {
    box.value = null
    positions.value = []
    return
  }
  const next = { left: area.offsetLeft + area.clientLeft + area.clientWidth - STRIP_WIDTH, top: area.offsetTop + area.clientTop, height: area.clientHeight }
  const before = box.value
  if (!before || before.left !== next.left || before.top !== next.top || before.height !== next.height) box.value = next
  positions.value = internal.markPositions(props.only === 'comments' ? 'comments' : 'all', props.view)
}

// The pages area resizes, a page gets its real size, the zoom or layout changes the rows: measure again.
let resizeObserver = null
let mutationObserver = null
function observe(area) {
  resizeObserver?.disconnect()
  mutationObserver?.disconnect()
  if (!area) return
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(schedule)
    const watchRows = () => {
      resizeObserver.disconnect()
      resizeObserver.observe(area)
      for (const row of area.children) resizeObserver.observe(row)
    }
    watchRows()
    mutationObserver = new MutationObserver(() => {
      watchRows()
      schedule()
    })
    mutationObserver.observe(area, { childList: true })
  }
  schedule()
}
watch(() => props.view?.getScrollElement?.() ?? null, observe, { immediate: true, flush: 'post' })
// What the places depend on besides the DOM.
watch(
  () => [state.annotations, props.only, state.isPaged, state.columns, state.totalPages, state.scale, state.toolStyles.comment?.fillColor],
  schedule,
  { flush: 'post' },
)
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resizeObserver?.disconnect()
  mutationObserver?.disconnect()
})

// ----- The lines -----
const lines = computed(() => {
  const height = box.value?.height ?? 0
  if (!height) return []
  const result = []
  let group = null
  for (const mark of positions.value) {
    const y = mark.position * height
    // A group never grows longer than GROUP_GAP: thousands of marks still make few lines.
    if (group && y - group.startY < GROUP_GAP) {
      group.marks.push(mark)
      group.sumY += y
    } else {
      group = { startY: y, sumY: y, marks: [mark] }
      result.push(group)
    }
  }
  const half = LINE / 2 + 1
  return result.map(({ marks, sumY }) => {
    const ids = marks.map((mark) => mark.id)
    return {
      key: ids[0],
      ids,
      marks,
      y: Math.min(Math.max(sumY / marks.length, half), height - half),
      color: marks[0].color,
      resolved: marks.every((mark) => mark.resolved),
      selected: ids.includes(state.selectedId),
    }
  })
})

/** What the #mark slot gets (copies the slot may keep, read-only annotations). */
const slotProps = (line) => ({
  marks: line.marks.map((mark) => ({ ...mark, annotation: readonly(mark.annotation) })),
  color: line.color,
  resolved: line.resolved,
  selected: line.selected,
})

function go(line) {
  hovered.value = null
  internal.userScrollTo(line.marks[0].id, props.view)
}

// ----- The box on hover -----
const nameOf = (annotation) => {
  const label = ANNOTATION_LABELS[annotation.type] ?? annotation.type
  return annotation.author?.name ? `${label} by ${annotation.author.name}` : label
}
const commentOf = (annotation) => {
  const text = ['comment', 'page-comment'].includes(annotation.type) ? annotation.content?.text : openingComment(annotation)?.text
  if (!text) return ''
  return text.length > 90 ? `${text.slice(0, 88).trimEnd()}…` : text
}
const pagesText = (numbers) => {
  const unique = [...new Set(numbers)]
  if (unique.length === 1) return `page ${unique[0]}`
  return `pages ${unique.slice(0, -1).join(', ')} and ${unique.at(-1)}`
}
const tip = computed(() => {
  const line = hovered.value && lines.value.find((l) => l.key === hovered.value)
  if (!line) return null
  const top = Math.min(Math.max(line.y - 24, 4), Math.max(4, box.value.height - 140))
  if (line.marks.length === 1) {
    const { annotation, pageNumber, resolved } = line.marks[0]
    return { top, single: true, title: `Page ${pageNumber}`, name: nameOf(annotation), comment: commentOf(annotation), resolved }
  }
  return {
    top,
    single: false,
    title: `${line.marks.length} marks on ${pagesText(line.marks.map((mark) => mark.pageNumber))}`,
    rows: line.marks.slice(0, TIP_ROWS).map((mark) => ({ id: mark.id, color: mark.color, name: nameOf(mark.annotation) })),
    more: Math.max(0, line.marks.length - TIP_ROWS),
  }
})
// A line that went away takes its box with it.
watch(lines, (now) => {
  if (hovered.value && !now.some((line) => line.key === hovered.value)) hovered.value = null
})
</script>

<template>
  <div
    v-if="box"
    class="pdfpv-scrollmarks"
    aria-hidden="true"
    :style="{ left: `${box.left}px`, top: `${box.top}px`, height: `${box.height}px` }"
  >
    <button
      v-for="line in lines"
      :key="line.key"
      type="button"
      tabindex="-1"
      class="pdfpv-scrollmarks__mark"
      :class="{ 'is-group': line.marks.length > 1, 'is-resolved': line.resolved, 'is-selected': line.selected, 'is-custom': Boolean(slots.mark) }"
      :data-ids="line.ids.join(' ')"
      :style="{ top: `${line.y}px`, '--pdfpv-mark-color': line.color ?? undefined }"
      @click="go(line)"
      @pointerenter="hovered = line.key"
      @pointerleave="hovered = null"
    >
      <slot name="mark" v-bind="slotProps(line)" />
    </button>

    <div v-if="tip" class="pdfpv-scrollmarks__tip" role="tooltip" :style="{ top: `${tip.top}px` }">
      <b>{{ tip.title }}</b>
      <template v-if="tip.single">
        <span class="pdfpv-scrollmarks__who">{{ tip.name }}</span>
        <span v-if="tip.comment" class="pdfpv-scrollmarks__say">“{{ tip.comment }}”</span>
        <span v-if="tip.resolved" class="pdfpv-scrollmarks__who"><PdfIcon name="check" :size="12" /> Resolved</span>
      </template>
      <ul v-else>
        <li v-for="row in tip.rows" :key="row.id">
          <span class="pdfpv-scrollmarks__dot" :style="{ background: row.color ?? undefined }" />{{ row.name }}
        </li>
        <li v-if="tip.more" class="pdfpv-scrollmarks__who">and {{ tip.more }} more</li>
      </ul>
    </div>
  </div>
</template>
