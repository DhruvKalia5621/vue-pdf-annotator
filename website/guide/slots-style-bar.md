---
description: "Replace the style bar with your own buttons for colours, line widths and fonts, or keep ours and choose which settings it shows."
---

# Style bar

The style bar changes colours, lines and fonts. Replace it with your own using `#style-bar`.

| Slot | What it replaces | What you get |
| --- | --- | --- |
| `#style-bar` | The bar that floats over the top of the pages | `annotator`, `state` |

## You may not need the slot

| You want | Use |
| --- | --- |
| Only your own colours | `:colors="['#e11d48', '#2563eb']"` |
| Another look to start with | `:tool-styles="{ rectangle: { strokeWidth: 4 } }"` |
| No style bar | `:show-style-bar="false"` |

## A small example

These buttons change the selected annotation. When nothing is selected, they change what is drawn next:

```vue
<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const colors = ['#e11d48', '#2563eb', '#16a34a']
const colorKey = { highlight: 'fillColor', comment: 'fillColor', text: 'textColor' } // the others: strokeColor

function setColor(annotator, color) {
  const { selectedAnnotation, activeTool } = annotator.state
  const type = selectedAnnotation?.type ?? activeTool
  if (type === 'select' || type === 'text-select') return // nothing to colour
  const style = { [colorKey[type] ?? 'strokeColor']: color }

  if (!selectedAnnotation) annotator.setToolStyle(type, style)
  else if (!annotator.isAnnotationLocked(selectedAnnotation.id)) {
    annotator.updateAnnotation(selectedAnnotation.id, { appearance: style })
  }
}
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf">
      <template #style-bar="{ annotator, state }">
        <div
          v-if="state.selectedAnnotation || state.activeTool !== 'select'"
          style="display: flex; gap: 8px; padding: 8px; background: white; border-radius: 10px"
        >
          <button
            v-for="color in colors"
            :key="color"
            :style="{ background: color, width: '24px', height: '24px' }"
            :aria-label="`Colour ${color}`"
            @click="setColor(annotator, color)"
          />
        </div>
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

## Two things you can change

| What | Method |
| --- | --- |
| One annotation | `annotator.updateAnnotation(id, { appearance: { … } })` |
| The next ones of a type | `annotator.setToolStyle(type, { … })`. `null` goes back to our look |

## Which settings to show

Show only the settings that fit the type:

| Type | Settings |
| --- | --- |
| `rectangle`, `ellipse` | `strokeColor`, `strokeWidth`, `fillColor`, `fillOpacity`, `opacity` |
| `arrow` | `strokeColor`, `strokeWidth`, `startStyle`, `endStyle`, `opacity` |
| `freehand` | `strokeColor`, `strokeWidth`, `opacity` |
| `highlight` | `fillColor`, `fillOpacity`, `opacity` |
| `underline`, `strikeout`, `replace`, `insert` | `strokeColor`, `opacity` |
| `text` | `textColor`, `fontSize`, `fontFamily`, `bold`, `italic`, `textAlign`, `fillColor`, `strokeColor`, `strokeWidth`, `opacity` |
| `comment` | `fillColor`, `opacity` |

What each one means is in [Appearance](/guide/headless-appearance#what-each-setting-means).

## Line width

```vue
<template #style-bar="{ annotator, state }">
  <label v-if="state.selectedAnnotation?.type === 'rectangle'">
    Line
    <select
      :value="state.selectedAnnotation.appearance.strokeWidth"
      @change="annotator.updateAnnotation(state.selectedId, { appearance: { strokeWidth: Number($event.target.value) } })"
    >
      <option v-for="width in [1, 2, 4, 6]" :key="width" :value="width">{{ width }}</option>
    </select>
  </label>
</template>
```

## Font of a text box

```vue
<template #style-bar="{ annotator, state }">
  <template v-if="state.activeTool === 'text'">
    <button @click="annotator.setToolStyle('text', { bold: !state.toolStyles.text.bold })">Bold</button>
    <button @click="annotator.setToolStyle('text', { fontSize: state.toolStyles.text.fontSize + 2 })">Larger</button>
  </template>
</template>
```

`state.toolStyles.text` is the look of the next text box.

## Good to know

- The slot is not shown when the viewer is read-only.
- Your bar floats over the top of the pages, in the middle, and the pages do not move for it. Give it a background, as the page is behind it.
- Your bar is always there. Ours hides when there is nothing to style: use `v-if`, as in the first example, to do the same. While your `v-if` is false, no bar shows, not ours either.
- Ours changes what is drawn next, and a selected annotation only while it has no comment yet: after that, the menu next to it does. Your bar may always do both, as in the first example.
- Check `isAnnotationLocked()` as in the first example. Your code is not stopped by a lock.
- Each `updateAnnotation()` is one undo step. With a slider, save on `@change` and not on `@input`.
- The menu next to a selected annotation changes it: **Color** opens its colours and sliders. See [Menus for annotations](/guide/slots-annotation-menus).
