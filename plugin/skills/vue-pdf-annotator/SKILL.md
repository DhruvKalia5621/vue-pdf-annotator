---
name: vue-pdf-annotator
description: "Build with vue-pdf-annotator, a Vue 3 library that shows PDFs and lets people highlight, correct, draw and comment on them. Use when adding a PDF viewer with annotations, comments or a review step to a Vue 3 app (or to React, Angular or plain JavaScript through its headless pages), when the code already imports vue-pdf-annotator, or when saving and loading its annotations."
---

# vue-pdf-annotator

Written for **vue-pdf-annotator 0.1.0**. If the app has another version (see `node_modules/vue-pdf-annotator/package.json`), trust its types, `node_modules/vue-pdf-annotator/dist/index.d.ts`, over this page.

- The full API, with every option, method, event and slot: [api.md](api.md). It is long: read only the part you need.
- Guides and live demos: https://vue-pdf-annotator.netlify.app

## Install

```bash
npm install vue-pdf-annotator
```

- It needs **Vue 3.4 or newer**. It is tested with Vite (6, 7 and 8).
- PDF.js (`pdfjs-dist`) is installed with it. With Vite, its worker works by itself: no setup.
- Import the styles once, in every way of using it: `import 'vue-pdf-annotator/style.css'`. Without them, nothing looks right.

## Choose one of the four ways

| Way | Use it when | Main names |
| --- | --- | --- |
| **Full viewer** | A complete viewer quickly: toolbar, thumbnails, pages, comments | `<PdfAnnotatorViewer>` |
| **Viewer + slots** | The same viewer, with some parts of the app's own (toolbar, list, messages) | `<PdfAnnotatorViewer>` with slots such as `#toolbar` |
| **Building blocks** | The app's own layout, with our parts placed in it | `createPdfAnnotator()`, `provideAnnotator()`, `<PdfToolbar>`, `<PdfPages>`, `<PdfComments>` |
| **Headless** | The app's own design; also React, Angular or plain JavaScript | `createPdfAnnotator()`, then `<PdfPages>`, `mountPages()` or `renderPage()` |

When unsure, start with the full viewer. All four save annotations in the same format, so moving to another way later loses nothing.

## Full viewer

```vue
<script setup>
import { ref, watch } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

// A quick start: the browser keeps the annotations. A real app saves them on its server.
const annotations = ref(JSON.parse(localStorage.getItem('my-file') ?? '[]'))
watch(annotations, (list) => localStorage.setItem('my-file', JSON.stringify(list)))
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer
      v-model:annotations="annotations"
      src="/my-file.pdf"
      :user="{ id: '7', name: 'Ana' }"
    />
  </div>
</template>
```

