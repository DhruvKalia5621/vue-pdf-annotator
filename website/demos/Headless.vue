<script setup>
import { computed, ref } from 'vue'
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

const user = { id: '7', name: 'Ana' }
const annotator = createPdfAnnotator({ src: '/sample.pdf', user })
const state = annotator.state

// ----- The page, as an image -----
const pageImage = ref('')
const message = ref('')
async function showPage() {
  if (!state.totalPages) return // no PDF is open
  const pageNumber = state.currentPage
  try {
    const image = await annotator.createThumbnailUrl({ pageNumber, maxWidth: 560 })
    if (pageNumber === state.currentPage) pageImage.value = image.url // still on this page?
  } catch (error) {
    if (error.code !== 'document-changed') message.value = error.message // another PDF was opened: fine
  }
}
annotator.on('document-loaded', () => {
  message.value = ''
  showPage()
})
annotator.on('page-change', showPage)
annotator.on('error', (error) => (message.value = error.message))

// ----- Another PDF -----
// The file stays in the browser. The new PDF starts without annotations.
function openFile(event) {
  const file = event.target.files[0]
  if (!file) return
  pageImage.value = ''
  annotator.load(file, { annotations: [] })
}

// A protected PDF waits for its password
const password = ref('')
function unlock() {
  annotator.submitPassword(password.value)
  password.value = ''
}

// ----- Our own drawing: drag to make a rectangle -----
const start = ref(null)
const end = ref(null)

/** Where the pointer is, as a fraction of the page (0 to 1). */
function position(event) {
  const page = event.currentTarget.getBoundingClientRect()
  const clamp = (value) => Math.min(Math.max(value, 0), 1)
  return {
    x: clamp((event.clientX - page.left) / page.width),
    y: clamp((event.clientY - page.top) / page.height),
  }
}

const draft = computed(() => {
  if (!start.value) return null
  return {
    x: Math.min(start.value.x, end.value.x),
    y: Math.min(start.value.y, end.value.y),
    width: Math.abs(start.value.x - end.value.x),
    height: Math.abs(start.value.y - end.value.y),
  }
})

function down(event) {
  event.currentTarget.setPointerCapture(event.pointerId)
  start.value = end.value = position(event)
}
function move(event) {
  if (start.value) end.value = position(event)
}
function up() {
  const box = draft.value
  start.value = null
  if (!box || box.width < 0.01 || box.height < 0.01) return // only a click
  annotator.addAnnotation({
    type: 'rectangle',
    pageNumber: state.currentPage,
    geometry: box,
    author: user,
  })
}

const onThisPage = computed(() => state.annotations.filter((a) => a.pageNumber === state.currentPage))
</script>

<template>
  <div class="bar">
    <label>Open your own PDF <input type="file" accept="application/pdf" @change="openFile" /></label>
  </div>
  <p v-if="message" class="bar">{{ message }}</p>
  <form v-if="state.passwordPrompt" class="bar" @submit.prevent="unlock">
    <label>Password <input v-model="password" type="password" /></label>
    <button>Open</button>
  </form>

  <div class="bar">
    <button :disabled="!state.canGoPrev" @click="annotator.prevPage()">Previous</button>
    <span>Page {{ state.currentPage }} of {{ state.totalPages }}</span>
    <button :disabled="!state.canGoNext" @click="annotator.nextPage()">Next</button>
    <button :disabled="!state.canUndo" @click="annotator.undo()">Undo</button>
    <button :disabled="!state.canRedo" @click="annotator.redo()">Redo</button>
  </div>

  <div class="columns">
    <div class="page" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="start = null">
      <img v-if="pageImage" :src="pageImage" alt="" draggable="false" />
      <!-- viewBox 0 0 1 1: the saved fractions are the SVG coordinates -->
      <svg viewBox="0 0 1 1" preserveAspectRatio="none">
        <rect
          v-for="a in onThisPage"
          :key="a.id"
          :x="a.geometry.x"
          :y="a.geometry.y"
          :width="a.geometry.width"
          :height="a.geometry.height"
          :stroke="a.appearance.strokeColor"
        />
        <rect v-if="draft" v-bind="draft" stroke="#2563eb" />
      </svg>
    </div>

    <ul class="list">
      <li v-if="!state.annotations.length">Drag on the page to draw a box.</li>
      <li v-for="a in state.annotations" :key="a.id">
        Box on page {{ a.pageNumber }}
        <button @click="annotator.deleteAnnotation(a.id)">Delete</button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}
button,
input[type='password'] {
  padding: 4px 12px;
  border: 1px solid #8a94a6;
  border-radius: 6px;
}
button:disabled {
  opacity: 0.4;
}
.columns {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}
.page {
  position: relative;
  flex: 0 1 560px;
  align-self: flex-start;
  min-height: 200px;
  border: 1px solid #8a94a6;
  cursor: crosshair;
  touch-action: none;
  user-select: none; /* dragging draws; it must not select the image */
}
.page img {
  display: block;
  width: 100%;
}
.page svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.page rect {
  fill: transparent;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
.list {
  flex: 1 1 200px;
  padding: 0;
  list-style: none;
}
.list li {
  margin-bottom: 8px;
}
</style>
