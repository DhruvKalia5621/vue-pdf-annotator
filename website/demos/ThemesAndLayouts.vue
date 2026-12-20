<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const theme = ref('amber')
const layout = ref('facing')
const viewer = ref(null)

// The file stays in the browser. The new PDF starts without annotations.
function openFile(event) {
  const file = event.target.files[0]
  if (!file) return
  viewer.value.instance.load(file, { annotations: [] })
}
</script>

<template>
  <p class="controls">
    <label>Open your own PDF <input type="file" accept="application/pdf" @change="openFile" /></label>
    <label>
      Theme
      <select v-model="theme">
        <option>light</option>
        <option>dark</option>
        <option>amber</option>
      </select>
    </label>
    <label>
      Layout
      <select v-model="layout">
        <option>single</option>
        <option>continuous</option>
        <option>facing</option>
        <option>continuous-facing</option>
      </select>
    </label>
  </p>

  <div style="height: 600px">
    <PdfAnnotatorViewer
      ref="viewer"
      v-model:layout-mode="layout"
      src="/quick-tour.pdf"
      title="Themes and layouts"
      :theme="theme"
      :default-show-annotations-sidebar="false"
    />
  </div>
</template>

<style scoped>
.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  margin-bottom: 12px;
}
.controls select {
  padding: 2px 8px;
  border: 1px solid #8a94a6;
  border-radius: 6px;
}
</style>