- `src` is a URL (a file in the app's `public` folder is `/my-file.pdf`), a `File` the user picked, or bytes.
- `user` is the person drawing: their id and name are saved with each annotation they make.
- The viewer fills the **height** of the element around it. Without a height there, it fills the rest of the window.

Props people often need (all of them: https://vue-pdf-annotator.netlify.app/guide/full-viewer#props, or the type `PdfAnnotatorViewerProps` in the package's `dist/index.d.ts`):

| Prop | What it does |
| --- | --- |
| `theme="dark"` | `'light'` (the default), `'dark'` or `'amber'` |
| `:tools="['select', 'rectangle', 'comment']"` | Only these tools, in this order |
| `read-only` | People can look, but not draw, change or delete |
| `:panel-tabs="['annotations', 'comments']"` | Adds the list of all annotations next to the comments |
| `comment-after-draw="required"` | No shape without a comment |
| `title="Contract v2"` | Text in the header |

To control it from code, give it `ref="viewer"`: `viewer.value.instance` has every method, such as `goToPage(3)`, `setZoom('fit-width')` and `setTool('arrow')`.

## Viewer + slots

A slot replaces one part of the viewer. The parts not replaced stay.

```vue
<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf">
      <template #toolbar="{ annotator, state }">
        <button @click="annotator.prevPage()">Back</button>
        Page {{ state.currentPage }} of {{ state.totalPages }}
        <button @click="annotator.nextPage()">Next</button>
        <button @click="annotator.setTool('rectangle')">Box</button>
      </template>
    </PdfAnnotatorViewer>
  </div>
</template>
```

- Slots around the pages: `#header-actions` (adds buttons), `#toolbar`, `#style-bar`, `#find-bar`, `#replay-bar`, `#sidebar`, `#annotation-panel`, `#annotation-item`, `#empty-annotations`.
- Slots on the pages: `#loading`, `#empty`, `#error`, `#password-prompt`, `#selection-menu`, `#selection-popover`, `#text-selection-menu`, `#text-insert-menu`, `#scroll-mark`.
- A slot always replaces our part, even while it shows nothing (for example while its `v-if` is false).
- `#annotation-item` and `#empty-annotations` need the list's tab: `:panel-tabs="['annotations', 'comments']"`.
- What each slot gives: [api.md](api.md), "Viewer slots".

## Building blocks

One instance, shared with `provideAnnotator()`; the parts find it by themselves.

```vue
<script setup>
import { createPdfAnnotator, provideAnnotator, PdfToolbar, PdfPages, PdfComments } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

provideAnnotator(createPdfAnnotator({ src: '/my-file.pdf', user: { id: '7', name: 'Ana' } }))
</script>

<template>
  <PdfToolbar />
  <div style="display: flex; height: 600px">
    <PdfPages style="flex: 1" />
    <PdfComments style="width: 320px" />
  </div>
</template>
```

- The parts: `<PdfPages>`, `<PdfToolbar>`, `<PdfFindBar>`, `<PdfStyleBar>`, `<PdfThumbnails>`, `<PdfOutline>`, `<PdfAnnotationList>`, `<PdfComments>`, `<PdfReviewSummary>`, `<PdfActivity>`, `<PdfReplayBar>`.
- The pages, thumbnails, outline and lists fill their box and scroll inside it: give them, or the element around them, a height.
- A component of the app's own, inside the one that called `provideAnnotator()`, gets the same instance with `useAnnotator()`.
- Two PDFs on one page: two instances, and `:annotator="..."` on each part.

## Headless

The library opens the PDF, keeps the annotations and shows the pages. The app builds everything else.

**In a Vue template:** `annotator.state` is reactive.

```vue
<script setup>
import { createPdfAnnotator, PdfPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({ src: '/my-file.pdf', user: { id: '7', name: 'Ana' } })
const state = annotator.state
</script>

<template>
  <button @click="annotator.setTool('rectangle')">Box</button>
  <button :disabled="!state.canUndo" @click="annotator.undo()">Undo</button>
  <span>{{ state.annotations.length }} annotations</span>
  <PdfPages :annotator="annotator" style="height: 600px" />
</template>
```

**Without a Vue template** (plain JavaScript, React, Angular): `mountPages()` puts all pages into an element.

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({ src: '/my-file.pdf', user: { id: '7', name: 'Ana' } })
mountPages(annotator, { container: document.getElementById('pages') })

document.getElementById('box').onclick = () => annotator.setTool('rectangle')
annotator.on('annotations-change', (list) => console.log(list.length, 'annotations'))
```

- `renderPage()` shows one page in an element instead: `renderPage(annotator, { container, pageNumber: 1 })`, then `update({ pageNumber: 2 })` on what it returns.
- The `vue` package must be installed even in React or Angular: `npm install vue-pdf-annotator vue`.
- Outside a Vue template, read `annotator.state` when an event comes. Change things with methods only: `state` is read-only.
- **Clean up:** an instance made in a Vue component's setup is destroyed with the component. Anywhere else, call `annotator.destroy()`, for example in the cleanup of React's `useEffect` or in Angular's `ngOnDestroy`.
- **Angular** needs its own copy of the PDF.js worker, set with `configurePdfWorker()`: see https://vue-pdf-annotator.netlify.app/guide/headless-show-pages#in-angular.

## Saving annotations

**The library never saves or sends annotations anywhere.** It keeps them while the page is open and gives them to the app as plain JSON. Without code that saves them, they are gone after a reload. Annotations are stored separately, not inside the PDF file.

| Way | Get them to save | Give saved ones back |
| --- | --- | --- |
| Full viewer, slots | `v-model:annotations` (the list follows every change) | the same `v-model:annotations` |
| Any way | the `annotations-change` event, with the full list | `annotator.setAnnotations(list)` |
| Headless, building blocks | `annotator.exportAnnotations()`: a copy, ready to save | `createPdfAnnotator({ annotations })`, or `load(src, { annotations })` for another PDF |

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

const url = '/api/files/42/annotations'
const saved = await (await fetch(url)).json()
const annotator = createPdfAnnotator({ src: '/my-file.pdf', annotations: saved })

async function save() {
  await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(annotator.exportAnnotations()),
  })
}
annotator.on('annotations-change', save)
```

Saving on every change is simple; a Save button or a short delay sends less. More: [api.md](api.md), "Saved data and versions", and https://vue-pdf-annotator.netlify.app/guide/annotations.

## What people often get wrong

1. **No height** around the viewer or the pages. The viewer then fills the rest of the window; `mountPages()` makes the element as long as the whole PDF and warns in the console. A flex item also needs `min-height: 0`.
2. **No styles:** `import 'vue-pdf-annotator/style.css'` is missing.
3. **Expecting the library to save.** It doesn't: see "Saving annotations".
4. **`read-only` as security.** It only stops the user in the interface. The server must check who may change what.
5. **Server-side rendering.** Nuxt and other SSR are not supported yet. Say so, rather than promising it works.
6. **Another `pdfjs-dist` in the app,** at another version: PDFs may not open while developing (the error code `worker-mismatch`). The fix is `optimizeDeps: { exclude: ['vue-pdf-annotator'] }` in the Vite config; see [api.md](api.md), "Installing".
7. **Changing `state` directly.** Use a method: `annotator.goToPage(3)`, not `state.currentPage = 3`.

## Known limits (tell the user when they matter)

- Only Chrome is tested. Firefox, Safari and touch screens are not tested yet.
- Annotations are stored separately, not inside the PDF file.
- No server-side rendering (Nuxt) yet.
- `mountPages()` is tested in plain JavaScript, React 19 and Angular 21; `renderPage()` in plain JavaScript only.
- Thousands of annotations on one PDF are slow.
- No live collaboration: to show other people's new comments, load the newest list from the server.
