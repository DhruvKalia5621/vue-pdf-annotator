---
description: "Build the whole interface yourself. The library opens the PDF, keeps the annotations and shows the pages in an element you choose."
pageClass: wide-page
aside: false
---

# Headless

You build the whole interface. The library opens the PDF, remembers the annotations, and shows the pages in an element you choose.

In this demo, only the pages come from the library. The toolbar, the list and the menu are plain HTML, CSS and JavaScript, without a Vue template:

[Open full screen in a new tab](/demo/headless){.full-screen target="_blank"}

<div class="live-demo vp-raw"><DemoMountPages /></div>

Try it with a PDF of your own: it stays in your browser and is not uploaded anywhere.

::::: details Show the code of this demo
:::: code-group
<<< @/demos/mount-pages.js
<<< @/demos/mount-pages.html
<<< @/demos/mount-pages.css
::::
:::::

## A small example

```html
<button id="box">Box</button>
<div id="pages" style="height: 600px"></div>
```

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({
  src: '/my-file.pdf',
  user: { id: '7', name: 'Ana' },
})

mountPages(annotator, { container: document.querySelector('#pages') })

document.querySelector('#box').onclick = () => annotator.setTool('rectangle')
```

Scrolling, zoom, drawing, selecting text and passwords work in the pages right away.

## Four ways to show the pages

| Way | Good for | What works |
| --- | --- | --- |
| [`mountPages()`](/guide/headless-show-pages) | Pages in any HTML element, without a Vue template | Everything |
| [`<PdfPages>`](/guide/building-blocks) | A Vue app | The same: these are the same pages |
| [`renderPage()`](/guide/headless-show-one-page) | One page at a time, in a box of yours, with your own buttons and layout | Everything, on that one page |
| [Your own pages](/guide/headless-own-pages) | A very special design | Only what you build, on pictures of the pages |

::: tip `createThumbnailUrl()` is not for reading
It makes a **picture** of a page, for small previews. Its text can't be selected, and it gets blurry when it is large. For the page people read, use `mountPages()` or `<PdfPages>`.
:::

## Everything in detail

| Page | What it explains |
| --- | --- |
| [Create and clean up](/guide/headless-create) | All options |
| [Open a PDF](/guide/headless-open) | Links, files, logins, passwords and errors |
| [Show pages](/guide/headless-show-pages) | `mountPages()`, its options and its height |
| [Show one page](/guide/headless-show-one-page) | `renderPage()`: one page in a box of yours |
| [Your own menus and messages](/guide/headless-parts) | Change what appears on the pages |
| [Move between pages](/guide/headless-navigation) | Next, previous, go to a page |
| [Zoom and layouts](/guide/headless-zoom-and-layouts) | Zoom buttons, fit width, one or two pages |
| [Tools and drawing](/guide/headless-tools) | Your own toolbar |
| [Text marks](/guide/headless-text-marks) | Highlight, underline, strikeout, replace and insert |
| [Annotations](/guide/headless-annotations) | Add, change, delete, select and lock |
| [Appearance](/guide/headless-appearance) | Colours, lines, opacity and fonts |
| [Comments](/guide/headless-comments) | Notes, replies, resolved or open |
| [Undo and redo](/guide/headless-undo) | Buttons, shortcuts, what is a step |
| [Save and load](/guide/headless-saving) | Store the annotations on your server |
| [Events and hooks](/guide/headless-events) | Hear about changes, or stop them |
| [Page pictures](/guide/headless-page-pictures) | Small previews |
| [Draw the pages yourself](/guide/headless-own-pages) | Pictures, and your own drawing on top |

## Three things to work with

**1. State:** what is going on now.

```js
annotator.state.currentPage
annotator.state.totalPages
annotator.state.annotations
annotator.state.canUndo
```

**2. Methods:** change something.

```js
annotator.goToPage(3)
annotator.setZoom('fit-width')
annotator.undo()

const box = await annotator.addAnnotation({
  type: 'rectangle',
  pageNumber: 1,
  geometry: { x: 0.1, y: 0.2, width: 0.3, height: 0.1 }, // fractions of the page
})
await annotator.updateAnnotation(box.id, { appearance: { strokeColor: '#2563eb' } })
await annotator.deleteAnnotation(box.id)
```

**3. Events:** hear about changes, and update your interface.

```js
annotator.on('document-loaded', ({ totalPages }) => console.log(totalPages))
annotator.on('annotation-created', (annotation) => console.log(annotation))
```

In a Vue template you can use `annotator.state` directly: it is reactive. Anywhere else, read it when an event comes.

## Two places to import from

| Import | What is in it |
| --- | --- |
| `vue-pdf-annotator/core` | The engine: `createPdfAnnotator()`, events and errors. No interface and no styles |
| `vue-pdf-annotator` | The same, and everything you can see: `mountPages()`, `<PdfPages>` and the viewer |

When you build your app, the parts you don't import, such as our toolbar, are left out.

## Good to know

- **The `vue` package must be installed,** also when your app does not use Vue. `mountPages()` runs a small Vue app inside your element.
- **React and Angular:** there are examples for [React](/guide/headless-show-pages#in-react), tested with React 19, and [Angular](/guide/headless-show-pages#in-angular), tested with Angular 21. Svelte and others should work in the same way, because `mountPages()` only needs an HTML element, but we have not tested them.
- The complete list of options, state, methods and events is in the [API](/api).
