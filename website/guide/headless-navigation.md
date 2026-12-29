---
description: "Build your own page buttons, page number box and progress text, add arrow keys, and start the PDF on another page."
---

# Move between pages

Build your own page buttons, page number box and progress text.

## A small example

```html
<button id="previous">Previous</button>
<span id="page"></span>
<button id="next">Next</button>
```

```js
const { state } = annotator
document.querySelector('#previous').onclick = () => annotator.prevPage()
document.querySelector('#next').onclick = () => annotator.nextPage()

function showPageNumber() {
  document.querySelector('#page').textContent = `${state.currentPage} of ${state.totalPages}`
  document.querySelector('#previous').disabled = !state.canGoPrev
  document.querySelector('#next').disabled = !state.canGoNext
}
annotator.on('document-loaded', showPageNumber)
annotator.on('page-change', showPageNumber)
```

The pages scroll by themselves. When the user scrolls, the page number changes too, and you get `page-change`.

In a Vue template you need no events:

```vue
<button :disabled="!annotator.state.canGoPrev" @click="annotator.prevPage()">Previous</button>
{{ annotator.state.currentPage }} of {{ annotator.state.totalPages }}
<button :disabled="!annotator.state.canGoNext" @click="annotator.nextPage()">Next</button>
```

## Methods

| Method | What it does | You get |
| --- | --- | --- |
| `goToPage(number)` | Goes to this page | The page you are on now |
| `nextPage()` | Goes to the next page | The page you are on now |
| `prevPage()` | Goes to the previous page | The page you are on now |
| `scrollToAnnotation(id)` | Shows an annotation in the middle and selects it | `true` when it is on the screen |

There is no separate method for the first and the last page: use `goToPage(1)` and `goToPage(annotator.state.totalPages)`.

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

## A box for the page number

```js
const input = document.querySelector('#page-number')
input.onchange = () => (input.value = annotator.goToPage(input.value))
```

## Arrow keys

Shortcuts for changing the page are yours to add:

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

## Good to know

- `page-change` does not fire when you go to the page you are already on.
- In a [two-page layout](/guide/headless-zoom-and-layouts), next and previous move two pages at a time.
- Before the PDF has opened, `goToPage()` does nothing. Use `initialPage` instead.
- `goToPage()` can only scroll when your element [has a height](/guide/headless-show-pages#give-the-element-a-height).
