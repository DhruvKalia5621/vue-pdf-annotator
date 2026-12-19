# Move between pages

Build your own page buttons, page number box and progress text.

## A small example

```vue
<script setup>
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

const annotator = createPdfAnnotator({ src: '/my-file.pdf' })
const state = annotator.state
</script>

<template>
  <button :disabled="!state.canGoPrev" @click="annotator.goToPage(1)">First</button>
  <button :disabled="!state.canGoPrev" @click="annotator.prevPage()">Previous</button>

  <input
    type="number"
    :min="1"
    :max="state.totalPages"
    :value="state.currentPage"
    @change="$event.target.value = annotator.goToPage($event.target.value)"
  />
  of {{ state.totalPages }}

  <button :disabled="!state.canGoNext" @click="annotator.nextPage()">Next</button>
  <button :disabled="!state.canGoNext" @click="annotator.goToPage(state.totalPages)">Last</button>
</template>
```

## Methods

| Method | What it does | You get |
| --- | --- | --- |
| `goToPage(number)` | Goes to this page | The page you are on now |
| `nextPage()` | Goes to the next page | The page you are on now |
| `prevPage()` | Goes to the previous page | The page you are on now |

There is no separate method for the first and the last page: use `goToPage(1)` and `goToPage(state.totalPages)`.

A number that is too high or too low is corrected:

```js
annotator.goToPage(999) // 12, if the PDF has 12 pages
annotator.goToPage(0) // 1
```

## State

| State | Meaning |
| --- | --- |
| `currentPage` | The page you are on, starting at 1 |
| `totalPages` | The number of pages. `0` when no PDF is open |
| `canGoPrev`, `canGoNext` | `false` on the first or last page. Use them to turn buttons off |

## Show the new page

The library changes the number. **You show the page.** Do that on `page-change`:

```js
annotator.on('page-change', (pageNumber) => showPage(pageNumber))
```

How to make the image is in [Show pages](/guide/headless-show-pages).

## Arrow keys

Keyboard shortcuts are yours to add:

```js
window.addEventListener('keydown', (event) => {
  if (event.target.closest('input, textarea')) return // the user is typing
  if (event.key === 'ArrowRight') annotator.nextPage()
  if (event.key === 'ArrowLeft') annotator.prevPage()
})
```

## Start on another page

```js
const annotator = createPdfAnnotator({ src: '/my-file.pdf', initialPage: 5 })
```

This page is also used for the next PDF you open.

## Go to the page of an annotation

```js
function showAnnotation(id) {
  const annotation = annotator.getAnnotation(id)
  annotator.goToPage(annotation.pageNumber)
  annotator.selectAnnotation(id)
}
```

## Good to know

- `page-change` does not fire when you go to the page you are already on.
- In a [two-page layout](/guide/headless-zoom-and-layouts), next and previous move two pages at a time.
- Before the PDF has opened, `goToPage()` does nothing. Use `initialPage` instead.
- Do your users scroll through all pages? Then you decide which page is the current one, and call `goToPage()`.
