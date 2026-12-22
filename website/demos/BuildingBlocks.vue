<script setup>
import {
  createPdfAnnotator,
  provideAnnotator,
  PdfComments,
  PdfPages,
  PdfStyleBar,
  PdfThumbnails,
  PdfToolbar,
} from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

// One instance drives everything. provideAnnotator() shares it with the blocks below.
const annotator = provideAnnotator(
  createPdfAnnotator({ src: '/quick-tour.pdf', user: { id: '7', name: 'Ana' } }),
)
const state = annotator.state

// The file stays in the browser. The new PDF starts without annotations.
function openFile(event) {
  const file = event.target.files[0]
  if (file) annotator.load(file, { annotations: [] })
}
</script>

<template>
  <!-- Your own part: it uses the same instance -->
  <p class="status">
    <label>Open your own PDF <input type="file" accept="application/pdf" @change="openFile" /></label>
    Page {{ state.currentPage }} of {{ state.totalPages }} · Annotations: {{ state.annotations.length }}
    <button class="button" @click="annotator.clearAnnotations()">Remove all</button>
  </p>

  <PdfToolbar />
  <PdfStyleBar />

  <!-- Your own layout: the comments on the left, thumbnails on the right -->
  <div class="layout">
    <PdfComments default-filter="all" />
    <PdfPages />
    <PdfThumbnails :width="90" />
  </div>
</template>

<style scoped>
.status {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin-bottom: 12px;
}
.button {
  padding: 4px 12px;
  border: 1px solid #8a94a6;
  border-radius: 6px;
}
.layout {
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr) 130px;
  height: 560px;
}
@media (max-width: 700px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 220px 1fr 140px;
  }
}
</style>
