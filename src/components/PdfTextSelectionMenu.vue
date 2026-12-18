<!--
  src/components/PdfTextSelectionMenu.vue
  The BUILT-IN buttons of the menu over text picked with the Select text tool:

    [🖍 Highlight] [U Underline] [S Strikeout] [Replace]

  <PdfPages> places it and does the work; developers can replace these
  buttons with the #text-selection-menu slot (the box stays).
-->
<script setup>
import PdfIcon from './PdfIcon.vue'

defineProps({
  highlight: { type: Function, required: true },
  underline: { type: Function, required: true },
  strikeout: { type: Function, required: true },
  replace: { type: Function, required: true },
})

const MARKS = [
  { action: 'highlight', icon: 'highlighter', label: 'Highlight' },
  { action: 'underline', icon: 'underline', label: 'Underline' },
  { action: 'strikeout', icon: 'strikeout', label: 'Strikeout' },
  { action: 'replace', icon: 'text-replace', label: 'Replace' },
]
</script>

<template>
  <div class="pdfpv-selmenu__row">
    <button
      v-for="mark in MARKS"
      :key="mark.action"
      type="button"
      class="pdfpv-selmenu__btn"
      :data-text-action="mark.action"
      @click="$props[mark.action]()"
    >
      <PdfIcon :name="mark.icon" :size="16" />
      <span>{{ mark.label }}</span>
    </button>
  </div>
</template>
