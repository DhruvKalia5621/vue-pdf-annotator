<!--
  src/components/PdfSidebar.vue
  The full viewer's left panel: two tabs around two building blocks,
  <PdfThumbnails> and <PdfOutline>. Both find the instance themselves
  (provided by the viewer), so this component only switches tabs.
-->
<script setup>
import { ref } from 'vue'
import PdfThumbnails from './PdfThumbnails.vue'
import PdfOutline from './PdfOutline.vue'

// Which tab is open: 'thumbnails' or 'outline'.
const activeTab = ref('thumbnails')
const tabs = [
  { id: 'thumbnails', label: 'Pages' },
  { id: 'outline', label: 'Outline' },
]
</script>

<template>
  <aside class="pdfpv-sidebar" aria-label="Document navigation">
    <div class="pdfpv-tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :id="`pdfpv-tab-${tab.id}`"
        :key="tab.id"
        type="button"
        role="tab"
        class="pdfpv-tab"
        :class="{ 'is-active': activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <div class="pdfpv-sidebar__body" role="tabpanel">
      <!-- v-show (not v-if): switching tabs keeps scroll position and loaded images -->
      <PdfThumbnails v-show="activeTab === 'thumbnails'" class="pdfpv-sidebar__panel" />
      <PdfOutline v-show="activeTab === 'outline'" class="pdfpv-sidebar__panel" />
    </div>
  </aside>
</template>
