<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const theme = ref('amber')
const layout = ref('facing')
</script>

<template>
  <p class="controls">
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
      v-model:layout-mode="layout"
      src="/sample.pdf"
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
  margin-bottom: 12px;
}
.controls select {
  padding: 2px 8px;
  border: 1px solid #8a94a6;
  border-radius: 6px;
}
</style>
