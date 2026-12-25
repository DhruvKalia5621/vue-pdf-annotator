<!--
  src/components/PdfFindBar.vue
  BUILDING BLOCK: the find bar. Type words: every match is marked on the pages
  (<PdfPages> draws them) and counted, "2 of 9"; the current one has a ring.

    <PdfToolbar />  <PdfFindBar />  <PdfPages />

  It shows only while Find is open (the toolbar's Find button, Ctrl+F in the
  pages, or annotator.openFind()), where you put it. While it is on the screen,
  the toolbar has a Find button and Ctrl+F opens it; without one, Ctrl+F stays
  the browser's own Find. The full viewer has its own, floating over the pages.

    Enter / Shift+Enter      the next / the one before (also the arrows)
    Esc, or ×                close: the marks go (the words are kept for next time)
    Match case, Whole words  "Chapter" is not "chapter"; "page" is not in "pages"

  Everything goes through the instance (annotator.find(), findNext()...), so
  your own bar can do the same: see the find() methods.
-->
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PdfIcon from './PdfIcon.vue'
import { INTERNAL } from '../core/createPdfAnnotator.js'
import { useAnnotator, useBlockTheme } from '../core/context.js'

const props = defineProps({
  annotator: { type: Object, default: null },
  theme: { type: String, default: 'light' },
})

/** How long typing must pause before the words are searched (ms). */
const TYPING_PAUSE = 200

const annotator = useAnnotator(props.annotator, '<PdfFindBar>')
const internal = annotator[INTERNAL]
const state = annotator.state
const themeAttrs = useBlockTheme(props)

const rootRef = ref(null)
const inputRef = ref(null)
/** What is in the box (searched once typing pauses). */
const words = ref(state.find.query || internal.lastFindWords())

// While on the screen, the toolbar offers Find and Ctrl+F opens this bar.
const unregister = internal.registerFindBar()

// ----- Searching while typing -----
let typingTimer = 0
const isTyping = () => typingTimer !== 0
function searchNow() {
  clearTimeout(typingTimer)
  typingTimer = 0
  if (words.value !== state.find.query) internal.userFind(words.value)
}
function onInput() {
  clearTimeout(typingTimer)
  typingTimer = setTimeout(searchNow, TYPING_PAUSE)
}
// The words changed elsewhere (find() from code, clearFind()): show them.
watch(
  () => state.find.query,
  (query) => {
    if (!isTyping() && query !== words.value) words.value = query
  },
)
onBeforeUnmount(() => {
  clearTimeout(typingTimer)
  unregister()
})

// ----- The count -----
const hasWords = computed(() => Boolean(state.find.query.trim()))
const count = computed(() => {
  if (!hasWords.value || !state.find.hasText) return ''
  if (state.find.current >= 0) return `${state.find.current + 1} of ${state.find.total}`
  if (state.find.searching) return 'Searching…'
  return state.find.total ? `${state.find.total} found` : 'No matches'
})
const isNone = computed(() => hasWords.value && state.find.hasText && !state.find.searching && state.find.total === 0)

// ----- Keys and buttons -----
function step(direction) {
  if (isTyping()) {
    searchNow() // Enter right after typing: search those words first
    return
  }
  internal.userFindStep(direction)
}
function close() {
  clearTimeout(typingTimer)
  typingTimer = 0
  // Back to the viewer, so its keys (Delete, Esc...) keep working.
  const viewer = rootRef.value?.closest('.pdfpv')
  internal.userCloseFind()
  viewer?.focus({ preventScroll: true })
}
function onKeydown(event) {
  if (event.isComposing) return // still typing with an input method (Japanese, Chinese...): Enter is theirs
  if (event.key === 'Enter') {
    event.preventDefault()
    step(event.shiftKey ? -1 : 1)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    close()
  } else if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f') {
    event.preventDefault() // Ctrl+F again: the words stay, selected
    inputRef.value?.select()
  }
}
function setOption(name, value) {
  clearTimeout(typingTimer)
  typingTimer = 0
  internal.userFind(words.value, { [name]: value })
}

// ----- Ready to type when it opens (and at every Ctrl+F) -----
function focusInput() {
  nextTick(() => {
    inputRef.value?.focus({ preventScroll: true })
    inputRef.value?.select()
  })
}
onMounted(() => state.find.open && focusInput())
watch(
  () => state.find.open,
  (open) => {
    if (open) return focusInput()
    // Closed elsewhere (the toolbar, closeFind()): words still waiting are not searched any more.
    clearTimeout(typingTimer)
    typingTimer = 0
  },
  { flush: 'post' },
)
watch(internal.findFocus, focusInput, { flush: 'post' })
</script>

<template>
  <div v-if="state.find.open" ref="rootRef" class="pdfpv-findbar" v-bind="themeAttrs" role="search" @keydown="onKeydown">
    <div class="pdfpv-findbar__row">
      <label class="pdfpv-findbar__field">
        <PdfIcon name="search" :size="16" />
        <input
          ref="inputRef"
          v-model="words"
          class="pdfpv-findbar__input"
          type="text"
          spellcheck="false"
          autocomplete="off"
          aria-label="Find in the PDF"
          placeholder="Find in the PDF"
          @input="onInput"
        />
        <span class="pdfpv-findbar__count" :class="{ 'is-none': isNone }" aria-live="polite">{{ count }}</span>
      </label>
      <button
        type="button"
        class="pdfpv-iconbtn"
        title="Previous match (Shift+Enter)"
        aria-label="Previous match"
        data-find="previous"
        :disabled="!state.find.total"
        @click="step(-1)"
      >
        <PdfIcon name="chevron-up" />
      </button>
      <button
        type="button"
        class="pdfpv-iconbtn"
        title="Next match (Enter)"
        aria-label="Next match"
        data-find="next"
        :disabled="!state.find.total"
        @click="step(1)"
      >
        <PdfIcon name="chevron-down" />
      </button>
      <button type="button" class="pdfpv-iconbtn" title="Close (Esc)" aria-label="Close find" data-find="close" @click="close">
        <PdfIcon name="x" />
      </button>
    </div>
    <p v-if="!state.find.hasText" class="pdfpv-findbar__note">
      <PdfIcon name="info" :size="15" />
      <span>This PDF has no text to search. It may be a scan: a picture of the pages.</span>
    </p>
    <div v-else class="pdfpv-findbar__options">
      <label class="pdfpv-findbar__option">
        <input type="checkbox" data-find="match-case" :checked="state.find.matchCase" @change="setOption('matchCase', $event.target.checked)" />
        Match case
      </label>
      <label class="pdfpv-findbar__option">
        <input type="checkbox" data-find="whole-words" :checked="state.find.wholeWords" @change="setOption('wholeWords', $event.target.checked)" />
        Whole words
      </label>
    </div>
  </div>
</template>
