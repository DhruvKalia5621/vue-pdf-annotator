---
description: "Add your own buttons to the header of the viewer, or build your own toolbar for the pages, the zoom, the layouts and the tools."
---

# Header and toolbar

Add your own buttons to the header, or build your own toolbar.

| Slot | What it does | What you get |
| --- | --- | --- |
| `#header-actions` | **Adds** something on the right of the header | Nothing |
| `#toolbar` | **Replaces** the whole toolbar | `annotator`, `state` |

## Add a button to the header

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotations = ref([])

function save() {
  console.log('Save these:', annotations.value)
}
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer v-model:annotations="annotations" src="/my-file.pdf">
      <template #header-actions>
        <button @click="save">Save</button>
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

## Your own toolbar

Your toolbar replaces all of ours, so put in everything your users need. Copy the parts you want:

```vue
<PdfAnnotatorViewer src="/my-file.pdf">
  <template #toolbar="{ annotator, state }">
    <div class="my-toolbar">
      <!-- Pages -->
      <button :disabled="!state.canGoPrev" @click="annotator.prevPage()">Previous</button>
      <span>{{ state.currentPage }} / {{ state.totalPages }}</span>
      <button :disabled="!state.canGoNext" @click="annotator.nextPage()">Next</button>

      <!-- Zoom -->
      <button :disabled="!state.canZoomOut" @click="annotator.zoomOut()">−</button>
      <span>{{ Math.round(state.scale * 100) }}%</span>
      <button :disabled="!state.canZoomIn" @click="annotator.zoomIn()">+</button>
      <button @click="annotator.setZoom('fit-width')">Fit width</button>

      <!-- Tools -->
      <button
        v-for="tool in state.tools"
        :key="tool"
        :class="{ active: state.activeTool === tool }"
        :disabled="state.readOnly && tool !== 'select'"
        @click="annotator.setTool(tool)"
      >
        {{ tool }}
      </button>

      <!-- Undo -->
      <button :disabled="!state.canUndo || state.readOnly" @click="annotator.undo()">Undo</button>
      <button :disabled="!state.canRedo || state.readOnly" @click="annotator.redo()">Redo</button>
    </div>
  </template>
</PdfAnnotatorViewer>
```

## Pages

| You want | Use |
| --- | --- |
| Next, previous | `annotator.nextPage()`, `annotator.prevPage()` |
| A page number | `annotator.goToPage(5)` |
| First, last | `annotator.goToPage(1)`, `annotator.goToPage(state.totalPages)` |
| Turn buttons off | `state.canGoPrev`, `state.canGoNext` |

## Zoom and layout

| You want | Use |
| --- | --- |
| One step | `annotator.zoomIn()`, `annotator.zoomOut()` |
| A fixed zoom | `annotator.setZoom(1.5)` is 150% |
| Follow the size of the window | `annotator.setZoom('fit-width')` or `'fit-page'` |
| Show the zoom | `Math.round(state.scale * 100)` |
| Another layout | `annotator.setLayoutMode('facing')`. See [Page layouts](/guide/themes-and-layouts#page-layouts) |

## Tools

`state.tools` is the list of tools you offer. Choose them with the [`tools`](/guide/tools#choose-which-tools-to-offer) prop, and your toolbar follows.

| Tool | Makes |
| --- | --- |
| `select` | Nothing: it selects, moves and resizes |
| `rectangle`, `ellipse`, `arrow`, `freehand` | Shapes |
| `text-select` | Asks after selecting words: highlight, underline, strikeout or replace. After a click between words: insert |
| `highlight`, `underline`, `strikeout` | That mark at once, without asking |
| `replace`, `insert` | Asks for the new words at once |
| `text` | A text box |
| `comment` | A pin with a note |

`highlight`, `underline`, `strikeout`, `replace` and `insert` are only in `state.tools` when you name them in the `tools` prop. `setTool('highlight')` also works without that.

## Give it our colours

Your toolbar can use the colours of the theme, so it fits in light, dark and amber:

```css
.my-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  color: var(--pdfpv-text);
  background: var(--pdfpv-surface);
  border-bottom: 1px solid var(--pdfpv-border);
}
.my-toolbar .active {
  color: var(--pdfpv-accent-contrast);
  background: var(--pdfpv-accent);
}
```

All names are in [Use your own colours](/guide/themes-and-layouts#use-your-own-colours).

## Good to know

- **What you call on `annotator` counts as your code,** also when the user clicks your button. So events say `source: 'api'`, and read-only does not stop it. That is why the example turns Undo off with `state.readOnly`.
- The buttons that show and hide the panels are in the header. They stay.
- No toolbar at all? Give an empty slot: `<template #toolbar></template>`.
- With your own toolbar, the header shows the number of pages ("5 pages"). Ours shows it next to the page number ("of 5").
- Keyboard shortcuts such as Ctrl+Z and Delete keep working.
