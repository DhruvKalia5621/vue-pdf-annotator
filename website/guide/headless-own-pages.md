---
description: "For a very special design: show a picture of each page and draw the annotations, the drawing with the mouse and the text marks yourself."
pageClass: wide-page
aside: false
---

# Draw the pages yourself

For a very special design you can show a picture of each page, and draw everything on top yourself.

::: warning Most apps don't need this
[`mountPages()`](/guide/headless-show-pages) gives you sharp pages with drawing and text selection. Here, all of that is your work, and the text in a picture can't be selected.
:::

This demo is made only of a picture and plain SVG. Choose a tool and draw on the page:

<div class="live-demo vp-raw"><DemoHeadlessDrawing /></div>

::: details Show the code of this demo
<<< @/demos/HeadlessDrawing.vue
:::

## Show a picture of the page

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

All options are in [Page pictures](/guide/headless-page-pictures#options).

## Put annotations on top

Positions are saved as **fractions of the page**: `0` is the left or top, `1` is the right or bottom. So multiply them by the size of the picture:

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

Drawing every type? Skip page comments (`type: 'page-comment'`): they belong to a page but have no place on it, so their `geometry` is `null`.

## Draw with the mouse

`setTool()` only remembers the tool. You turn the movements of the mouse into an annotation:

```js
/** Where the mouse is on the page: 0 to 1. */
function position(event) {
  const box = event.currentTarget.getBoundingClientRect()
  return {
    x: (event.clientX - box.left) / box.width,
    y: (event.clientY - box.top) / box.height,
  }
}

let start = null

function down(event) {
  start = position(event)
}

function up(event) {
  const end = position(event)
  annotator.addAnnotation({
    type: 'rectangle',
    pageNumber: annotator.state.currentPage,
    geometry: {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x),
      height: Math.abs(start.y - end.y),
    },
    appearance: annotator.getToolStyle('rectangle'),
    author: { id: '7', name: 'Ana' },
  })
}
```

Put `down` and `up` on the box around your picture: `@pointerdown="down" @pointerup="up"`.

| Type | What the user does | The `geometry` you make |
| --- | --- | --- |
| `rectangle`, `ellipse` | Drags a box | `{ x, y, width, height }` |
| `arrow` | Drags from tail to tip | `{ points: [start, end] }` |
| `freehand` | Draws a line | `{ points: [all points] }` |
| `text` | Drags a box | `{ x, y, width, height }`, and `content: { text }` |
| `comment` | Clicks | `{ x, y }`, the tip of the pin, and `content: { text }` |
| Text marks | Drags over words | See [Add marks from your code](/guide/headless-text-marks#add-marks-from-your-code) |

## Draw the text marks

| Type | What to draw |
| --- | --- |
| `highlight` | Each box, filled with `fillColor` and `fillOpacity`. Use `mix-blend-mode: multiply`, so the words stay dark |
| `underline` | A thin line near the bottom of each box, in `strokeColor` |
| `strikeout` | A thin line through the middle of each box |
| `replace` | The same line, and the new words above it |
| `insert` | A small `‸` between the words, and the new words below it |

To put the line in the same place as our own pages:

```js
function bar(rect, type) {
  const from = type === 'underline' ? 0.86 : 0.48 // how far down the box
  return { x: rect.x, width: rect.width, y: rect.y + rect.height * from, height: rect.height * 0.08 }
}
```

## Zoom and layouts

You show the pages at the size and in the order of the state:

| State | What you do |
| --- | --- |
| `scale` | Ask for a larger picture: `maxWidth: 600 * annotator.state.scale` |
| `columns` | `2`: show two pages next to each other |
| `isPaged` | `false`: show all pages below each other |

`'fit-width'` and `'fit-page'` do nothing by themselves here. Measure your own box, and use its width as `maxWidth`.

**Font size.** It is saved in PDF points, not in screen pixels. A US Letter page is 612 points wide and A4 is 595. On a Letter page, show the text at this size:

```js
const pixels = (a.appearance.fontSize * image.width) / 612
```

The library does not tell you the size of the page in points, so you have to know it.

## Good to know

- **Give `author` and `appearance` yourself.** Only our own pages fill them in.
- **A click without a drag** makes a box of zero size. It is refused and you get `null`.
- **`readOnly` and locks don't stop your code.** Ask `isAnnotationLocked()` before you change something.
- `getAnnotationRect()`, `trackAnnotationRect()` and `scrollToAnnotation()` need our pages on the screen.
- Keyboard shortcuts, moving, resizing and scrolling are yours to build.
- What you draw can also be opened in our viewer, and the other way round.
