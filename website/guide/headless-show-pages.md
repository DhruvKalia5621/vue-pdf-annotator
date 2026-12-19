# Show pages

Headless gives you each page as an image. You decide the size and where it goes.

## A small example

```vue
<script setup>
import { ref } from 'vue'
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

const annotator = createPdfAnnotator({ src: '/my-file.pdf' })
const image = ref(null)

async function showPage() {
  const pageNumber = annotator.state.currentPage
  const result = await annotator.createThumbnailUrl({ pageNumber, maxWidth: 800 })
  if (pageNumber === annotator.state.currentPage) image.value = result // still on this page?
}
annotator.on('document-loaded', showPage)
annotator.on('page-change', showPage)
</script>

<template>
  <img v-if="image" :src="image.url" :width="image.width" :height="image.height" alt="" />
</template>
```

The name says "thumbnail", but you can ask for any size, also a large page.

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `pageNumber` | | The page, starting at 1. Always needed |
| `maxWidth`, `maxHeight` | `maxWidth: 132` | The page is made to fit inside this size and keeps its shape |
| `pixelRatio` | The screen's, up to 2 | Sharpness: image pixels for each screen pixel |
| `type` | `'image/png'` | Or `'image/jpeg'` or `'image/webp'`, for smaller images |
| `quality` | `0.85` | From 0 to 1, for jpeg and webp |
| `signal` | | An `AbortSignal`, to stop waiting for an image you no longer need |

## What you get

| Field | Meaning |
| --- | --- |
| `url` | Put it in `<img src>` |
| `width`, `height` | The size to show it at |
| `pixelWidth`, `pixelHeight` | The real size of the image |
| `blob`, `type` | The image itself |
| `revoke()` | Frees the image now. Otherwise it is freed when another PDF opens |

`renderThumbnail()` takes the same options and gives you only the `blob`, for example to upload it.

## Put annotations on top

Place an SVG over the image. All positions are saved as **fractions of the page**: `0` is the left or top, `1` is the right or bottom. So multiply them by the size of the image:

```vue
<div style="position: relative">
  <img :src="image.url" :width="image.width" :height="image.height" alt="" />
  <svg
    :viewBox="`0 0 ${image.width} ${image.height}`"
    style="position: absolute; inset: 0; width: 100%; height: 100%"
  >
    <rect
      v-for="a in boxes"
      :key="a.id"
      :x="a.geometry.x * image.width"
      :y="a.geometry.y * image.height"
      :width="a.geometry.width * image.width"
      :height="a.geometry.height * image.height"
      :stroke="a.appearance.strokeColor"
      fill="none"
    />
  </svg>
</div>
```

`boxes` are the rectangles of this page:

```js
import { computed } from 'vue'

const boxes = computed(() =>
  annotator.state.annotations.filter(
    (a) => a.type === 'rectangle' && a.pageNumber === annotator.state.currentPage,
  ),
)
```

The demo in [Tools and drawing](/guide/headless-tools) shows how to draw every type.

## Small previews

Ask for all pages at once. Two are drawn at the same time, and the rest wait their turn:

```js
const previews = await Promise.all(
  Array.from({ length: annotator.state.totalPages }, (_, i) =>
    annotator.createThumbnailUrl({ pageNumber: i + 1, maxWidth: 120 }),
  ),
)
```

For a long PDF, ask for a preview only when it comes into view, and stop when it leaves:

```js
const controller = new AbortController()
annotator
  .createThumbnailUrl({ pageNumber: 12, maxWidth: 120, signal: controller.signal })
  .then((preview) => (img.src = preview.url))
  .catch((error) => {
    if (error.name !== 'AbortError') console.error(error)
  })

controller.abort() // the preview left the screen
```

## When it goes wrong

`createThumbnailUrl()` fails with one of these codes in `error.code`:

| Code | Why |
| --- | --- |
| `no-document` | No PDF is open yet. Wait for `document-loaded` |
| `invalid-page` | This page does not exist |
| `document-changed` | Another PDF was opened meanwhile. You can ignore it |
| `render-failed` | The page could not be drawn |

## Good to know

- **The text can't be selected,** because the page is an image.
- **The longest side is at most 2048 pixels.** Very large zoom gets blurry.
- Asking for the same page and size again is instant. The last 100 images are remembered.
- Annotations are not on the image. You draw them on top.
- Do you need sharp zoom or text selection? Use `<PdfPages>` with your own design around it. See [Building blocks](/guide/building-blocks).
