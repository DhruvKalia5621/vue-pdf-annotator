# Zoom and layouts

The library remembers the zoom and the layout, and corrects wrong values. **You** show the pages at that size and in that order.

## Zoom

```vue
<script setup>
import { ref } from 'vue'
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

const annotator = createPdfAnnotator({ src: '/my-file.pdf', initialZoom: 1 })
const state = annotator.state
const image = ref(null)

async function showPage() {
  if (!state.totalPages) return // no PDF is open yet
  image.value = await annotator.createThumbnailUrl({
    pageNumber: state.currentPage,
    maxWidth: 600 * state.scale, // 600 pixels wide at 100%
  })
}
annotator.on('document-loaded', showPage)
annotator.on('page-change', showPage)
annotator.on('zoom-change', showPage)
</script>

<template>
  <button :disabled="!state.canZoomOut" @click="annotator.zoomOut()">−</button>
  {{ Math.round(state.scale * 100) }}%
  <button :disabled="!state.canZoomIn" @click="annotator.zoomIn()">+</button>

  <img v-if="image" :src="image.url" :width="image.width" :height="image.height" alt="" />
</template>
```

| Method | What it does | You get |
| --- | --- | --- |
| `zoomIn()`, `zoomOut()` | One step of 25% | `{ mode, scale }` |
| `setZoom(1.5)` | Sets 150%. Between 0.25 (25%) and 4 (400%) | `{ mode, scale }` |
| `getZoom()` | | `{ mode, scale }` |

| State | Meaning |
| --- | --- |
| `scale` | The zoom: `1` is 100% |
| `canZoomIn`, `canZoomOut` | `false` at 400% or 25% |
| `zoomMode` | `'custom'`, `'fit-width'` or `'fit-page'` |

::: warning "Fit width" does nothing by itself here
`'fit-width'` and `'fit-page'` need our `<PdfPages>` to measure the space. In headless the scale stays 100%. Measure your own box instead, and use its width as `maxWidth`.
:::

## Layouts

```js
annotator.setLayoutMode('facing') // false if the name is wrong
```

| Layout | `state.columns` | `state.isPaged` | What you should show |
| --- | --- | --- | --- |
| `'single'` | 1 | `true` | One page |
| `'continuous'` | 1 | `false` | All pages below each other |
| `'facing'` | 2 | `true` | Two pages next to each other |
| `'continuous-facing'` | 2 | `false` | All pages, two next to each other |

This gives you the page numbers to show:

```js
import { computed } from 'vue'

const visiblePages = computed(() => {
  const { currentPage, totalPages, columns, isPaged } = annotator.state
  if (!isPaged) return Array.from({ length: totalPages }, (_, i) => i + 1) // all pages
  const first = Math.floor((currentPage - 1) / columns) * columns + 1
  return [first, first + 1].slice(0, columns).filter((page) => page <= totalPages)
})
```

## Good to know

- The layout changes what next and previous do: with two columns they move two pages.
- If you never use layouts, ignore them. The default works with one page at a time too.
- Annotations don't change with the zoom, because their positions are fractions of the page.
- Page images have at most 2048 pixels on the longest side, so a very large zoom gets blurry.
