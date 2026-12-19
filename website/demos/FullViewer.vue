<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const viewer = ref(null)
const title = ref('Sample document')
const annotations = ref([])
const theme = ref('light')
const readOnly = ref(false)

// The file stays in the browser. The new PDF starts without annotations.
function openFile(event) {
  const file = event.target.files[0]
  if (!file) return
  viewer.value.instance.load(file, { annotations: [] })
  title.value = file.name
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
    <label><input v-model="readOnly" type="checkbox" /> Read-only</label>
    <span>Annotations: {{ annotations.length }}</span>
  </p>

  <div style="height: 600px">
    <PdfAnnotatorViewer
      ref="viewer"
      v-model:annotations="annotations"
      src="/sample.pdf"
      :title="title"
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
  align-items: center;
  margin-bottom: 12px;
}
.controls select {
  padding: 2px 8px;
  border: 1px solid #8a94a6;
  border-radius: 6px;
}
</style>
