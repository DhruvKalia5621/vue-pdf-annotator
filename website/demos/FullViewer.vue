<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotations = ref([])
const theme = ref('light')
const readOnly = ref(false)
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
    <label><input v-model="readOnly" type="checkbox" /> Read-only</label>
    <span>Annotations: {{ annotations.length }}</span>
  </p>

  <div style="height: 600px">
    <PdfAnnotatorViewer
      v-model:annotations="annotations"
      src="/sample.pdf"
      title="Sample document"
      :user="{ id: '7', name: 'Ana' }"
      :theme="theme"
      :read-only="readOnly"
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
