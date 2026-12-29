---
description: "Replace the left panel of the viewer, with its page previews and table of contents, by one of our parts or your own list of pages."
---

# Left panel

The left panel shows small previews of the pages and the table of contents. Replace it with `#sidebar`.

| Slot | What it replaces | What you get |
| --- | --- | --- |
| `#sidebar` | The whole left panel | `annotator`, `state` |

## Use one of our parts

The quickest way is to put a [building block](/guide/building-blocks) in the slot. It finds the viewer and its theme by itself:

```vue
<script setup>
import { PdfAnnotatorViewer, PdfThumbnails } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf">
      <template #sidebar>
        <PdfThumbnails :width="90" style="width: 130px" />
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

| Part | What it shows |
| --- | --- |
| `<PdfThumbnails>` | Small previews. `width` is the width of each preview |
| `<PdfOutline>` | The table of contents, if the PDF has one |

## Your own list of pages

```vue
<PdfAnnotatorViewer src="/my-file.pdf">
  <template #sidebar="{ annotator, state }">
    <div style="width: 160px; padding: 8px">
      <button
        v-for="page in state.totalPages"
        :key="page"
        :style="{ display: 'block', fontWeight: page === state.currentPage ? 'bold' : 'normal' }"
        @click="annotator.goToPage(page)"
      >
        Page {{ page }}
        ({{ state.annotations.filter((a) => a.pageNumber === page).length }})
      </button>
    </div>
  </template>
</PdfAnnotatorViewer>
```

The number between brackets is how many annotations the page has.

## Your own previews

`createThumbnailUrl()` gives you an image of a page. Make a small component:

```vue
<!-- PagePreview.vue -->
<script setup>
import { onMounted, ref } from 'vue'

const props = defineProps(['annotator', 'page'])
const image = ref(null)

onMounted(async () => {
  image.value = await props.annotator.createThumbnailUrl({ pageNumber: props.page, maxWidth: 100 })
})
</script>

<template>
  <img v-if="image" :src="image.url" :width="image.width" :height="image.height" :alt="`Page ${page}`" />
</template>
```

Use it in the slot. The `key` makes new previews when another PDF opens:

```vue
<template #sidebar="{ annotator, state }">
  <PagePreview
    v-for="page in state.totalPages"
    :key="`${state.src}-${page}`"
    :annotator="annotator"
    :page="page"
    @click="annotator.goToPage(page)"
  />
</template>
```

All options are in [Page pictures](/guide/headless-page-pictures#options).

## Show or hide the panel

| You want | Use |
| --- | --- |
| Closed at the start | `:default-show-sidebar="false"` |
| Open and close | The button in the header. It also works for your own panel |

## Good to know

- **Give your panel a width.** The slot is as wide as what you put in it.
- It scrolls by itself when the content is too high.
- While the panel is closed it is hidden, not removed. Your component keeps its data.
- With [`load-on-demand`](/guide/large-pdfs), your own previews download each page you ask for. `<PdfThumbnails>` waits until a page has been opened.
