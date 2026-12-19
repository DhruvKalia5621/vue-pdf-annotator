---
pageClass: wide-page
aside: false
---

# Headless

You get the engine without any interface: state, methods, events, undo and hooks. Everything on the screen is yours.

::: warning Pages are images
Headless gives you each page as an image, without text selection. For sharp zoom and text selection, use `<PdfPages>` and build your own design around it. See [Building blocks](/guide/building-blocks).
:::

The buttons, the page and the drawing in this demo are plain HTML and SVG:

<div class="live-demo vp-raw"><DemoHeadless /></div>

Try it with a PDF of your own: it stays in your browser and is not uploaded anywhere.

::: details Show the code of this demo
<<< @/demos/Headless.vue
:::

## Everything in detail

| Page | What it explains |
| --- | --- |
| [Create and clean up](/guide/headless-create) | All options, and using it in several components |
| [Open a PDF](/guide/headless-open) | Links, files, logins, passwords and errors |
| [Show pages](/guide/headless-show-pages) | Page images and small previews |
| [Move between pages](/guide/headless-navigation) | Next, previous, go to a page |
| [Zoom and layouts](/guide/headless-zoom-and-layouts) | Zoom buttons, one or two pages |
| [Tools and drawing](/guide/headless-tools) | From the mouse to an annotation |
| [Text marks](/guide/headless-text-marks) | Highlight, underline, strikeout, replace and insert |
| [Annotations](/guide/headless-annotations) | Add, change, delete, select and lock |
| [Appearance](/guide/headless-appearance) | Colours, lines, opacity and fonts |
| [Comments](/guide/headless-comments) | Notes, replies, solved or open |
| [Undo and redo](/guide/headless-undo) | Buttons, shortcuts, what is a step |
| [Save and load](/guide/headless-saving) | Store the annotations on your server |
| [Events and hooks](/guide/headless-events) | Hear about changes, or stop them |

The rest of this page is a short introduction.

## Create an instance

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

const annotator = createPdfAnnotator({
  src: '/my-file.pdf',
  user: { id: '7', name: 'Ana' },
})
```

Import from `vue-pdf-annotator/core`, so your app does not load the components. You don't need the CSS file, but `vue` must be installed.

Inside a component's `setup`, the instance is cleaned up by itself. Anywhere else, call `annotator.destroy()` when you are done.

## Three things to work with

**1. State:** what is going on now. It is reactive, so you can use it in your template.

```js
annotator.state.currentPage
annotator.state.totalPages
annotator.state.annotations
annotator.state.canUndo
```

**2. Methods:** change something.

```js
annotator.goToPage(3)
annotator.undo()

const box = await annotator.addAnnotation({
  type: 'rectangle',
  pageNumber: 1,
  geometry: { x: 0.1, y: 0.2, width: 0.3, height: 0.1 }, // fractions of the page
})
await annotator.updateAnnotation(box.id, { appearance: { strokeColor: '#2563eb' } })
await annotator.deleteAnnotation(box.id)
```

**3. Events:** hear about changes.

```js
annotator.on('document-loaded', ({ totalPages }) => console.log(totalPages))
annotator.on('annotation-created', (annotation) => console.log(annotation))
```

## Show a page

`createThumbnailUrl()` draws a page as an image, at the size you choose. Call it after `document-loaded`:

```js
const image = await annotator.createThumbnailUrl({ pageNumber: 1, maxWidth: 800 })
img.src = image.url
```

Put an SVG with `viewBox="0 0 1 1"` and `preserveAspectRatio="none"` on top of it. Positions are saved as fractions of the page, so you can use them directly as SVG coordinates, at any size.

## What you build yourself

| Part | What to know |
| --- | --- |
| **The pages** | They are images, up to 2048 pixels on the longest side. The text in them can't be selected. |
| **Drawing** | `setTool()` only remembers the active tool. You handle the mouse and call `addAnnotation()`. |
| **The author** | Give `author` to `addAnnotation()` yourself. See [Who is the author?](/guide/annotations#who-is-the-author) |
| **Read-only** | `readOnly` stops the user in our interface, not your code. Check `isAnnotationLocked()` before you change something. |
| **Placing menus** | `getAnnotationRect()` and `trackAnnotationRect()` need a `<PdfPages>` on the screen. |

The complete list of options, state, methods and events is in the [API](/api).
