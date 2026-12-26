<!--
  src/components/PdfReplayBar.vue
  BUILDING BLOCK: the bar of a replay. The review is played back one step at a
  time (src/core/activity.js): the pages show the annotations as they were then.

    <PdfToolbar />  <PdfPages />  <PdfReplayBar />

  It shows only while a replay is on (the toolbar's Replay button, or
  annotator.startReplay()), where you put it. While it is on the screen, the
  toolbar has a Replay button; without one, there is none. The full viewer has
  its own, floating at the bottom of the pages.

    Top line      who did what ("Sam drew an ellipse on page 4"), what was said, when
    Play / Pause  about one step a second at 1×; it stops at the last step
    ‹ ›           the step before, the next step
    The slider    a tick for each step, the day names under it; drag it or use its keys
    "10 of 16"    the step shown
    1×            the speed: 1×, 2×, 4×
    ×             end the replay (Esc too)

  The keys while it is on: Space plays or pauses, ← and → step, Esc ends it.
  Everything goes through the instance (replayTo(), playReplay()...), so your
  own bar can do the same.
-->
<script setup>
import { computed, onBeforeUnmount } from 'vue'
import PdfIcon from './PdfIcon.vue'
import PdfAvatar from './PdfAvatar.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useAnnotator, useBlockTheme } from '../core/context.js'
import { stepWords } from '../core/activity.js'
import { handleReplayKey } from '../utils/annotationKeys.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
})

/** Ticks for at most this many steps (more would be one grey line). */
const MAX_TICKS = 100
/** Day names closer than this (part of the slider) would overlap: only the busier day keeps its name. */
const DAY_GAP = 0.22

const annotator = useAnnotator(props.annotator, '<PdfReplayBar>')
const internal = annotator[INTERNAL]
const state = annotator.state
const themeAttrs = useBlockTheme(props)

// The toolbar's Replay button shows while a bar is on the screen
const unregister = internal.registerReplayBar()
onBeforeUnmount(unregister)

const replay = computed(() => state.replay)
const steps = computed(() => internal.activity.value)
const step = computed(() => (replay.value.on ? (steps.value[replay.value.step - 1] ?? null) : null))
const words = computed(() => {
  if (!step.value) return null
  const annotation = internal.annotations.value.find((item) => item.id === step.value.annotationId) ?? null
  return stepWords(step.value, annotation, state.user?.id ?? null)
})

// ----- Days and times, in the browser's language and time zone -----
const dayName = (date) =>
  date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
