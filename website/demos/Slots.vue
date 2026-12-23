<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const viewer = ref(null)
const annotations = ref([])
const message = ref('')

const tools = [
  { id: 'select', label: 'Select' },
  { id: 'rectangle', label: 'Box' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'comment', label: 'Comment' },
]

function save() {
  message.value = `Annotations saved: ${annotations.value.length}`
}

// The file stays in the browser. The new PDF starts without annotations.
function openFile(event) {
  const file = event.target.files[0]
  if (!file) return
  viewer.value.instance.load(file, { annotations: [] })
}
</script>

<template>
  <p class="open">
    <label>Open your own PDF <input type="file" accept="application/pdf" @change="openFile" /></label>
  </p>

  <div style="height: 600px">
    <PdfAnnotatorViewer
      ref="viewer"
      v-model:annotations="annotations"
      src="/quick-tour.pdf"
      title="Viewer with slots"
      :panel-tabs="['annotations', 'comments']"
      :user="{ id: '7', name: 'Ana' }"
    >
      <!-- Adds a button to the header -->
      <template #header-actions>
        <span>{{ message }}</span>
        <button class="button" @click="save">Save</button>
      </template>

      <!-- Replaces the whole toolbar -->
      <template #toolbar="{ annotator, state }">
        <div class="toolbar">
          <button
            v-for="tool in tools"
            :key="tool.id"
            class="button"
            :class="{ active: state.activeTool === tool.id }"
            @click="annotator.setTool(tool.id)"
          >
            {{ tool.label }}
          </button>
          <span>Page {{ state.currentPage }} of {{ state.totalPages }}</span>
        </div>
      </template>

      <!-- Replaces one row of the annotation list -->
      <template #annotation-item="{ annotation, label, locked, select, remove }">
        <div class="row" @click="select">
          <span>{{ annotation.author?.name }}: {{ label }}, page {{ annotation.pageNumber }}</span>
          <button class="button" :disabled="locked" @click.stop="remove">Remove</button>
        </div>
      </template>

      <!-- Replaces the message of an empty list -->
      <template #empty-annotations>
        <p class="row">Nothing here yet. Choose a tool and draw.</p>
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>

<style scoped>
.open {
  margin-bottom: 12px;
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 8px 12px;
}
.row {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 8px;
}
.button {
  padding: 4px 12px;
  border: 1px solid #8a94a6;
  border-radius: 6px;
}
.button.active {
  color: #fff;
  background: #12695f;
}
</style>
