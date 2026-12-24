<!--
  playground/Blocks.vue  (the playground's /#/blocks route)
  BUILDING BLOCKS demo: the library's parts in a layout the "developer" chose.
    - our own top bar (plain buttons calling the instance's methods)
    - the library's <PdfToolbar> under it, and <PdfStyleBar> with a brand palette
    - annotation list on the LEFT, pages in the middle, thumbnails on the RIGHT
  One instance drives everything; provideAnnotator() shares it with the blocks,
  so none of them needs a :annotator prop.
-->
<script setup>
import { ref } from 'vue'
import {
  createPdfAnnotator,
  provideAnnotator,
  PdfPages,
  PdfThumbnails,
  PdfToolbar,
  PdfStyleBar,
  PdfAnnotationList,
} from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
import { START_PDF } from './pdfs.js'

const annotator = provideAnnotator(
  createPdfAnnotator({ src: START_PDF, user: { id: '7', name: 'Ana' } }),
)
const s = annotator.state

const theme = ref('light')
const lastEvent = ref('')
annotator.on('*', (name, payload, { source }) => (lastEvent.value = `${name} [${source}]`))

// For the browser tests and the console.
defineExpose({ annotator })

// Our own tool buttons: the same methods the library's toolbar uses.
const myTools = [
  { id: 'select', label: 'Select' },
  { id: 'rectangle', label: 'Box' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'text', label: 'Text' },
]
</script>

<template>
  <main class="blocks" :class="`blocks--${theme}`">
    <!-- OUR top bar: not a library component -->
    <header class="blocks__bar">
      <strong>My Proofing App</strong>
      <span class="blocks__muted">
        {{ s.isLoading ? 'Loading…' : `Page ${s.currentPage} / ${s.totalPages}` }} ·
        {{ Math.round(s.scale * 100) }}% · {{ s.annotations.length }} markups
      </span>
      <span class="blocks__spacer" />
      <button v-for="t in myTools" :key="t.id" :class="{ on: s.activeTool === t.id }" @click="annotator.setTool(t.id)">
        {{ t.label }}
      </button>
      <button @click="theme = theme === 'light' ? 'dark' : 'light'">Theme: {{ theme }}</button>
    </header>

    <!-- The library's toolbar, placed where we want it -->
    <PdfToolbar :theme="theme" />
    <!-- Only three "brand" colors: :colors limits the palette -->
    <PdfStyleBar :theme="theme" :colors="['#e11d48', '#2563eb', '#111827']" />

    <div class="blocks__grid">
      <PdfAnnotationList :theme="theme" class="blocks__left" />

      <PdfPages :theme="theme" class="blocks__pages">
        <template #loading>Opening your document…</template>
        <template #error="{ message }">Sorry: {{ message }}</template>
      </PdfPages>

      <PdfThumbnails :theme="theme" :width="110" class="blocks__right" />
    </div>

    <footer class="blocks__muted">Last event: {{ lastEvent }}</footer>
  </main>
</template>

<style>
.blocks {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: calc(100vh - 52px);
  padding: 12px 20px;
  box-sizing: border-box;
}
.blocks--dark {
  color: #e7eaf1;
  background: #0b0d12;
}
.blocks__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.blocks__bar button {
  padding: 5px 12px;
  color: inherit;
  background: #fff;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.blocks--dark .blocks__bar button {
  background: #161a22;
  border-color: #2a303c;
}
.blocks__bar button.on {
  border-color: #2f5bea;
  color: #fff;
  background: #2f5bea;
}
.blocks__spacer {
  flex: 1;
}
.blocks__muted {
  opacity: 0.7;
  font-size: 13px;
}
.blocks__grid {
  display: grid;
  flex: 1;
  grid-template-columns: 260px 1fr 150px;
  gap: 8px;
  min-height: 0;
}
.blocks__pages {
  border-radius: 10px;
  overflow: hidden;
}
.blocks__right {
  border-radius: 10px;
}
</style>
