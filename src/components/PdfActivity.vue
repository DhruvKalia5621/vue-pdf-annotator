<!--
  src/components/PdfActivity.vue
  BUILDING BLOCK: what happened in the review, day by day. Every mark made,
  every reply and every resolve, with who, the time and what was said:

    <PdfActivity :annotator="annotator" style="height: 600px" />

  Oldest first. A mark's first comment, written by who made it within 10
  minutes, is part of making it (one step). A click on a step selects its
  annotation and scrolls the pages to it; the steps of the selected annotation
  are marked (wherever it was selected). The steps come from the times the
  annotations keep (src/core/activity.js): moving a mark, changing its colour,
  editing words, reopening and deleting keep no time, so they are not in it.
  The full viewer shows it as a tab: panel-tabs ['comments', 'activity'].
  Props:   annotator, theme
  Event:   select(annotation), after it was selected
-->
<script setup>
import { computed } from 'vue'
import PdfIcon from './PdfIcon.vue'
import PdfAvatar from './PdfAvatar.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator } from '../core/context.js'
import { stepWords } from '../core/activity.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
})
const emit = defineEmits(['select'])

const annotator = useAnnotator(props.annotator, '<PdfActivity>')
const internal = annotator[INTERNAL]
const state = annotator.state
const themeAttrs = useBlockTheme(props)

// ----- Days and times, in the browser's language and time zone -----
const two = (n) => String(n).padStart(2, '0')
/** The local day, as a key: '2026-12-21'. */
const dayKey = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
/** "Mon, Dec 21" (with the year when it is not this year). */
function dayName(date) {
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}
const timeName = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
const fullTime = (iso) => new Date(iso).toLocaleString()

/** The steps with their words, in one group per day (a new group each time the day changes). */
const days = computed(() => {
  const byId = new Map(internal.annotations.value.map((annotation) => [annotation.id, annotation]))
  const userId = state.user?.id ?? null
  const groups = []
  for (const step of internal.activity.value) {
    const date = new Date(step.at)
    const key = dayKey(date)
    if (groups.at(-1)?.key !== key) groups.push({ key, name: dayName(date), steps: [] })
    groups.at(-1).steps.push({
      ...step,
      ...stepWords(step, byId.get(step.annotationId), userId),
      // Stays the same when steps come in before it (the number would change)
      key: `${step.kind}:${step.annotationId}:${step.replyId ?? ''}`,
    })
  }
  return groups
})

/** A step was clicked: select its annotation and bring it into view. */
function go(step) {
  internal.act('user', () => annotator.scrollToAnnotation(step.annotationId))
  emit('select', annotator.getAnnotation(step.annotationId))
}
</script>

<template>
  <aside class="pdfpv-annotations pdfpv-activity" v-bind="themeAttrs" aria-label="Activity">
    <div class="pdfpv-annotations__header">
      <h3 class="pdfpv-annotations__title">Activity</h3>
    </div>

    <div class="pdfpv-annotations__body">
      <div v-if="!days.length" class="pdfpv-empty">
        <span class="pdfpv-empty__badge"><PdfIcon name="history" :size="22" /></span>
        <p class="pdfpv-empty__title">Nothing has happened yet</p>
        <p class="pdfpv-empty__hint">New marks and replies show here, with their time.</p>
      </div>

      <section v-for="day in days" :key="day.key" class="pdfpv-activity__day" :data-day="day.key" :aria-label="day.name">
        <h4 class="pdfpv-activity__dayname">{{ day.name }}</h4>
        <ol class="pdfpv-activity__steps">
          <li v-for="step in day.steps" :key="step.key">
            <button
              type="button"
              class="pdfpv-activity__step"
              :class="{ 'is-selected': step.annotationId === state.selectedId }"
              :data-step="step.number"
              :data-annotation-id="step.annotationId"
              :data-kind="step.kind"
              @click="go(step)"
            >
              <PdfAvatar class="pdfpv-activity__avatar" :author="step.author" :size="24" />
              <span class="pdfpv-activity__text">
                <span class="pdfpv-activity__line">
                  <span class="pdfpv-activity__words"><b>{{ step.who }}</b> {{ step.what }}</span>
                  <time class="pdfpv-activity__time" :datetime="step.at" :title="fullTime(step.at)">{{ timeName(step.at) }}</time>
                </span>
                <span v-if="step.said" class="pdfpv-activity__said">“{{ step.said }}”</span>
              </span>
            </button>
          </li>
        </ol>
      </section>
    </div>
  </aside>
</template>
