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
  During a replay it is the story of the review: titled "Replay", the step
  shown is marked and kept in view, later steps are pale, and a click goes to
  that step (nothing is selected).
  Props:   annotator, theme
  Event:   select(annotation), after it was selected (not during a replay)
-->
<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import PdfIcon from './PdfIcon.vue'
import PdfAvatar from './PdfAvatar.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useBlockTheme, useAnnotator } from '../core/context.js'
import { stepKey, stepWords } from '../core/activity.js'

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
      key: stepKey(step), // the number changes when steps come in before it
    })
  }
  return groups
})

/** A step was clicked: select its annotation and bring it into view. During a replay: show that step. */
function go(step) {
  if (replaying.value) {
    internal.userReplayTo(step.number)
    return
  }
  internal.act('user', () => annotator.scrollToAnnotation(step.annotationId))
  emit('select', annotator.getAnnotation(step.annotationId))
}

// ----- During a replay -----
const replaying = computed(() => state.replay.on)
const shownStep = computed(() => (replaying.value ? state.replay.step : 0))
const bodyRef = ref(null)
/** The step shown stays in view in the list (only the list scrolls, never the page around it). */
function keepShownInView() {
  const body = bodyRef.value
  const now = body?.querySelector('.pdfpv-activity__step.is-now')
  if (!now) return
  const room = body.getBoundingClientRect()
  const box = now.getBoundingClientRect()
  const margin = 24
  if (box.top < room.top + margin) body.scrollTop -= room.top + margin - box.top
  else if (box.bottom > room.bottom - margin) body.scrollTop += box.bottom - (room.bottom - margin)
}
watch(shownStep, () => nextTick(keepShownInView), { flush: 'post' })
onMounted(() => nextTick(keepShownInView))
</script>

<template>
  <aside class="pdfpv-annotations pdfpv-activity" :class="{ 'is-replay': replaying }" v-bind="themeAttrs" :aria-label="replaying ? 'Replay' : 'Activity'">
    <div class="pdfpv-annotations__header">
      <h3 class="pdfpv-annotations__title">{{ replaying ? 'Replay' : 'Activity' }}</h3>
    </div>

    <div ref="bodyRef" class="pdfpv-annotations__body">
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
              :class="replaying ? { 'is-now': step.number === shownStep, 'is-later': step.number > shownStep } : { 'is-selected': step.annotationId === state.selectedId }"
              :aria-current="step.number === shownStep ? 'step' : undefined"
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