const dayKey = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
const when = computed(() => {
  if (!step.value) return ''
  const date = new Date(step.value.at)
  return `${dayName(date)}, ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
})
const fullTime = computed(() => (step.value ? new Date(step.value.at).toLocaleString() : ''))

// ----- The slider: where each step is (0 to 1), the ticks, the days -----
const fraction = (index) => (steps.value.length > 1 ? index / (steps.value.length - 1) : 0)
/** As the slider's thumb (14px wide) places a value: inside half a thumb at both ends. */
const at = (f) => ({ left: `calc(7px + (100% - 14px) * ${f})` })
const ticks = computed(() => (steps.value.length <= MAX_TICKS ? steps.value.map((_, index) => fraction(index)) : []))
const fill = computed(() => ({ width: `calc((100% - 14px) * ${fraction(replay.value.step - 1)})` }))
/** The first step of each day: its name under it, and a cut before it (not before the first). */
const days = computed(() => {
  const found = []
  steps.value.forEach((item, index) => {
    const date = new Date(item.at)
    const key = dayKey(date)
    if (found.at(-1)?.key === key) found.at(-1).steps++
    else found.push({ key, name: dayName(date), f: fraction(index), cut: index ? fraction(index - 0.5) : null, steps: 1 })
  })
  const named = []
  for (const day of found) {
    const last = named.at(-1)
    if (!last || day.f - last.f >= DAY_GAP) named.push(day)
    else if (day.steps > last.steps) named[named.length - 1] = day // further from the one before, so it fits
  }
  for (const day of found) day.named = named.includes(day)
  return found
})
const valueText = computed(() => (words.value ? `Step ${replay.value.step} of ${replay.value.total}: ${words.value.who} ${words.value.what}` : ''))

const onSlide = (event) => internal.userReplayTo(Number(event.target.value))
const onKeydown = (event) => handleReplayKey(event, internal)
</script>

<template>
  <div v-if="replay.on && step" class="pdfpv-replaybar" v-bind="themeAttrs" role="group" aria-label="Replay" @keydown="onKeydown">
    <p class="pdfpv-replaybar__say">
      <PdfAvatar class="pdfpv-replaybar__avatar" :author="step.author" :size="22" />
      <span class="pdfpv-replaybar__line">
        <span class="pdfpv-replaybar__words"><b>{{ words.who }}</b> {{ words.what }}</span>
        <span v-if="words.said" class="pdfpv-replaybar__said">“{{ words.said }}”</span>
      </span>
      <time class="pdfpv-replaybar__when" :datetime="step.at" :title="fullTime">{{ when }}</time>
    </p>

    <div class="pdfpv-replaybar__controls">
      <button
        type="button"
        class="pdfpv-replaybar__play"
        :class="{ 'is-playing': replay.playing }"
        data-action="play"
        :aria-label="replay.playing ? 'Pause' : 'Play'"
        :title="replay.playing ? 'Pause (Space)' : 'Play (Space)'"
        @click="internal.userTogglePlay()"
      >
        <PdfIcon :name="replay.playing ? 'pause' : 'play'" :size="18" />
      </button>
      <button type="button" class="pdfpv-iconbtn" data-action="previous" aria-label="Previous step" title="Previous step (←)" :disabled="replay.step <= 1" @click="internal.userStepReplay(-1)">
        <PdfIcon name="chevron-left" :size="18" />
      </button>
      <button type="button" class="pdfpv-iconbtn" data-action="next" aria-label="Next step" title="Next step (→)" :disabled="replay.step >= replay.total" @click="internal.userStepReplay(1)">
        <PdfIcon name="chevron-right" :size="18" />
      </button>

      <div class="pdfpv-replaybar__track">
        <div class="pdfpv-replaybar__rail" aria-hidden="true">
          <span class="pdfpv-replaybar__fill" :style="fill" />
          <span v-for="(f, index) in ticks" :key="index" class="pdfpv-replaybar__tick" :class="{ 'is-past': index < replay.step }" :style="at(f)" />
          <span v-for="day in days.filter((d) => d.cut !== null)" :key="`cut-${day.key}`" class="pdfpv-replaybar__daycut" :style="at(day.cut)" />
        </div>
        <input
          class="pdfpv-replaybar__slider"
          type="range"
          min="1"
          :max="replay.total"
          step="1"
          :value="replay.step"
          aria-label="Step"
          :aria-valuetext="valueText"
          @input="onSlide"
        />
        <div class="pdfpv-replaybar__days" aria-hidden="true">
          <span v-for="day in days.filter((d) => d.named)" :key="day.key" class="pdfpv-replaybar__day" :class="{ 'is-end': day.f > 0.75 }" :style="at(day.f)">{{ day.name }}</span>
        </div>
      </div>

      <span class="pdfpv-replaybar__count">{{ replay.step }} of {{ replay.total }}</span>
      <button type="button" class="pdfpv-replaybar__speed" data-action="speed" :aria-label="`Speed ${replay.speed}×`" title="Speed: 1×, 2× or 4×" @click="internal.userNextSpeed()">
        {{ replay.speed }}×
      </button>
      <button type="button" class="pdfpv-iconbtn" data-action="close" aria-label="Close the replay" title="Close the replay (Esc)" @click="internal.userStopReplay()">
        <PdfIcon name="x" :size="18" />
      </button>
    </div>
  </div>
</template>
