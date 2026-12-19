<!-- The full viewer on the home page, with a few annotations to look at. -->
<script setup>
import { computed, ref } from 'vue'
import { useData } from 'vitepress'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
import samplePdf from '../../../public/sample.pdf?url'

const { isDark } = useData()
const theme = computed(() => (isDark.value ? 'dark' : 'light'))

// On a narrow screen the side panels float over the page, so they start closed.
const isWide = window.innerWidth >= 1000

const ana = { id: 'ana', name: 'Ana' }
const annotations = ref([
  {
    type: 'rectangle',
    pageNumber: 1,
    geometry: { x: 0.085, y: 0.07, width: 0.31, height: 0.052 },
    author: ana,
  },
  {
    type: 'highlight',
    pageNumber: 1,
    geometry: { rects: [{ x: 0.101, y: 0.18, width: 0.641, height: 0.016 }] },
    content: { quote: 'Placeholder text so you can see the page render, zoom and scroll.' },
    author: ana,
  },
  {
    type: 'comment',
    pageNumber: 1,
    geometry: { x: 0.8, y: 0.2 },
    content: { text: 'Can we use the real text here?' },
    author: ana,
  },
])
</script>

<template>
  <PdfAnnotatorViewer
    v-model:annotations="annotations"
    :src="samplePdf"
    :theme="theme"
    :user="{ id: 'visitor', name: 'You' }"
    :default-show-sidebar="isWide"
    :default-show-annotations-sidebar="isWide"
    title="Sample document"
  />
</template>
