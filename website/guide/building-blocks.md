---
description: "Use the toolbar, the pages, the comments and the other parts of the viewer one by one, in your own layout, even with two PDFs on one page."
pageClass: wide-page
aside: false
---

# Building blocks

Use the parts of the viewer one by one, in your own layout, next to your own components.

[Open full screen in a new tab](/demo/building-blocks){.full-screen target="_blank"}

<div class="live-demo vp-raw"><DemoBuildingBlocks /></div>

Try it with a PDF of your own: it stays in your browser and is not uploaded anywhere.

::: details Show the code of this demo
<<< @/demos/BuildingBlocks.vue
:::

## How it works

1. **Create one instance.** It holds the PDF, the tools and the annotations.
2. **Share it** with `provideAnnotator()`.
3. **Place the parts** where you want them. They find the instance by themselves.

```vue
<script setup>
import { createPdfAnnotator, provideAnnotator, PdfPages, PdfToolbar } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = provideAnnotator(createPdfAnnotator({ src: '/my-file.pdf' }))
</script>

<template>
  <PdfToolbar />
  <PdfPages style="height: 600px" />
</template>
```

Because they share one instance, a tool chosen in `<PdfToolbar>` draws in `<PdfPages>`.

## The parts

| Component | What it shows | Its own props and events |
| --- | --- | --- |
| `<PdfPages>` | The pages, with drawing, selecting and text selection | `selection-menu`, `colors`, `comment-after-draw`, `comment-badges`, `keep-tool`, [`scroll-marks`](/guide/full-viewer#marks-on-the-scrollbar) (off by default), [`wheel-zoom`](/guide/themes-and-layouts#with-the-mouse-or-the-touchpad) |
| `<PdfToolbar>` | Pages, zoom, layout, undo and tools. A Find button while there is a `<PdfFindBar>`, and a Replay button while there is a `<PdfReplayBar>` | |
| `<PdfFindBar>` | Find in the PDF: the words, "2 of 9", the arrows and the options. See [Find in the PDF](/guide/full-viewer#find-in-the-pdf). | |
| `<PdfStyleBar>` | Colours, widths and fonts | `colors`, `floating`, `follow-selection` |
| `<PdfThumbnails>` | Small pictures of the pages | `width`, `@select` |
| `<PdfOutline>` | The table of contents of the PDF | `@select` |
| `<PdfAnnotationList>` | All annotations, page by page | `@select` |
| `<PdfComments>` | The conversations: replies, resolve, a filter, the arrows to the next open comment, a People button and a Summary button. See [Comments and replies](/guide/comments). | `default-filter`, `page-comments`, `comment-arrows`, `summary`, `person-filter`, `@select` |
| `<PdfReviewSummary>` | Every comment and text change in a window, to copy, print or save as CSV. See [The review summary](/guide/comments#the-review-summary). | `v-model:open`, `title`, `text-changes` |
| `<PdfActivity>` | What happened in the review, day by day, with who and when. See [What happened, and when](/guide/comments#what-happened-and-when). | `@select` |
| `<PdfReplayBar>` | The bar of a replay: who did what and when, Play, the steps, a slider with the days, the speed and Close. See [Replay a review](/guide/comments#replay-a-review). | |

Every part also takes `theme` (`'light'`, `'dark'` or `'amber'`) and `annotator`.

`<PdfStyleBar>` is always there, with a short hint when there is nothing to style. With `floating` it is the small bar of the full viewer instead: it shows only while there is something to style. Put it in a box over your pages with `position: absolute`. With `:follow-selection="false"` it leaves the selected annotation alone and changes only what is drawn next. The full viewer turns it off while the selected annotation has a comment, as its menu changes it then.

`<PdfFindBar>` shows only while Find is open: the toolbar's Find button, Ctrl+F in the pages, or `annotator.openFind()`. Put it where you like, for example between the toolbar and the pages. Without it, there is no Find button and Ctrl+F stays the browser's own.

`<PdfReplayBar>` shows only while a replay is on: the toolbar's Replay button, or `annotator.startReplay()`. Put it where you like, for example under the pages. Without it, there is no Replay button. During a replay, `<PdfActivity>` is the story of the review.

::: tip Give them a height
`<PdfPages>`, `<PdfThumbnails>`, `<PdfOutline>`, `<PdfAnnotationList>`, `<PdfComments>` and `<PdfActivity>` fill their box and scroll inside it. Give them, or the element around them, a height.
:::

## Add your own parts

Your own component can use the same instance. Place it inside the component that called `provideAnnotator()`:

```vue
<script setup>
import { useAnnotator } from 'vue-pdf-annotator'

const annotator = useAnnotator()
const state = annotator.state
</script>

<template>
  <button @click="annotator.prevPage()">Back</button>
  {{ state.currentPage }} / {{ state.totalPages }}
  <button @click="annotator.nextPage()">Next</button>
</template>
```

## Two PDFs on one page

Create two instances, and tell each part which one to use:

```vue
<script setup>
import { createPdfAnnotator, PdfPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const oldVersion = createPdfAnnotator({ src: '/version-1.pdf' })
const newVersion = createPdfAnnotator({ src: '/version-2.pdf' })
</script>

<template>
  <div style="display: flex; height: 600px">
    <PdfPages :annotator="oldVersion" style="flex: 1" />
    <PdfPages :annotator="newVersion" style="flex: 1" />
  </div>
</template>
```

## Slots of the parts

`<PdfPages>` has all the slots from [Slots on the pages](/guide/slots#slots-on-the-pages). `<PdfAnnotationList>` has `#item` (one row) and `#empty`. `<PdfComments>` has `#empty`.

Do you want to build every part yourself, or work without Vue templates? Go on to [Headless](/guide/headless).
