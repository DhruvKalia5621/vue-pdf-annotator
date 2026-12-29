---
description: "Put one page of a PDF into an element of yours with renderPage(), and make the buttons, the scrolling and the layout around it yourself."
---

# Show one page

`renderPage()` puts one page of the PDF into an element of yours. You make the buttons, the scrolling and the layout around it.

## A small example

```html
<div id="page" style="height: 600px"></div>
<button id="next">Next</button>
```

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { renderPage } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({ src: '/my-file.pdf' })
const page = renderPage(annotator, { container: document.querySelector('#page'), pageNumber: 1 })

let number = 1
document.querySelector('#next').onclick = () => page.update({ pageNumber: ++number })
```

It is the same page as in our full viewer: drawing, text marks, the menu of a selected mark and comments all work on it.

## Try it

Choose a page, or tick **Two pages** to see two pages side by side. Draw on one: the mark is in the annotator, so it stays when you come back.

<div class="live-demo vp-raw"><DemoRenderPage /></div>

::::: details Show the code of this demo
:::: code-group
<<< @/demos/render-page.js
<<< @/demos/render-page.html
<<< @/demos/render-page.css
::::
:::::

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `container` | | The element for the page. Always needed |
| `pageNumber` | `1` | The page to show |
| `fit` | `'page'` | How big the page is, see below |
| `theme`, `colors`, `selectionMenu`, `commentAfterDraw`, `keepTool`, `commentBadges`, `parts` | | The same as in [`mountPages()`](/guide/headless-show-pages#options), except `scrollMarks` and `wheelZoom` |

How big the page is, with `fit`:

| `fit` | The page is |
| --- | --- |
| `'page'` | All inside the element, in the middle |
| `'width'` | As wide as the element. A tall page scrolls down |
| A number, like `1.5` | That size: `1` is 100 % |

## Change or remove the page

| Method | What it does |
| --- | --- |
| `page.update({ pageNumber: 4 })` | Shows another page. Works for all the options except `container` |
| `page.unmount()` | Removes the page. The annotator, its PDF and its annotations stay |
| `annotator.destroy()` | Closes everything, and removes the page too |

## Its own page and size

The page in your element doesn't follow the annotator's page and zoom:

| You call | The page in your element |
| --- | --- |
| `annotator.goToPage(3)` or `nextPage()` | Stays |
| `annotator.setZoom(2)` | Stays |
| `page.update({ pageNumber: 3 })` | Changes. `state.currentPage` stays, and there is no `page-change` event |

## Give the element a height

| Your element | What happens |
| --- | --- |
| Has a height, such as `600px`, or gets one from a grid or flex box | The page fits into it |
| Has no height | The page is as wide as the element, and the element grows to the page's height |
| Gets smaller or bigger | The page fits again |

## Two pages, or more

Call `renderPage()` once for each element, with the same annotator:

```js
const left = renderPage(annotator, { container: document.querySelector('#left'), pageNumber: 2 })
const right = renderPage(annotator, { container: document.querySelector('#right'), pageNumber: 3 })
```

A mark drawn in one shows in the others too. You can also put it next to `mountPages()`, for example a large page beside the scrolling pages.

## When it goes wrong

| You gave | What happens |
| --- | --- |
| `null` or `'#page'` as the container | An error, as in [`mountPages()`](/guide/headless-show-pages#when-it-goes-wrong) |
| `pageNumber: '3'` | An error: it must be a number |
| `pageNumber: 99`, and the PDF has 5 pages | Page 5, and a warning in the console |
| `fit: 'height'` | `'page'`, and a warning in the console |

Is the PDF itself the problem? Then the message is shown in your element. See [Open a PDF](/guide/headless-open#errors).

## Good to know

- **The menu of a selected mark** shows in one element only: the one you clicked last that shows its page.
- **A comment being typed** is saved when you show another page.
- **`scrollToAnnotation()` and `getAnnotationRect()`** work with the scrolling pages of `mountPages()` and `<PdfPages>`. With only `renderPage()`, they return `false` and `null`. To go to a mark, show its page: `page.update({ pageNumber: annotation.pageNumber })`.
- **Turned pages** fit in by their turned size.
- **Found words:** the page marks what [`find()`](/guide/headless-find) finds on it. To follow the current match, show its page on `find-change`.
- **No marks on the scrollbar:** one page has no long scrollbar to mark. `scrollMarks` and `parts.scrollMark` give a warning here.
- **Its own size:** Ctrl + wheel and a touchpad pinch are left to the browser, which zooms the whole website. `wheelZoom` gives a warning here.
- **Twice in the same element:** the new page replaces the old one.
- In React and other frameworks, use it like [`mountPages()`](/guide/headless-show-pages#in-react). We tested `renderPage()` in plain JavaScript only.
