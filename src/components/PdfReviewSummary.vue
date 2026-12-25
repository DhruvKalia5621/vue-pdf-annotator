<!--
  src/components/PdfReviewSummary.vue
  BUILDING BLOCK: the review summary, in a window over the page. One row for each
  comment and each text change (replacement, insertion, strikeout), by page:
  who, the mark, the comment with its answers, open or resolved. Copy (a table and
  plain lines), Print (only the summary) and Save as CSV.

    <PdfReviewSummary v-model:open="showSummary" />

  <PdfComments> has a Summary button that opens one (its `summary` prop). A click on
  a row closes the window and goes to that mark. Esc or × closes it. Keys pressed
  in it act on nothing behind it.

  Props:   annotator, theme, open (v-model:open), title (default: the viewer's title,
           otherwise the PDF's file name), textChanges (default true: false lists only
           the comments, as the Comments panel)
  Event:   update:open(false) when it closes
-->
<script>
// For all the windows on the page (not per window): each gets its own id.
let summaryCount = 0
</script>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PdfIcon from './PdfIcon.vue'
import { useAnnotator, useBlockTheme } from '../core/context.js'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { formatDay, nameOf, summaryFileName, summaryHeading, summaryToCsv, summaryToHtml, summaryToText } from '../core/review.js'
import { copyRich, downloadText, printHtml } from '../utils/reviewExport.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
  open: { type: Boolean, default: false },
  // What the summary is about. '' : the viewer's title, otherwise the PDF's file name.
  title: { type: String, default: '' },
  // false: only the comments (the replacements, insertions and strikeouts without one are left out).
  textChanges: { type: Boolean, default: true },
})
const emit = defineEmits(['update:open'])

// Several windows may be on one page: each has its own id for its title.
const titleId = `pdfpv-summary-title-${++summaryCount}`

const annotator = useAnnotator(props.annotator, '<PdfReviewSummary>')
const internal = annotator[INTERNAL]
const themeAttrs = useBlockTheme(props)

const dialogRef = ref(null)
// Read only while open (it follows changes then)
const summary = computed(() =>
  props.open ? annotator.getReviewSummary({ title: props.title || undefined, textChanges: props.textChanges }) : null,
)
const heading = computed(() => (summary.value ? summaryHeading(summary.value) : ''))
const STATE_WORDS = { open: 'Open', resolved: 'Resolved' }

// ----- Open and close: the native modal window (focus stays in it; Esc closes it) -----
function show(open) {
  const dialog = dialogRef.value
  if (!dialog) return
  if (open && !dialog.open) dialog.showModal()
  else if (!open && dialog.open) dialog.close()
}
onMounted(() => show(props.open))
watch(() => props.open, (open) => nextTick(() => show(open)))
onBeforeUnmount(() => show(false))

/** It closed (Esc, ×, a row): tell the parent. */
function onClose() {
  copied.value = ''
  if (props.open) emit('update:open', false)
}
const close = () => dialogRef.value?.close()

/** A click outside the window (on the shade around it) closes it. */
function onClick(event) {
  if (event.target === dialogRef.value) close()
}

/** A row: close, then go to its mark (selected, the pages scroll to it). */
function go(row) {
  close()
  internal.act('user', () => annotator.scrollToAnnotation(row.id))
}

// ----- Copy, Print, Save as CSV -----
const copied = ref('') // '' | 'copied' | 'failed'
let copiedTimer = 0
async function copy() {
  const ok = await copyRich(summaryToHtml(summary.value), summaryToText(summary.value), dialogRef.value)
  copied.value = ok ? 'copied' : 'failed'
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = ''), 2000)
}
onBeforeUnmount(() => clearTimeout(copiedTimer))
const copyLabel = computed(() => ({ copied: 'Copied', failed: "Couldn't copy" })[copied.value] ?? 'Copy')

const print = () => printHtml(summaryToHtml(summary.value))
const saveCsv = () => downloadText(summaryFileName(summary.value.title, 'csv'), summaryToCsv(summary.value), 'text/csv;charset=utf-8')
</script>

<template>
  <!-- @keydown.stop: N, Delete, Ctrl+Z... in the window must not act on the pages behind it -->
  <dialog
    ref="dialogRef"
    class="pdfpv-summary"
    v-bind="themeAttrs"
    :aria-labelledby="titleId"
    @close="onClose"
    @click="onClick"
    @keydown.stop
  >
    <div v-if="summary" class="pdfpv-summary__box">
      <div class="pdfpv-summary__head">
        <div>
          <h2 :id="titleId" class="pdfpv-summary__title">Review summary</h2>
          <p class="pdfpv-summary__sub">{{ heading }}</p>
        </div>
        <button type="button" class="pdfpv-iconbtn" title="Close (Esc)" aria-label="Close" data-summary="close" @click="close">
          <PdfIcon name="x" />
        </button>
      </div>

      <div class="pdfpv-summary__scroll">
        <table v-if="summary.rows.length" class="pdfpv-summary__table">
          <thead>
            <tr><th>Page</th><th>Who</th><th>Mark</th><th>Comment</th><th>State</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in summary.rows" :key="row.id" :data-row-id="row.id" @click="go(row)">
              <td class="pdfpv-summary__page">{{ row.pageNumber }}</td>
              <td class="pdfpv-summary__who">
                <strong>{{ nameOf(row.author) }}</strong>
                <small>{{ formatDay(row.createdAt) }}</small>
              </td>
              <td class="pdfpv-summary__mark">
                <!-- The button: the same as a click on the row, for the keyboard -->
                <button type="button" :title="`Go to it: ${row.mark}`" @click.stop="go(row)">{{ row.mark }}</button>
              </td>
              <td class="pdfpv-summary__comment">
                <p v-if="row.comment">{{ row.comment }}</p>
                <span v-else class="pdfpv-summary__none">No comment</span>
                <p v-for="(answer, i) in row.answers" :key="i" class="pdfpv-summary__answer">
                  <PdfIcon name="reply" :size="12" />
                  <span><strong>{{ nameOf(answer.author) }}:</strong> {{ answer.text }}</span>
                </p>
              </td>
              <td class="pdfpv-summary__state">
                <span v-if="row.state" class="pdfpv-summary__badge" :class="{ 'is-resolved': row.state === 'resolved' }">
                  <PdfIcon v-if="row.state === 'resolved'" name="check" :size="12" />{{ STATE_WORDS[row.state] }}
                </span>
                <span v-else class="pdfpv-summary__none">–</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else class="pdfpv-summary__empty">Nothing to list yet: no comments and no text changes.</p>
      </div>

      <div class="pdfpv-summary__foot">
        <span class="pdfpv-summary__hint">{{ summary.rows.length ? 'Click a row to go to it.' : '' }}</span>
        <button type="button" class="pdfpv-summary__btn" data-summary="copy" :disabled="!summary.rows.length" @click="copy">
          <PdfIcon :name="copied === 'copied' ? 'check' : 'copy'" :size="15" />{{ copyLabel }}
        </button>
        <button type="button" class="pdfpv-summary__btn" data-summary="print" :disabled="!summary.rows.length" @click="print">
          <PdfIcon name="printer" :size="15" />Print
        </button>
        <button type="button" class="pdfpv-summary__btn" data-summary="csv" :disabled="!summary.rows.length" @click="saveCsv">
          <PdfIcon name="download" :size="15" />Save as CSV
        </button>
      </div>
    </div>
  </dialog>
</template>
