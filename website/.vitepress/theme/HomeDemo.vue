<!-- The full viewer on the home page: a brochure that two people are checking. -->
<script setup>
import { computed, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const { isDark } = useData()
const theme = computed(() => (isDark.value ? 'dark' : 'light'))

// On a narrow screen the side panels float over the page, so they start closed.
const isWide = window.innerWidth >= 1000

const ana = { id: 'ana', name: 'Ana' }
const tom = { id: 'tom', name: 'Tom' }

// The places fit brochure.pdf (made by website/scripts/make-brochure.mjs).
const sample = [
  {
    type: 'highlight',
    pageNumber: 1,
    geometry: { rects: [{ x: 0.4318, y: 0.2004, width: 0.0984, height: 0.0212 }] },
    content: { quote: 'solid oak' },
    author: ana,
  },
  {
    type: 'replace',
    pageNumber: 1,
    geometry: { rects: [{ x: 0.5608, y: 0.1737, width: 0.0802, height: 0.0212 }] },
    content: { quote: 'recieve', text: 'receive' },
    author: tom,
  },
  {
    type: 'comment',
    pageNumber: 1,
    geometry: { x: 0.6, y: 0.49 },
    content: { text: 'Lovely picture. Can the bench be a little bigger?' },
    author: ana,
  },
  {
    type: 'highlight',
    pageNumber: 2,
    geometry: { rects: [{ x: 0.6239, y: 0.2529, width: 0.0544, height: 0.0189 }] },
    content: { quote: '€420' },
    author: tom,
  },
  {
    type: 'rectangle',
    pageNumber: 2,
    geometry: { x: 0.85, y: 0.693, width: 0.085, height: 0.034 },
    author: tom,
  },
  {
    type: 'comment',
    pageNumber: 2,
    geometry: { x: 0.9, y: 0.69 },
    content: { text: 'The text above says €420. Which price is right?' },
    author: tom,
  },
]
const annotations = ref(sample)

// ----- The visitor's own PDF. It is read in the browser and sent nowhere. -----
const viewer = ref(null)
const fileName = ref('') // '' = the brochure is open

function openFile(event) {
  const file = event.target.files[0]
  event.target.value = '' // so the same file can be chosen again
  if (!file) return
  fileName.value = file.name
  viewer.value.instance.load(file, { annotations: [] })
}
function openSample() {
  fileName.value = ''
  viewer.value.instance.load(withBase('/brochure.pdf'), { annotations: sample })
}
</script>

<template>
  <PdfAnnotatorViewer
    ref="viewer"
    v-model:annotations="annotations"
    :src="withBase('/brochure.pdf')"
    :theme="theme"
    :user="{ id: 'visitor', name: 'You' }"
    :default-show-sidebar="isWide"
    :default-show-annotations-sidebar="isWide"
    :title="fileName || 'Spring brochure'"
  >
    <template #header-actions>
      <button v-if="fileName" type="button" class="open" @click="openSample">Back<span class="wide">&nbsp;to the sample</span></button>
      <label class="open main">
        Open your own PDF
        <input type="file" accept="application/pdf" @change="openFile" />
      </label>
    </template>
  </PdfAnnotatorViewer>
</template>

<style scoped>
.open { position: relative; display: inline-flex; align-items: center; min-height: 34px; padding: 0 14px; border: 1px solid var(--pdfpv-border); border-radius: 4px; font-size: 14px; font-weight: 600; white-space: nowrap; cursor: pointer; }
/* In the viewer's header, so in the viewer's own colours. */
.main { color: var(--pdfpv-accent-contrast); background: var(--pdfpv-accent); border-color: var(--pdfpv-accent); }
.main:hover { filter: brightness(0.92); }
.main:focus-within { outline: 2px solid var(--pdfpv-accent); outline-offset: 2px; }
/* Invisible, but still there for the keyboard and screen readers. */
input { position: absolute; width: 1px; height: 1px; opacity: 0; }
@media (max-width: 640px) {
  .open { padding: 0 10px; font-size: 13px; }
  .wide { display: none; }
}
</style>
