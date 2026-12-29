---
description: "Create one annotator instance for each viewer, set its options, change them later, share it between components and clean it up."
---

# Create and clean up

Create one instance for each PDF viewer on your page. It holds everything: the PDF, the page number, the annotations and the undo steps.

## A small example

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'

const annotator = createPdfAnnotator({
  src: '/my-file.pdf',
  user: { id: '7', name: 'Ana' },
})
```

Then put the pages on the screen with [`mountPages()`](/guide/headless-show-pages).

## All options

Every option may be left out.

| Option | Default | What it does |
| --- | --- | --- |
| `src` | `''` | The PDF to open. See [Open a PDF](/guide/headless-open) |
| `password` | `''` | The password of `src` |
| `loadOnDemand` | `false` | Downloads only the pages you show. See [Large PDFs](/guide/large-pdfs) |
| `workerSrc` | `''` | Your own copy of the [PDF.js worker](/guide/pdf-worker) |
| `annotations` | `[]` | The saved annotations to start with |
| `user` | `null` | Who is using the app: `{ id, name }` |
| `readOnly` | `false` | The user can look, but not draw, change or delete |
| `initialPage` | `1` | The page to start on |
| `initialZoom` | `'fit-width'` | See [Zoom and layouts](/guide/headless-zoom-and-layouts) |
| `layoutMode` | `'continuous'` | See [Zoom and layouts](/guide/headless-zoom-and-layouts) |
| `tools` | all | The tools you offer. See [Tools and drawing](/guide/headless-tools) |
| `toolStyles` | our styles | How new annotations look. See [Appearance](/guide/headless-appearance) |
| `history` | 100 steps | `{ limit: 50 }`, or `false` for no undo |
| `hooks` | none | Decide about changes. See [Events and hooks](/guide/headless-events) |

## Change them later

| Method | What it changes |
| --- | --- |
| `load(src, options)` | The PDF |
| `setUser({ id, name })` | The user |
| `setReadOnly(true)` | Read-only on or off. Turning it on also activates the `select` tool |
| `setTools(list)` | The tools you offer |
| `setWorkerSrc(url)` | The worker file. It opens the PDF again |

## Clean up

| Where you create it | Who cleans up |
| --- | --- |
| In the `setup` of a Vue component | Nobody has to: it is done when the component goes away |
| Anywhere else | You: call `annotator.destroy()` |

```js
annotator.destroy()
annotator.isDestroyed() // true
```

`destroy()` closes the PDF, removes the pages and your listeners, and frees the page pictures. You can call it twice without harm.

## Use it in several Vue components

Call `provideAnnotator()` in the parent:

```js
import { createPdfAnnotator, provideAnnotator } from 'vue-pdf-annotator/core'

const annotator = provideAnnotator(createPdfAnnotator({ src: '/my-file.pdf' }))
```

Then get the same instance in any component inside it:

```js
import { useAnnotator } from 'vue-pdf-annotator/core'

const annotator = useAnnotator()
```

## Good to know

- **`state` is read-only.** Use a method to change something: `annotator.goToPage(3)`, not `state.currentPage = 3`.
- **`getState()`** gives you a plain copy of everything in `state`, for example to write it to a log.
- **Without Vue templates,** use [events](/guide/headless-events) to hear about changes. The `vue` package must still be installed.
