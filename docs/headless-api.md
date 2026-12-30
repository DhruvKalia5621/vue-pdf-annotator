# Headless API: the annotator instance

Everything the built-in viewer can do runs on one **annotator instance**. You can use it in two ways:

```js
// 1) From the built-in viewer (template ref)
const viewer = ref(null)            // <PdfAnnotatorViewer ref="viewer" src="/file.pdf" />
onMounted(() => {
  const annotator = viewer.value.instance
  annotator.on('annotation-created', (annotation, { source }) => save(annotation))
})

// 2) On its own, without any Vue template (mountPages() shows the pages)
import { createPdfAnnotator } from 'vue-pdf-annotator'
const annotator = createPdfAnnotator({ src: '/file.pdf', user: { id: '7', name: 'Ana' } })
annotator.on('document-loaded', ({ totalPages }) => console.log(totalPages))
// ...later
annotator.destroy()
```

These are the levels; pick the one that fits:

| Level | You write | You get |
| --- | --- | --- |
| Full viewer | `<PdfAnnotatorViewer src="..." />` | Everything, in our layout; [slots](#viewer-slots) replace single parts |
| [Building blocks](#building-blocks) | `createPdfAnnotator()` + `<PdfPages>`, `<PdfToolbar>`, ... | Our parts, in **your** layout, mixed with your own UI |
| Headless | `createPdfAnnotator()` + [`mountPages()`](#mountpages-the-pages-without-a-vue-template) | State, methods, events, hooks, and the pages in any element. Everything around them is yours; no Vue template needed. |

---

## Installing

```bash
npm install vue-pdf-annotator      # vue 3.4+ must be installed in your app (it is a peer dependency)
```

```js
// main.js
import { createApp } from 'vue'
import VuePdfAnnotator from 'vue-pdf-annotator'   // optional plugin: registers <PdfAnnotatorViewer> globally
import 'vue-pdf-annotator/style.css'             // the styles (needed by every component)

createApp(App).use(VuePdfAnnotator).mount('#app')
```

| Import | What you get |
| --- | --- |
| `'vue-pdf-annotator'` | Everything: the components, `mountPages()` and the headless API |
| `'vue-pdf-annotator/core'` | **Only** the headless API (`createPdfAnnotator`, `EVENTS`, errors...). No components are downloaded. Still needs `vue`. |
| `'vue-pdf-annotator/style.css'` | The styles, for everything you can see. Not needed for `core` alone. |

Types come with the package: nothing extra to install (see [TypeScript](#typescript)).

**The PDF.js worker.** PDF.js reads PDFs in a background thread (a worker file). There is nothing to set up: your bundler finds the worker in the installed `pdfjs-dist` and serves it, with the matching version. (If your app installs another version of `pdfjs-dist` itself, add `optimizeDeps: { exclude: ['vue-pdf-annotator'] }` to its Vite config.) Tested with **Vite 6, 7 and 8**, in development and in production builds. Other bundlers that understand `new URL('...', import.meta.url)` should work the same way but are not tested yet; server-side rendering (Nuxt, SSR) is not supported yet. A Content Security Policy that allows your own site (`default-src 'self'`) works too. Using a CDN or your own asset folder? Point to your own copy, which must be the same version as `pdfjsVersion`:

```js
import { configurePdfWorker } from 'vue-pdf-annotator'
configurePdfWorker({ workerSrc: '/assets/pdf.worker.min.mjs' })   // once, at app start
// or: <PdfAnnotatorViewer worker-src="/assets/pdf.worker.min.mjs" />
```

- The setting is shared by every viewer on the page; the last one set wins. Once set, an empty value does not bring the default back.
- Wrong version: `error` fires with `worker-mismatch`. Setting the right file then works.
- File not found or blocked: `load-failed`. PDF.js keeps failing until the page is reloaded, also with the right file.

**Working on the library itself:** `npm run build` writes the package to `dist/`, and `npm pack` makes the exact file npm would publish (`vue-pdf-annotator-0.1.0.tgz`). It can be installed in any app with `npm install path/to/vue-pdf-annotator-0.1.0.tgz`. The package is still marked `"private": true`, so it cannot be published by accident. Remove that line when you decide to publish.

---

## Creating and destroying

`createPdfAnnotator(options)` returns an instance. All options are optional.

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `src` | URL, File, bytes, `{ url, httpHeaders }` | `''` | The PDF, see [Opening PDFs](#opening-pdfs). Loaded on the next microtask, so listeners added right after creation hear every event. |
| `workerSrc` | `string` | `''` | Custom PDF.js worker URL, shared by every viewer on the page. See [Installing](#installing). |
| `password` | `string` | `''` | Password of `src`, if it is protected. See [Password-protected PDFs](#password-protected-pdfs). |
| `loadOnDemand` | `boolean` | `false` | A URL: download only the parts of the file the viewed pages need. See [Large PDFs](#large-pdfs-load-on-demand). |
| `user` | `{ id, name } \| null` | `null` | Becomes `author` of what the user draws. Annotations added by your code have no author unless you pass `author` to `addAnnotation()`. |
| `readOnly` | `boolean` | `false` | The user cannot draw, move, resize or delete. Code calls still work. |
| `initialPage` | `number` | `1` | Page shown when a document opens. |
| `initialZoom` | `number \| 'fit-width' \| 'fit-page'` | `'fit-width'` | `1` = 100%. Fit modes need a view to measure; without one they behave as 100%. |
| `layoutMode` | `string` | `'continuous'` | `'single' \| 'continuous' \| 'facing' \| 'continuous-facing'` |
| `annotations` | `object[]` | `[]` | Starting annotations. Invalid ones are dropped. |
| `hooks` | `{ beforeCreate?, beforeUpdate?, beforeDelete? }` | `null` | [Before-hooks](#before-hooks) to add right away. `<PdfAnnotatorViewer :hooks="...">` passes them through (read once). |
| `tools` | `string[] \| null` | `null` (all) | The tools offered, in toolbar order. See [Choosing the tools](#choosing-the-tools). |
| `toolStyles` | `object` | `null` | The starting look of new annotations, per type. See [Styles](#styles-and-the-style-bar). |
| `history` | `{ limit } \| false` | 100 steps | How many undo steps to keep, or `false` for no undo. See [Undo / redo](#undo--redo). |

**Life-cycle**

- Created inside a component's `setup()` → destroyed automatically when the component unmounts.
- Created anywhere else → call `destroy()` yourself. It cancels loading, frees the PDF and its worker, stops all watchers and removes all listeners. Calling it twice is safe.
- After `destroy()`, methods do nothing and log a warning. `isDestroyed()` tells you whether it happened.

---

## Events

```js
const stop = annotator.on('annotation-updated', (annotation, meta) => { ... })
stop()                                   // or annotator.off(name, listener)
annotator.once('document-loaded', fn)     // only the next time
annotator.on('*', (name, payload, meta) => console.log(name, payload, meta.source)) // every event
```

Every listener gets `(payload, meta)`. **`meta.source`** says who caused the change:

| `source` | Meaning |
| --- | --- |
| `user` | The person clicked, dragged, scrolled or pressed a key in the interface |
| `api` | Your code called a method |
| `sync` | A prop of `<PdfAnnotatorViewer>` changed (v-model, `src`, `read-only`, ...) |
| `system` | The library did it itself (a load finished, a resize changed "fit width", ...) |

| Event | Payload |
| --- | --- |
| `document-loading` | `{ src }`: a label (the URL, the file name, or `'(data, 245 KB)'`) |
| `document-loaded` | `{ totalPages }` |
| `error` | `{ code, message, error }` plus `status` (HTTP answers), `pageNumber` (`render-failed`) or `hook` (`hook-failed`). See [Errors](#errors). |
| `page-change` | page number |
| `zoom-change` | `{ mode, scale }` (`mode`: `'custom' \| 'fit-width' \| 'fit-page'`) |
| `layout-change` | layout id |
| `tool-change` | tool id |
| `annotation-created` | a copy of the annotation |
| `annotation-updated` | a copy of the annotation |
| `annotation-deleted` | the id |
| `annotation-selected` | a copy of the annotation, or `null` |
| `annotations-change` | the full list (read-only, do not modify) |
| `history-change` | `{ canUndo, canRedo, undoCount, redoCount }`. See [Undo / redo](#undo--redo). |
| `tool-style-change` | `{ type, appearance }`: the look of **new** annotations of a type changed. See [Styles](#styles-and-the-style-bar). |
| `reply-added` · `reply-updated` | `{ annotation, reply }`. See [Comments](#comments). |
| `reply-deleted` | `{ annotation, replyId }` |
| `annotation-resolved` | `{ annotation, resolved }` (`resolved` is `{ by, at }`) |
| `annotation-reopened` | `{ annotation }` |
| `find-change` | `{ open, query, total, current, searching, result }`: Find in the PDF changed. `result` is a copy of the current match, or `null`. See [Find in the PDF](#find-in-the-pdf). |
| `replay-change` | `{ on, step, total, playing, speed }`, once per change: a replay started or ended, showed another step, played or paused, or changed speed. See [Replay a review](#replay-a-review). |

Changes made by undo / redo carry **`meta.cause`**: `'undo'` or `'redo'` (it is absent otherwise).

Rules:

- Every single change fires its per-item event, **whoever made it**. `clearAnnotations()` fires one `annotation-deleted` per item.
- Replacing the whole list (`setAnnotations()`, v-model) fires only `annotations-change`.
- `load(src, { annotations })` does **not** fire `annotations-change`: nobody changed anything. Refresh your own list or counter on `document-loaded`; the new list is in place by then. (`v-model:annotations` does follow.) See [Opening another PDF](#opening-another-pdf).
- Deleting the selected annotation fires `annotation-deleted` → `annotations-change` → `annotation-selected(null)`, in that order.
- A listener that throws is logged and never breaks the others. A misspelled event name logs a warning.
- `<PdfAnnotatorViewer>` re-emits every event as a Vue event with the same name and arguments: `@annotation-created="(annotation, meta) => ..."`.

---

## Opening PDFs

`src` (option or viewer prop) and `load()` accept the same things. `src` is where you start; `load()` switches later. In the viewer, change `:src` and the new PDF opens.

| You have | Pass it as | Shown as (`state.src`) |
| --- | --- | --- |
| A URL | `'/file.pdf'`, `'https://…'`, `new URL(…)` | the URL |
| A file from `<input type="file">` or a drop | `file` (the `File` itself) | the file name |
| Bytes | `Uint8Array`, `ArrayBuffer`, any typed array, `{ data }` | `'(data, 245 KB)'` |
| A URL that needs a login | `{ url, httpHeaders: { Authorization: '…' }, withCredentials: true }` | the URL (never the headers) |
| Nothing | `''`, `null` | `''` |

```js
annotator.load('/files/brochure.pdf')
annotator.load(fileInput.files[0])
annotator.load(new Uint8Array(await file.arrayBuffer()))
annotator.load(await (await fetch('/api/file/42', { headers })).arrayBuffer())
annotator.load({ url: '/api/file/42', httpHeaders: { Authorization: `Bearer ${token}` } })
```

```vue
<input type="file" accept="application/pdf" @change="pdf = $event.target.files[0]" />
<PdfAnnotatorViewer :src="pdf" />
```

- **Your bytes are safe.** PDF.js normally empties the array it receives (it moves it to its worker). We copy it first, so your `Uint8Array` stays complete and you can still upload or save it. Changing it afterwards does not affect the open document.
- **A `File` is read when loading starts**, so picking a large file stays instant.
- **`{ url, httpHeaders }` written inline in a template** (`:src="{ url, httpHeaders: { … } }"`) creates a new object on every render; the viewer only reloads when the URL, headers or `withCredentials` actually change. Bytes and files reload when you pass a different array or file.
- **Unusable input** (a number, empty bytes, an empty file, both `url` and `data`, headers that are not strings) does not throw. `load()` resolves `false`, `state.errorMessage` explains it, and `error` fires with `code: 'invalid-options'`. The current PDF is closed. (An unusable `annotations` list is different: [nothing changes](#opening-another-pdf).)
- **Not a PDF / damaged**: `'This file is not a valid PDF, or it is corrupted.'` A URL on another domain needs CORS on that server; otherwise fetch the bytes yourself and pass them.
- **Memory**: the bytes of the open document stay in memory until another document is opened, `load('')`, or `destroy()`.
- **Password protected**: see [Password-protected PDFs](#password-protected-pdfs).
- **Large PDFs by URL**: see [Large PDFs](#large-pdfs-load-on-demand).

### Opening another PDF

```js
const opened = await annotator.load('/second.pdf', { annotations: list })
```

The list replaces the current one when the new PDF **has opened**: before `document-loaded` fires and before a page is drawn.

| Case | What happens |
| --- | --- |
| The PDF opens | The new list is used (a copy; items that can not be read are skipped). The undo history is empty. |
| It fails, the password is cancelled, or a newer `load()` starts | The current list stays. |
| It waits for a password | The current list stays until `submitPassword()` opens it. `retryPassword()` remembers the new list. |
| `annotations: []` | The new PDF starts without annotations. |
| `annotations` left out | The current list stays, also on the new PDF. |
| `undefined`, `null`, not an array, or items of which none can be read | **Refused.** Nothing changes: not the PDF, the list, the selection or the undo history. `load()` resolves `false`, `error` fires with `code: 'invalid-options'`, and the message is logged. |

- **No `annotations-change`**, so an app that saves on that event saves nothing here. Change the file you save to, and refresh your own list or counter, on `document-loaded`.
- **`v-model:annotations`** is updated right after `document-loaded`.
- If the selected annotation is not in the new list, `annotation-selected` fires with `null`, before `document-loaded`.
- A change still waiting for an async before-hook when the list is replaced is dropped: it was about the old PDF. Its method resolves `null` / `false` / `0`.
- `load()` clears the undo history when it starts, also when the PDF then fails.

**Closing:** `load('', { annotations: [] })` closes the PDF, then removes the annotations and the undo history. It resolves `false` (no PDF is open) and fires neither `document-loaded` nor `annotations-change`, so refresh your own list after the `await`. An app that saves with a `watch` on its v-model list should clear its file id **before** closing, or it would save the empty list. `load('')` closes the PDF and keeps the annotations.

### Large PDFs: load on demand

By default, a PDF opened by URL shows its first page quickly (PDF.js fetches the parts it needs first, with HTTP range requests), **but the whole file keeps downloading in the background**, even if the user only reads page 1.

With `loadOnDemand`, only the parts of the file that the viewed pages need are downloaded, when they are needed:

```vue
<PdfAnnotatorViewer src="https://cdn.example.com/catalogue.pdf" load-on-demand />
```
```js
createPdfAnnotator({ src: 'https://cdn.example.com/catalogue.pdf', loadOnDemand: true })
```

Measured with a 100-page, 9.3 MB PDF (only page 1 viewed, then a jump to page 60):

| Measured | Default | `loadOnDemand` |
| --- | --- | --- |
| First page shown | ~0.5 s | ~0.5 s |
| Reading page 1 only, after 15 s | 9.5 MB (the whole file) | **0.2 MB** |
| After jumping to page 60 | already there | fetched then (a short wait), **0.3 MB** in all |

| Good to know | Details |
| --- | --- |
| The server must support range requests | It answers `Accept-Ranges: bytes` with a `Content-Length`, and does not gzip the PDF. Without range support, PDF.js downloads the whole file (as without the option): nothing breaks. |
| Another domain | Its CORS must expose `Accept-Ranges`, `Content-Range` and `Content-Length`. |
| Vite's dev server | It answers range requests, but sends `Accept-Ranges: bytes` only on those: PDF.js then downloads the whole file. Add the header for `.pdf` answers with a small plugin (see `pdfAcceptRanges` in this repo's `vite.config.js`). |
| Files and bytes | No effect: they are already in memory. (Fetching the bytes yourself and passing them downloads the whole file first.) |
| "Fast Web View" (linearized) PDFs | Can help the first page: its data is grouped near the start of the file. PDF.js still reads the rest of the file index too, so expect a few requests, not one. |
| The trade-off | A page the user jumps to is downloaded then, so it can take a moment on a slow network. |
| Thumbnails | A thumbnail is a small picture of the real page, so drawing it would download that page. With `loadOnDemand`, `<PdfThumbnails>` (and the viewer's sidebar) shows a striped **placeholder** for pages not opened yet, and the picture once the page has been shown in the pages view. Clicking a placeholder opens its page. (`renderThumbnail()` / `createThumbnailUrl()` from code still draw any page you ask for, downloading it.) |
| The viewer prop | Read once, when the viewer is created. |

### Password-protected PDFs

A protected PDF does not fail: its load **waits** for the password. Nothing is downloaded again.

```
load(src)  ->  PDF needs a password  ->  state.passwordPrompt = 'required'   ('error' event: password-required)
               submitPassword('…')   ->  right: the PDF opens, load() resolves true
                                     ->  wrong: state.passwordPrompt = 'incorrect'  ('error' event: password-incorrect)
               cancelPassword()      ->  the PDF stays closed, load() resolves false, state.passwordCancelled = true
                                         retryPassword()  ->  asks again ('required')
```

| Mode | What the user sees |
| --- | --- |
| Full viewer, `<PdfPages>`, `mountPages()` | Our box: "This PDF is protected", a password field, Cancel / Open. Enter opens, Esc cancels. A wrong password shows "Incorrect password. Try again." |
| Your own box | The `#password-prompt="{ incorrect, submit, cancel }"` slot (on the viewer or on `<PdfPages>`), or the `passwordPrompt` part of `mountPages()` |
| No pages on the screen, or your box is somewhere else | Read `state.passwordPrompt` (or listen for the `error` codes) and answer with the methods |

**You know the password already:**

```js
createPdfAnnotator({ src: '/locked.pdf', password: 'secret' })
annotator.load('/locked.pdf', { password: 'secret' })
```
```vue
<PdfAnnotatorViewer src="/locked.pdf" :password="password" />
```

A wrong one is not an error you have to handle: the box simply asks again (`'incorrect'`). In the viewer, changing `:password` while it asks tries the new value (for a password fetched from your server).

**From your code:**

```js
annotator.on('error', async ({ code }) => {
  if (code !== 'password-required' && code !== 'password-incorrect') return
  const password = await myDialog(code === 'password-incorrect' ? 'Wrong password, try again' : 'Password')
  if (password) annotator.submitPassword(password)   // Promise<boolean>: true = opened
  else annotator.cancelPassword()
})
```

**Your own box in the viewer:**

```vue
<PdfAnnotatorViewer :src="file">
  <template #password-prompt="{ incorrect, submit, cancel }">
    <MyPasswordDialog :error="incorrect" @ok="submit" @cancel="cancel" />
  </template>
</PdfAnnotatorViewer>
```

- While it asks: `state.isLoading` is `false`, `state.totalPages` is `0`, the toolbar is disabled, and `load()` has not resolved yet.
- The password stays **in memory only**: never in `state`, `getState()`, events or saved data. It is reused if the same document reloads (`setWorkerSrc()`), and forgotten when another one opens.
- Opening another PDF while it asks drops the question.
- After a cancel, `state.errorMessage` is "This PDF is password protected and was not opened." and `state.passwordCancelled` is `true`. The viewer and `<PdfPages>` show an **Enter password** button under it; `retryPassword()` does the same from code (the same PDF: a file or bytes are not asked for again). Rename or restyle the button with the `#error` slot:

```vue
<template #error="{ message, passwordCancelled, retryPassword }">
  <p>{{ message }}</p>
  <button v-if="passwordCancelled" @click="retryPassword()">Unlock PDF</button>
</template>
```
- Events: `password-incorrect` and the final `document-loaded` carry the source of the `submitPassword()` call (`'user'` for our box).

---

## State

**`annotator.state`** is reactive and read-only: use it in templates, `computed()` and `watch()`.
**`annotator.getState()`** returns a plain snapshot (deep copies), safe to log, store or send.

| Field | Meaning |
| --- | --- |
| `passwordPrompt` | `null`, or `'required'` / `'incorrect'` while a [protected PDF](#password-protected-pdfs) waits for its password. |
| `passwordCancelled` | `true` after `cancelPassword()`, until another load: `retryPassword()` can ask again. |
| `src`, `isLoading`, `errorMessage`, `isReady` | Document status. `src` is a label (URL, file name or `'(data, 245 KB)'`), never the bytes or headers. `isReady`: open and measured. |
| `totalPages`, `currentPage`, `canGoPrev`, `canGoNext` | Navigation |
| `zoomMode`, `scale`, `canZoomIn`, `canZoomOut` | Zoom |
| `layoutMode`, `columns`, `isPaged` | Layout |
| `activeTool`, `toolKept`, `readOnly`, `user` | Interaction. `toolKept`: the tool was chosen with `setTool(id, { keep: true })` (or a double-click on its button) and stays on after each drawing |
| `tools` | The tools offered, in toolbar order (see [Choosing the tools](#choosing-the-tools)) |
| `annotations`, `selectedId`, `selectedAnnotation` | Annotations (live objects in `state`: read, never modify) |
| `canUndo`, `canRedo` | Undo / redo would change something |
| `toolStyles` | The look of **new** annotations, per type: `toolStyles.rectangle.strokeColor`... |
| `find` | Find in the PDF: `{ open, query, matchCase, wholeWords, total, current, searching, hasText }`. See [Find in the PDF](#find-in-the-pdf). |
| `replay` | Replay a review: `{ on, step, total, playing, speed }`. See [Replay a review](#replay-a-review). |
| `openComments` | How many comments are open (annotations with a conversation, not resolved). See [The review summary](#the-review-summary). |

---

## Methods

| Method | Returns |
| --- | --- |
| `load(src, { password, annotations }?)` | `Promise<boolean>`: `true` when this document opened. Takes any [PDF source](#opening-pdfs); `''` or `null` closes the current one. `password` is optional (for a protected PDF). `annotations`: the list of the new PDF. **Without it, the current annotations stay.** See [Opening another PDF](#opening-another-pdf). |
| `submitPassword(password)` | `Promise<boolean>`: `true` when the [protected PDF](#password-protected-pdfs) opened, `false` when the password was wrong (it asks again) or nothing was asked. |
| `cancelPassword()` | `boolean`: stop the PDF that waits for a password (it stays closed). `false` when nothing was asked. |
| `retryPassword()` | `Promise<boolean>`: after a cancel, ask for the same PDF's password again. `true` when it opened; `false` when nothing was cancelled (or it fails / is cancelled again). |
| `setWorkerSrc(url)` | `Promise<boolean>`: reloads the current document with the new worker. |
| `goToPage(n)` · `nextPage()` · `prevPage()` | The page now current. Out-of-range values are corrected. In facing layouts next/prev move a whole row. |
| `setZoom(value)` · `zoomIn()` · `zoomOut()` · `getZoom()` | `{ mode, scale }` |
| `setLayoutMode(id)` | `false` for an unknown id |
| `setTool(id, { keep })` | `keep: true` marks the tool as kept (`state.toolKept`) until another tool is chosen; never for `select`. `false` if unknown, not available yet, or a drawing tool while read-only. Ids: `select`, `rectangle`, `ellipse`, `arrow`, `freehand`, `text-select`, `highlight` / `underline` / `strikeout` (code only: mark the words at once), `replace` / `insert` (code only: [correct the text](#correcting-text-replace-and-insert)), `text`, `comment`. Also `false` for a tool left out with [`tools`](#choosing-the-tools). |
| `setTools(ids)` | Choose the tools offered (toolbar buttons in this order, and what `setTool()` accepts). `null` = all. Returns the list now offered. See [Choosing the tools](#choosing-the-tools). |
| `setReadOnly(bool)` | Becoming read-only switches back to the Select tool |
| `setUser({ id, name } \| null)` | |
| `addAnnotation(input)` | `Promise<object \| null>`: a copy of the stored annotation, or `null` if invalid, the id exists, or a hook cancelled it |
| `updateAnnotation(id, patch)` | `Promise<object \| null>`: a copy of the result, or `null`. `geometry`/`appearance` are merged; see `annotationModel.js`. |
| `deleteAnnotation(id)` | `Promise<boolean>`: `true` if it was removed |
| `clearAnnotations()` | `Promise<number>`: how many were removed (hooks may keep some) |
| `setAnnotations(list)` | Replaces everything (invalid items dropped). **No hooks run.** |
| `addHook(name, fn)` | A function that removes the hook again. See [Before-hooks](#before-hooks). |
| `selectAnnotation(id \| null)` | `false` for an unknown id |
| `getAnnotation(id)` · `getSelectedAnnotation()` | A copy, or `null` |
| `exportAnnotations()` | Deep copies of all annotations, ready to save |
| `isAnnotationLocked(idOrAnnotation)` | `true` if the **user** may not change it (read-only instance or locked annotation) |
| `addReply(id, text)` · `updateReply(id, replyId, text)` · `deleteReply(id, replyId)` · `resolve(id)` · `reopen(id)` | The conversation of an annotation. See [Comments](#comments). |
| `undo()` · `redo()` | `true` if something changed. See [Undo / redo](#undo--redo). |
| `clearHistory()` | Forgets every undo step |
| `setToolStyle(type, style \| null)` · `getToolStyle(type)` | The look of new annotations. See [Styles](#styles-and-the-style-bar). |
| `getAnnotationRect(id)` · `trackAnnotationRect(target, callback)` | Where an annotation is on screen. See [Selection menu](#the-selection-menu). For a comment, this is its pin. |
| `scrollToAnnotation(id, { select? })` | Goes to its page, centers it, selects it (unless `select: false`). `Promise<boolean>`. See [Comments](#comments). |
| `getMarkPositions({ only? })` | Where each annotation is in the whole PDF, `0` to `1`, sorted. See [Marks on the scrollbar](#marks-on-the-scrollbar). |
| `nextOpenComment(options?)` · `previousOpenComment(options?)` | `Promise<Annotation \| null>`: selects the next / previous open comment in page order and brings it into view. `null` when none is open. `{ author: '8' }`: only the comments that person started. See [The review summary](#the-review-summary). |
| `getReviewSummary({ format?, title?, textChanges? }?)` | Every comment and text change, by page, with the counts; with `format` (`'csv'`, `'text'`, `'html'`) a string. See [The review summary](#the-review-summary). |
| `getActivity()` | Every step of the review, oldest first: each mark made, reply and resolve, as copies. See [The review summary](#the-review-summary). |
| `startReplay()` · `replayTo(n)` · `playReplay({ speed? }?)` · `pauseReplay()` · `setReplaySpeed(speed)` · `stopReplay()` | The pages as they were after each step of `getActivity()`. See [Replay a review](#replay-a-review). |
| `find(words, { matchCase?, wholeWords? }?)` | `Promise<FindResult[]>`: every match in the PDF, marked on the pages; the first from the page being read is brought into view. See [Find in the PDF](#find-in-the-pdf). |
| `findNext()` · `findPrevious()` · `goToFindResult(index)` | `Promise<FindResult \| null>`: that match becomes the current one, brought into view. `null` without matches. |
| `getFindResults()` · `clearFind()` | The matches (copies) · no search any more |
| `openFind()` · `closeFind()` | Open or close the find bar (the viewer's or `<PdfFindBar>`). Closing clears the search. |
| `renderThumbnail(options)` · `createThumbnailUrl(options)` | See [Thumbnails](#thumbnails) |
| `destroy()` · `isDestroyed()` | See life-cycle |

Everything returned or passed to listeners is a **copy** (except `annotations-change` and `state`), so changing it never changes the instance. To change data, call a method.

Code calls are always allowed, even on locked annotations: `readOnly` stops the *user*, not your code. It is not security; check permissions on your server too.

The four annotation-changing methods return a **Promise** because [before-hooks](#before-hooks) may wait (for a server, for example). Without an async hook the change is still applied, and its events fired, **before the method returns**; the Promise is then already settled.

---

## Undo / redo

Every change to annotations is a **step** you can undo: drawing, moving, resizing, editing text, deleting. `clearAnnotations()` is **one** step, however many annotations it removed.

```js
annotator.undo()              // back one step     -> true if something changed
annotator.redo()              // forward again
annotator.clearHistory()      // forget all steps (e.g. after saving)

annotator.state.canUndo       // reactive: enable / disable your buttons
annotator.state.canRedo

annotator.on('history-change', ({ canUndo, canRedo, undoCount, redoCount }) => {
  undoButton.disabled = !canUndo
  saveLabel.textContent = undoCount ? 'Unsaved changes' : 'Saved'
})

createPdfAnnotator({ history: { limit: 50 } })   // keep 50 steps (default 100)
createPdfAnnotator({ history: false })           // no undo at all
```

In the interface: the toolbar has Undo / Redo buttons, and **Ctrl+Z** (Cmd+Z) undoes, **Ctrl+Y** or **Ctrl+Shift+Z** redoes, when the viewer has focus. While typing in a field, the field keeps its own undo.

**What undo does.** It puts annotations back exactly as they were: same id, same dates, same place in the list (so drawing order is kept). It fires the normal events, so your server sync needs nothing special. Undoing a delete fires `annotation-created`, for example. Those events have `meta.cause = 'undo'` (or `'redo'`), and `meta.source` says who pressed it:

```js
annotator.on('annotation-created', (annotation, { cause }) => {
  if (cause === 'undo') api.restore(annotation)   // it came back: same id as before
  else api.create(annotation)
})
```

**Rules:**

| Rule | Details |
| --- | --- |
| Recorded | Changes by the user and by your code (`add`, `update`, `delete`, `clear`) |
| Not recorded | `setAnnotations()` and v-model: that is "the data", and it **clears** the history. `load()` clears it too. |
| A new change after an undo | Drops what could be redone, like in any editor |
| A change that changed nothing | Not a step (a click on a shape without moving it) |
| Before-hooks | **Do not run** for undo / redo: they put back states your hooks already allowed. Use `meta.cause` in your events to react. |
| Read-only / locked | The **user** cannot undo while the viewer is read-only, or when the step touches a locked annotation. `annotator.undo()` from code still works. |
| Something changed meanwhile | If an annotation of a step was removed or replaced in a way the history did not record, that part is skipped, so undo never brings back or overwrites something it does not know about. |

---

## Styles and the style bar

Every annotation stores its look in `appearance` (see [Annotation types](#annotation-types)). There are two things to change:

**1. An existing annotation:** a normal update. It is one undo step, and hooks and lock rules apply.

```js
annotator.updateAnnotation(id, { appearance: { strokeColor: '#2563eb', strokeWidth: 4 } })
```

**2. The look of the next drawings** ("tool styles", like choosing a pen before drawing):

```js
annotator.setToolStyle('rectangle', { strokeColor: '#2563eb', fillColor: null })  // merged with the current style
annotator.setToolStyle('rectangle', null)                                        // back to the defaults
annotator.getToolStyle('text')            // { textColor, fontSize, fontFamily, bold, ... }
annotator.state.toolStyles.text.fontSize  // reactive

createPdfAnnotator({ toolStyles: { text: { fontSize: 18 }, highlight: { fillColor: '#22c55e' } } })
annotator.on('tool-style-change', ({ type, appearance }) => localStorage.setItem(`style-${type}`, JSON.stringify(appearance)))
```

Tool styles are a preference, not data: they are **not** undo steps. Bad values fall back to the defaults, and unknown keys are dropped.

**The style bar** (`<PdfStyleBar>`) does both. The viewer shows it floating over the top of the pages, only while there is something to style (its `floating` prop); on its own it is always there, with a short hint when there is nothing to style. With an annotation selected it edits that annotation; with a drawing tool active it edits that tool's style (with a reset button). It shows only the controls that fit the type:

| Type | Controls |
| --- | --- |
| Rectangle, ellipse | Line color, width, fill color (or none), fill strength, opacity |
| Arrow | Color, width, arrowhead at start / end, opacity |
| Freehand | Color, width, opacity |
| Highlight | Color, strength |
| Text | Text color, font, size, bold, italic, alignment, background, border, border width, opacity |

- Each change is **one** undo step. The custom color reports when its dialog closes, not on every move.
- A locked annotation is shown with its style, but the controls are disabled. In a read-only viewer the bar is hidden.
- Text boxes resize to their new font by themselves. That correction has `meta.source = 'system'` and is not an undo step of its own.

```vue
<!-- Your palette only (a custom color can still be picked) -->
<PdfAnnotatorViewer :colors="['#e11d48', '#2563eb', '#111827']" />
<!-- Starting styles, read once -->
<PdfAnnotatorViewer :tool-styles="{ rectangle: { strokeColor: '#2563eb' } }" />
<!-- No style bar, or your own in its place -->
<PdfAnnotatorViewer :show-style-bar="false" />
<PdfAnnotatorViewer><template #style-bar="{ annotator, state }">...</template></PdfAnnotatorViewer>
```

---

## The selection menu

A small menu floats next to the selected annotation, with **Color** and **Delete**.

- It sits **below** the annotation, or **above** it when there is no room below. It stays inside the pages area.
- It hides while you drag, resize, draw or type in a text box, and when the annotation scrolls out of view.
- **Color** opens a small style panel (‹ Back, Esc or a click outside returns to Color · Delete):

| Type | In the panel |
| --- | --- |
| Rectangle, ellipse | Colors, **Stroke** (1–12 px), **Fill** on/off, **Opacity** |
| Arrow, freehand | Colors, **Stroke**, **Opacity** |
| Highlight | Colors, **Strength** (Light / Medium / Strong) |
| Text | Colors, **Size** (− / +), **Opacity** |

- The color is the annotation's main color: the line (rectangles and ellipses with a fill get the same fill), the highlight color, or the text color.
- **Every change is one undo step.** Sliders show the change live while you drag, but save only when you let go (the arrow keys save each step). Nothing is sent to your events or hooks until then.
- The panel and the style bar use the same list of values (`src/annotations/styleControls.js`), so they always show the same thing. Everything else (arrowheads, fonts, alignment, borders) stays in the style bar.
- A locked annotation shows "🔒 Locked" instead of the buttons. In a read-only viewer the built-in menu is hidden.

Three ways to change it:

```vue
<!-- 1. Off -->
<PdfAnnotatorViewer :show-selection-menu="false" />

<!-- 2. Your buttons, in our dark box -->
<PdfAnnotatorViewer>
  <template #selection-menu="{ annotation, locked, update, remove }">
    <button :disabled="locked" @click="update({ appearance: { opacity: 0.5 } })">Fade</button>
    <button :disabled="locked" @click="remove">Delete</button>
  </template>
</PdfAnnotatorViewer>

<!-- 3. Your own component; we only place it next to the annotation -->
<PdfAnnotatorViewer>
  <template #selection-popover="{ annotation, placement, close }">
    <MyCommentCard :annotation="annotation" :arrow="placement === 'below' ? 'up' : 'down'" @close="close" />
  </template>
</PdfAnnotatorViewer>
```

What both slots receive:

| Prop | What it is |
| --- | --- |
| `annotation` | The selected annotation (read-only) |
| `locked` | `true` if the user may not change it (locked annotation or read-only viewer) |
| `readOnly` | The viewer is read-only. Your slot is still shown, so you can show information. |
| `placement` | `'below'` or `'above'`: where it was placed (to point an arrow) |
| `update(patch)` | Changes it like the user would: lock rules, before-hooks, one undo step, `source: 'user'`. Returns the Promise of `updateAnnotation` (or `undefined` when refused). |
| `preview(appearance \| null)` | Shows a look on the page **without saving it** (no event, no undo step), for example while your slider is dragged. Save it once with `update()`, which also ends the preview. It is cleared when the selection changes too. |
| `remove()` | Deletes it like the user would |
| `close()` | Deselects it (the menu closes) |
| `editNote()` | Comments, replacements and insertions: opens the box for editing the text. `false` if it can not be edited. |
| `canReply` | The user may comment or answer here (not read-only, not locked). |
| `comment()` | Opens the box next to it; what is typed becomes a reply. `false` when not allowed. |
| `reply()` | Opens its conversation in the comments panel (cursor in the reply field); without a panel, the same as `comment()`. |

A slider of your own, live while dragging and one undo step on release:

```vue
<template #selection-menu="{ annotation, preview, update }">
  <input
    type="range" min="0.1" max="1" step="0.05"
    :value="annotation.appearance.opacity"
    @input="preview({ opacity: +$event.target.value })"
    @change="update({ appearance: { opacity: +$event.target.value } })"
  />
</template>
```

- `#selection-popover` replaces the whole menu, so `#selection-menu` is not used when both are given.
- Typing in an input inside your slot is safe: Delete, Backspace and Ctrl+Z work in the input and do not touch the annotation.
- The same props and slots exist on the `<PdfPages>` block: `:selection-menu="false"`, `:colors`, `#selection-menu`, `#selection-popover`.

**Place your own UI.** Ask the instance where the annotation is (the pages must be on the screen: the viewer, `<PdfPages>` or `mountPages()`):

```js
annotator.getAnnotationRect('a1')
// { pageNumber: 1, left: 420, top: 310, right: 560, bottom: 380, width: 140, height: 70, visible: true }
// or null (unknown id, page not shown, nothing renders the instance)

// Follow it as the user scrolls or zooms (at most once per frame, only when it moved)
const stop = annotator.trackAnnotationRect(() => annotator.state.selectedId, (rect) => {
  if (!rect?.visible) return hideMyMenu()
  showMyMenuAt(rect.left, rect.bottom + 8)
})
stop() // when you no longer need it (destroy() also stops it)
```

The numbers are window pixels, like `element.getBoundingClientRect()`, so they fit a `position: fixed` element directly.

---

## Before-hooks

Events tell you **after** something happened. Hooks let you **decide before**: allow it, change it, cancel it, or wait for your server first.

```js
// Only the author may delete their markup in the interface
annotator.addHook('before-delete', (annotation, { source, user }) => {
  if (source === 'user' && annotation.author?.id !== user?.id) return false
})

// Save to the server first; cancel if that fails; store the server id
annotator.addHook('before-create', async (annotation) => {
  const response = await fetch('/api/markups', { method: 'POST', body: JSON.stringify(annotation) })
  if (!response.ok) return false
  annotation.custom.serverId = (await response.json()).id
})

// Keep moves inside the right half of the page
const remove = annotator.addHook('before-update', (next, { previous, patch }) => {
  next.geometry.x = Math.max(next.geometry.x, 0.5)
})
remove() // take the hook away again
```

| Hook | First argument | Context (second argument) |
| --- | --- | --- |
| `before-create` | the new annotation (a copy, with its id) | `{ source, user }` |
| `before-update` | the annotation **after** the change | `{ source, user, previous, patch, reply? }`. `reply` is `{ action, replyId? }` for a reply or resolve: `action` is `'add'`, `'update'`, `'delete'`, `'resolve'` or `'reopen'`. |
| `before-delete` | the annotation (a copy) | `{ source, user }` |

What a hook returns:

| Return | Effect |
| --- | --- |
| `false` | Cancel the change. The method resolves with `null` (`false` for delete). No events fire. |
| an annotation object | Use it instead (validated again; invalid means nothing happens). |
| nothing / anything else | Go ahead, keeping any changes you made to the argument. |
| a Promise of the above | The change waits for it. |

Rules:

- Hooks run for changes by the **user** and by **your code** (`api`). Check `source` to treat them differently, for example to block only the user.
- They do **not** run for `setAnnotations()` or v-model updates: replacing the list means "this is the data".
- Several hooks of one kind run in the order they were added; each gets the previous one's result. The first `false` stops the chain.
- `before-update` cannot change `id`, `type`, `pageNumber` or `createdAt`.
- `clearAnnotations()` asks `before-delete` once per annotation; the refused ones stay.
- A hook that throws or rejects **cancels** the change and emits `error` with `code: 'hook-failed'`.
- With an async hook, the change and its events happen when the hook finishes, still with the original `source`. Until then the interface shows the old state (a new shape appears when the hook is done). If the annotation is deleted while an update waits, the update is dropped. `destroy()` drops every pending change.
- Hooks complement the user lock rules (`readOnly`, locked annotations); they run after them.

---

## Choosing the tools

Show only the tools your workflow needs, in the order you want:

```vue
<PdfAnnotatorViewer :tools="['select', 'rectangle', 'text-select', 'comment']" />
```
```js
createPdfAnnotator({ tools: ['select', 'arrow', 'comment'] })
annotator.setTools(['select', 'highlight'])   // change later; null = all again
annotator.state.tools                          // ['select', 'highlight']
```

| Rule | Why |
| --- | --- |
| Tools left out have no button, and `setTool()` refuses them (`false`) | So they cannot be reached another way |
| `'select'` is always included (added first if you leave it out) | Without it nothing could be selected, moved or deleted |
| Code-only tools (`'highlight'`, `'underline'`, `'strikeout'`, `'replace'`, `'insert'`) get a button when you list them | A one-click marker in your toolbar |
| Unknown ids are ignored, with a console warning | A typo does not break the toolbar |
| If the active tool is left out, the Select tool becomes active | |
| Default `null`: every toolbar tool, and `setTool()` accepts the code-only ones too | Today's behavior |

- It controls **tools** (making new annotations), not what is shown: existing annotations of every type still appear, can be selected, edited (a comment's note too) and deleted. The Select text menu still offers all its buttons.
- The viewer's `:tools` can change at any time (compared by content, so an inline array is fine). `<PdfToolbar>` follows `state.tools`, so it works the same with building blocks.

---

## Annotation types

Every annotation is plain JSON: `{ schemaVersion, id, type, pageNumber, geometry, appearance, content?, author, createdAt, updatedAt, readOnly, custom, replies, resolved }`. `replies` is `[]` and `resolved` is `null` until someone answers or resolves (see [Comments](#comments)).
All positions are **fractions of the page** (0 to 1), so they survive zoom, resize and layout changes. Every type but `page-comment` has a bounding box `geometry: { x, y, width, height }`; some add more:

| `type` | Extra `geometry` | `content` | `appearance` (defaults) |
| --- | --- | --- | --- |
| `rectangle`, `ellipse` | – | – | `strokeColor '#e11d48'`, `strokeWidth 2`, `fillColor '#e11d48'`, `fillOpacity 0.08`, `opacity 1` |
| `arrow` | `points: [start, end]` | – | `strokeColor`, `strokeWidth 2`, `opacity`, `startStyle 'none'`, `endStyle 'arrow'` (`'none' \| 'arrow'`) |
| `freehand` | `points: [{x, y}, ...]` | – | `strokeColor`, `strokeWidth 3`, `opacity` |
| `highlight` | `rects: [{x, y, width, height}, ...]` (one per line) | `{ quote }` (the highlighted words) | `fillColor '#facc15'`, `fillOpacity 0.45`, `opacity` |
| `underline` | `rects` (like a highlight) | `{ quote }` | `strokeColor '#2563eb'` (the line), `opacity 1` |
| `strikeout` | `rects` (like a highlight) | `{ quote }` | `strokeColor '#e11d48'` (the line), `opacity 1` |
| `replace` | `rects` (the old words, like a strikeout) | `{ quote, text }` (old words, new words) | `strokeColor '#e11d48'` (line and tag), `opacity 1` |
| `insert` | a **spot** on a line of text: give `{ x, y, height }` (`height` = the line's; optional); stored with `width: 0` | `{ text, before, after }` (the new words, and up to 3 words on each side) | `strokeColor '#2563eb'` (caret and tag), `opacity 1` |
| `text` | – | `{ text, autoSize }` | `textColor '#000000'`, `fontSize 14` (PDF points), `fontFamily 'sans' \| 'serif' \| 'mono'`, `bold`, `italic`, `textAlign`, `fillColor null` (background), `strokeColor null` (border), `strokeWidth 1`, `opacity` |
| `comment` | a **point**: give `{ x, y }` (the pin's tip); stored as `{ x, y, width: 0, height: 0 }` | `{ text }` (the note) | `fillColor '#f59e0b'` (the pin; never `null`), `opacity 1` |
| `page-comment` | none: `geometry: null` (a given one is dropped). About its page, with no place on it; nothing is drawn | `{ text }` (the comment) | none: `{}` (no tool style either) |

- For `arrow`, `freehand` and `highlight`, the box is **derived** from the points / rects. To move or scale one from code, patch the box and the points follow: `updateAnnotation(id, { geometry: { x: 0.4 } })`.
- `text.autoSize: true` means the box grows with the text (made by a click); `false` means a fixed width where text wraps (made by dragging, or after resizing). The height always follows the text.
- Marks and corrections on **turned text** (a page stored rotated, or a sideways label) also have `geometry.rotation`: `90`, `180` or `270`, clockwise. It is left out for normal text. From code, give it to draw the line / tag along such text.
- **Colors** must be real CSS colors: `#e11d48`, `red`, `rgb(...)`, `hsl(...)`, `oklch(...)`, or your own `var(--brand)`. Anything else (such as `url(...)`, which would make every reader's browser contact that address) falls back to the default. `strokeWidth` is limited to 100 and `fontSize` to 1000.
- Unknown appearance keys are dropped and invalid values fall back to the default; use `custom` for your own data.
- A comment pin has the same size on screen at every zoom (28 px), like a map marker. It is moved, never resized.

**In the interface:**

| Tool | Draw | Select tool |
| --- | --- | --- |
| Arrow | drag from tail to tip | click the line; drag an end to re-aim, the line to move |
| Freehand | draw; the line is smoothed and simplified | click on the stroke; move, 8 handles scale it |
| Select text | drag across words (several lines or pages). A menu appears **above** them (below when there is no room): **Highlight · Underline · Strikeout · Replace**. A mark is made per page, each one undo step. Esc, another tool or a click elsewhere = nothing made. It works on the PDF's text only: empty space (or a scanned page without text) does nothing. | click on the words to select a mark, Delete to remove. Marks do not move. |
| *(code only)* `setTool('highlight')`, `setTool('underline')`, `setTool('strikeout')` | drag across words: marked at once, no menu (one mark per page, each one undo step). Text only: empty space does nothing. The style bar shows that mark's color. | |
| Select text, a click *between* words | a small caret appears with one button: **Insert text**. See [Correcting text](#correcting-text-replace-and-insert). | click the tag, caret or old words to select; double-click, or Edit, to change the new text. Not moved or resized. |
| *(code only)* `setTool('replace')`, `setTool('insert')` | drag across words / click between words: the box for the new text opens at once | |
| Text | click (box grows) or drag (fixed width), then type. Enter = new line; Esc, Ctrl/Cmd+Enter or click outside = done. Empty = not created. | double-click to edit (emptying deletes it); left/right handles set the width; with the Text tool, a click on a text edits it |
| Comment | click: a pin appears and a box asks for the note. Enter or Save = create it (one undo step); Shift+Enter = new line; Esc or Cancel = nothing created; click outside = save (an empty note creates nothing). | click to select (the menu shows the note with Edit · Color · Delete); drag to move; double-click, or Edit, to change the note. With the Comment tool, a click on a pin edits it. |

---

## Selecting text: highlight, underline, strikeout

With the **Select text** tool, the user selects words and then chooses what to do with them:

```
  ┌──────────────────────────────────────────────────────┐
  │ 🖍 Highlight   U Underline   S Strikeout   ⇄ Replace │
  └──────────────────────────────────────────────────────┘
        Viewer Features
```

- Nothing is created until a button is clicked. Each page of the selection gets its own mark (and undo step).
- It works on the PDF's **text only**: dragging on empty space, or on a scanned page without text, does nothing. (To mark an area, draw a rectangle.)
- The marks use their tool styles: with the Select text tool active, the style bar shows the color of each (`setToolStyle('underline', { strokeColor: '#16a34a' })` from code).
- Underline and strikeout lines follow the text size, so they zoom with the page.

**One mark, no menu.** For a "marker" button in your own toolbar, use one of the code-only tools. The words are marked as soon as the drag ends:

```js
annotator.setTool('underline')   // or 'highlight', 'strikeout'
annotator.setToolStyle('underline', { strokeColor: '#16a34a' })   // optional: its color
```

These tools are not in our toolbar, and they also work on text only.

Your own buttons in the same menu:

```vue
<PdfAnnotatorViewer>
  <template #text-selection-menu="{ text, pages, highlight, strikeout, close }">
    <button @click="highlight()">Highlight</button>
    <button @click="strikeout()">Delete this</button>
    <button @click="translate(text); close()">Translate</button>
  </template>
</PdfAnnotatorViewer>
```

| Slot prop | What it is |
| --- | --- |
| `text` | The selected words |
| `pages` | `[{ pageNumber, quote, rects, rotation }]`: what was selected on each page |
| `highlight()` · `underline()` · `strikeout()` | Make that mark (one per page) and close. Resolves with the new annotations (`null` where a hook refused). |
| `replace(text?)` | Replace the words: with `text` at once, without it our box asks. Resolves with the new annotations (`[]` when cancelled). |
| `close()` | Drop the selection; nothing is made |

---

## Correcting text: replace and insert

Two annotations that say exactly what to change. They do **not** change the PDF file: they are instructions for whoever edits the document.

| Topic | Replace text | Insert text |
| --- | --- | --- |
| Meaning | "put this instead" | "add this here" |
| With **Select text** | select words, click **Replace**, type | click between two words, click **Insert text**, type |
| From code (box opens at once) | `annotator.setTool('replace')` | `annotator.setTool('insert')` |
| On the page | a line through the old words, the new ones in a tag above | a caret between the words, the new ones in a tag below |
| `content` | `{ quote: 'colour', text: 'color' }` | `{ text: 'very', before: 'this is', after: 'good' }` |

- In the box: Enter or Save = create (one undo step); Shift+Enter = new line; Esc or Cancel = nothing created; a click outside saves (an empty box creates nothing).
- A click inside a word means the nearest end of that word.
- A replacement **across pages**: the new text goes on the first page, and the words on the next pages become strikeouts in the same color (one undo step per page).
- A long new text is cut with "…" in its tag. Hovering the tag, selecting it, or the annotation list shows more; read-only viewers can select it too.

From your own code:

```js
await annotator.addAnnotation({
  type: 'replace',
  pageNumber: 1,
  geometry: { rects: [{ x: 0.1, y: 0.2, width: 0.08, height: 0.016 }] },
  content: { quote: 'colour', text: 'color' },
})

// A list of corrections for the author
const corrections = annotator.getState().annotations
  .filter((a) => a.type === 'replace' || a.type === 'insert')
  .map((a) => a.type === 'replace'
    ? `p.${a.pageNumber}: "${a.content.quote}" -> "${a.content.text}"`
    : `p.${a.pageNumber}: add "${a.content.text}" after "${a.content.before}"`)
```

Your own buttons after a click between words:

```vue
<PdfAnnotatorViewer>
  <template #text-insert-menu="{ before, after, insert, close }">
    <button @click="insert(',')">Add comma</button>  <!-- at once -->
    <button @click="insert()">Add text…</button>     <!-- our box asks -->
  </template>
</PdfAnnotatorViewer>
```

If you replace `#text-selection-menu` but not `#text-insert-menu`, a click between words offers nothing: your menu decides what is available.

---

## Comments

A comment is a pin on the page with a short note. **Any** annotation can also have a conversation: replies, and Open / Resolved. They are saved in the annotation (`replies`, `resolved`); the library sends nothing anywhere.

```js
const reply = await annotator.addReply(id, 'Looks good') // author: the current user
await annotator.updateReply(id, reply.id, 'Looks good to me')
await annotator.deleteReply(id, reply.id)
await annotator.resolve(id) // resolved: { by, at }
await annotator.reopen(id) // resolved: null
```

| Method | Returns |
| --- | --- |
| `addReply(id, text)` | `Promise<Reply \| null>`: a copy of the stored reply; `null` for an unknown id, empty text, or a cancel |
| `updateReply(id, replyId, text)` | `Promise<Reply \| null>`. Its author and `createdAt` stay; `updatedAt` changes |
| `deleteReply(id, replyId)` | `Promise<boolean>` |
| `resolve(id)` · `reopen(id)` | `Promise<Annotation \| null>`: `null` when it already was resolved / open |

- A reply is `{ id, author, text, createdAt, updatedAt }`; `resolved` is `{ by, at }` or `null`.
- They work like `updateAnnotation()`: `before-update` hooks run (with `context.reply`), each is **one undo step**, and `annotation-updated` fires before the reply event.
- In the interface (the comments panel, `<PdfComments>`), only the author of a reply can change or delete it; anyone can answer and resolve. Nobody can in a read-only viewer or on a locked annotation. Your code is not stopped by these rules.
- **On the pages:** the menu of an annotation without replies has **Comment**: a box opens next to it, and what is typed becomes its first reply. With replies it has **Reply** (with the number of answers after that first comment), which opens the comments panel (or, without one, the same box). In the panel that first reply is shown as the opening comment, named after its author. Annotations with replies show a badge with the number of comments (`comment-badges`); `comment-after-draw` opens the box right after each new shape or text mark (on by default in the full viewer; not for the freehand pen, text boxes or pins). `comment-after-draw="required"`: Esc or a click elsewhere takes the new annotation back (no Redo step is left).
- **One drawing at a time (full viewer):** after a drawing the tool goes back to Select with the new annotation selected. A double-click on a toolbar tool keeps it (a dot on the button) until Esc or another tool; the freehand pen always stays on. Esc with nothing selected goes back to Select. `keep-tool` (default `false` in the full viewer, `true` in `<PdfPages>` and `mountPages()`) keeps every tool on.
- **Page comments:** with `page-comments` (default `true` in the full viewer, `false` in `<PdfComments>`), a box at the bottom of the comments panel posts a comment about the page being read ("Comment on page 3…"): an annotation of type `page-comment` with `geometry: null`. Its card says "Page 3" and sorts before what is placed on that page; a click goes to the page (`scrollToAnnotation()` goes to the page's top, `getAnnotationRect()` is `null`). Its text is its opening comment: only its author changes or deletes it on the card, and deleting it removes the page comment. `before-create` hooks, undo, replies and resolving work as for any annotation. Code that reads `geometry` must skip this type.
- Live updates between people, @mentions and notifications are not built in: load the newest list from your server with `setAnnotations()`.

```js
// Your own comment list: click = go to the pin
annotator.scrollToAnnotation(comment.id) // goes to its page, centers it, selects it
```

- `custom` is any JSON you like. It is saved, copied and returned with the annotation, and never changed by the library.
- `scrollToAnnotation(id, { select: false })` only scrolls. It returns a Promise: `true` when the annotation is on screen. The annotation list uses it too, so a click there centers the annotation.
- In a read-only viewer, selecting a comment still shows its note, so reviewers can read it.

---

## The review summary

The end of a review: go through what is still open, then hand on a list of everything.

```js
annotator.state.openComments              // 4
await annotator.nextOpenComment()         // selected, brought into view; after the last, the first
await annotator.previousOpenComment()
await annotator.nextOpenComment({ author: '8' })  // only the comments the person with id '8' started
const { title, pageCount, counts, rows } = annotator.getReviewSummary()
const csv = annotator.getReviewSummary({ format: 'csv' })
```

| Topic | Details |
| --- | --- |
| An open comment | Any annotation with a conversation (`resolved: null`): a pin, a page comment, a mark with replies |
| Where `nextOpenComment()` starts | From the selected annotation's place (it need not be open itself), or from the top of the page being read when nothing is selected |
| The order | By page, then from top to bottom, then from left to right (page comments first on their page) |
| What it does | Selects it, shows the viewer's Comments tab (a `<PdfComments>` on the Resolved tab goes back to Open), and brings it into view. Source `'api'` (the arrows and **N**: `'user'`). |
| `author` | An id (a string, or a number taken as its text): only the comments whose starter has that `author.id` (a pin's or page comment's author; on a mark, who wrote its first reply). When the selected comment is that person's only open one, the same one again. Nobody with open comments: `null`, nothing changes. `null` or left out: everyone's, whatever a People button shows. Anything else warns and counts everyone's. |

**`getReviewSummary()`** gives `{ title, pageCount, counts: { comments, open, resolved, textChanges }, rows }`. One row for each comment and, unless `textChanges: false`, each replacement, insertion and strikeout:

| Row field | Meaning |
| --- | --- |
| `id`, `type`, `pageNumber` | The annotation |
| `mark` | `'Highlight “Thursday at 10:30”'`, `'Replacement “recieve” → “receive”'`, `'Insertion “the” before “end”'`, `'Comment'`, `'Rectangle'`... |
| `author`, `createdAt` | Who wrote the comment (a pin's own author; on a mark, who wrote its first reply) |
| `comment` | The comment, `''` when a conversation has none, `null` for a text change without a conversation |
| `answers` | `[{ author, text, createdAt }]` |
| `state`, `resolvedBy`, `resolvedAt` | `'open'` / `'resolved'`, or `null` for a text change without a conversation |

| `format` | The string |
| --- | --- |
| `'csv'` | A BOM, then `Page, Who, Date, Mark, Comment, Answers, State, Resolved by`, Windows line ends. Dates in the reader's time zone (`2026-12-22 10:04`). A cell starting with `=`, `+`, `-`, `@` or a tab gets a `'` in front (no formulas in Excel). |
| `'text'` | Plain lines, for an email or a chat |
| `'html'` | A whole page with a table, as **Print** prints it |

The title is the `title` option, else the viewer's `title` prop, else the PDF's file name without `.pdf` (`''` for data). Each row is a copy. After `destroy()` the rows are `[]`.

**`getActivity()`** gives what happened, oldest first: `[{ number, kind, at, author, annotationId, replyId, type, pageNumber, text }]`, copies (`[]` after `destroy()`). The steps come from the times the annotations keep, so moving, restyling, editing words, reopening and deleting are not in it (a reopened conversation loses its resolve step).

| Step field | Meaning |
| --- | --- |
| `number` | From `1` |
| `kind`, `at` | `'made'` (the annotation's `createdAt`), `'reply'` (the reply's `createdAt`) or `'resolve'` (`resolved.at`) |
| `author` | Who made it, wrote it or resolved it; `null`: nobody known |
| `annotationId`, `type`, `pageNumber` | The annotation |
| `replyId` | The reply of a `'reply'` step, or the first comment that came with a mark; else `null` |
| `text` | What was said: a pin's or page comment's words, the reply, or that first comment; else `null` |

A mark's first reply is part of its `'made'` step when its author is the mark's (by `author.id`; also both unknown) and it was written at most 10 minutes later: the comment asked for after drawing. A pin's or page comment's replies are always answers. Steps at the same time: on one annotation, made, its replies in order, then the resolve; on different ones, the panel's place order (page, top, left). A reply or resolve dated before its annotation (broken data) is sorted right after it, keeping its own `at`.

**In the interface.** `<PdfComments>` has two arrows at the end of its Open / Resolved / All row and a **Summary** button in its header (props `comment-arrows` and `summary`, both default `true`; the full viewer passes its own). With 2 or more people who started comments, a **People** button before **Summary** (prop `person-filter`, default `true`) shows only one person's: the tabs count theirs, a line says "Only Ben’s comments" (**Show everyone**), the arrows and **N** go through theirs ("Open comment 1 of 3 by Ben, page 1."), and every `<PdfPages>` strip of the instance fades the other lines. The selected card shows anyway; the summary stays whole. The choice belongs to the instance: it stays while the panel is closed, and goes back to everyone when another PDF loads, when the panel goes away and with `person-filter` off. Comments with no `author.id` count together as Anonymous; a person's name is the one on their newest comment. **N** / **Shift+N** go to the next / previous open comment in the panel, on the pages and anywhere in the full viewer, not while typing, and only while such a panel is shown. **Summary** opens `<PdfReviewSummary>`: a window (a native `<dialog>`) with the rows; a row goes to its mark; **Copy** (an HTML table and plain text), **Print** (only the summary, through a hidden frame) and **Save as CSV** (`"<title> review.csv"`). Keys pressed in the window act on nothing behind it.

---

## Replay a review

The pages (and the strip of every `<PdfPages>` of the instance) show the annotations as they were after a step of `getActivity()`: only those made by then, with the replies written by then, and `resolved: null` until its step. Each shows as it is now (its place, colour and words). `state.replay` is `{ on, step, total, playing, speed }`: `step` from `1` (`0` while off), `total` the number of steps (also while off), `speed` `1`, `2` or `4` (default `1`, kept for the next replay). `replay-change` sends the same, once per change.

| Method | What it does |
| --- | --- |
| `startReplay()` | Step 1, paused; the pages go to its mark. `Promise<boolean>`: `false` with nothing to replay; `true` when it is already on. |
| `replayTo(n)` | Step `n`, rounded and kept between 1 and the last; starts the replay when it is off. Playing goes on from there. Not a number: a warning, nothing changes, `false`. |
| `playReplay({ speed? }?)` | Plays from the step shown (off, or at the last step: from step 1), one step every 1000 ms ÷ speed, and stops at the last step. |
| `pauseReplay()` | `true` when it was playing |
| `setReplaySpeed(speed)` | `1`, `2` or `4`; it does not start playing. Another value: a warning, `false`. |
| `stopReplay()` | Back to now; the tool from before comes back. `true` when it was on. |

**While it is on**, the user can only look (as read-only): the tools, undo / redo, answering, resolving and selecting are off, and `selectAnnotation(id)` gives `false`. It starts with nothing selected and the Select tool. The pages go to each step's mark when it is not on screen; scrolling the pages (wheel, touch, scrollbar, the keys, the toolbar's page arrows) pauses playing. Nothing about the data changes: no `annotations-change`, `history-change` or v-model update, and `canUndo` stays. Your code may still change the annotations: the steps are counted again and the step shown stays (when it is gone, the same number); with nothing left, it ends. `load()` and `destroy()` end it.

**In the interface.** While a replay bar is on screen (the full viewer's, its `#replay-bar` slot, or `<PdfReplayBar>`), the toolbar has a **Replay** button before Find (greyed out with nothing to replay). The bar shows only while a replay is on: who did what and when, Play / Pause, the step before and after, a slider with a tick for each step (at most 100) and the day names, "6 of 19", the speed (1× → 2× → 4×) and ×. Keys while it is on: Space plays or pauses (not on a button), ← and → step, Esc ends it. The pages ring the step's mark; its line on the strip stands out. `<PdfActivity>` becomes the story: titled Replay, the step shown marked and kept in view, later steps pale; a click goes to that step. The full viewer shows that panel without its tabs, opening it for the replay and closing it after (not on a narrow viewer, where the panels float over the pages; there an open panel ends above the bar). Prop `replay` (default `true`) takes it away.

---

## Marks on the scrollbar

A thin strip next to the scrollbar of the pages: one line per annotation, at its place in the whole PDF and in its main colour.

| Where | Prop / option | Default |
| --- | --- | --- |
| `<PdfAnnotatorViewer>` | `scroll-marks` | `true` |
| `<PdfPages>` | `scroll-marks` | `false` |
| `mountPages()` | `scrollMarks` (also in `update()`) | `false` |
| `renderPage()` | none: one page has no long scrollbar; the option and `parts.scrollMark` warn | |

`true`: every annotation. `'comments'`: only those with a comment (pins, page comments, annotations with replies). `false`: no strip, and no room kept for it. `mountPages()` warns about any other value.

- **Places.** In a scrolling layout they are measured from the pages, so a mark on screen sits next to the scrollbar thumb. In a paged layout (one or two pages at a time) each page is an equal part. The middle of the annotation counts; a pin's tip; a page comment sits at the top of its page.
- **Lines.** Closer than 5 px: one thicker line, with the first annotation's colour. Grey when all of its annotations are resolved. A ring for the selected one. A page comment has the colour of new comment pins.
- **Pointing** shows a box: the page, the type and author, the first words of its comment, "Resolved". For a shared line: the annotations (up to 4, then "and 2 more").
- **A click** scrolls the pages next to that strip to the (first) annotation, selects it and opens its menu (`source: 'user'`). With two views of one annotator, the other view does not move. In a paged layout the current page changes.
- **No strip** while the whole PDF fits without scrolling.
- **Fit width.** With the strip on, the pages leave 10 px for it, so no page sits under it. A page zoomed in wider than the view can pass under it; only the lines take clicks.
- **For the mouse:** hidden from screen readers, not in the Tab order. The comments panel and the annotation list do the same job for the keyboard.

**Your own look:** the slot `#scroll-mark="{ marks, color, resolved, selected }"` (viewer and `<PdfPages>`), or `parts.scrollMark` in `mountPages()`. It replaces the look of one line; the line stays a button, so a click still goes there. `marks` are `MarkPosition`s, top first.

**Your own strip:** `annotator.getMarkPositions({ only: 'all' | 'comments' })` returns `MarkPosition[]`, sorted from top to bottom:

```ts
interface MarkPosition {
  id: string
  annotation: Annotation   // a copy
  pageNumber: number
  position: number         // 0 = the top of page 1, 1 = the end of the last page
  color: string | null     // its main colour
  resolved: boolean
  hasComment: boolean
}
```

Measured from the scrolling pages made last when they are on screen in a scrolling layout; otherwise each page is an equal part. `[]` while no PDF is open, and after `destroy()`. Another `only` warns and counts every annotation.

---

## Find in the PDF

Find words in the PDF's text. Every match is marked on the pages (all views: `<PdfPages>`, `mountPages()`, `renderPage()`) and on the strip next to the scrollbar; the current one has a ring.

```js
const found = await annotator.find('chapter', { wholeWords: true })
found[0]            // { index: 0, pageNumber: 2, text: 'Chapter', before: '', after: ' 1: Basics…', rects, rotation: 0, position: 0.23 }
annotator.findNext()        // the next one becomes current, brought into view
annotator.state.find        // { open, query, matchCase, wholeWords, total, current, searching, hasText }
annotator.on('find-change', ({ total, current, result }) => show(`${current + 1} of ${total}`))
```

| Method | What it does |
| --- | --- |
| `find(words, options?)` | A new search (any search still running stops; its promise resolves with `[]`). Resolves with every match once the whole PDF is read. Waits for a PDF that is still opening. Words that are not a string warn and clear the search. |
| `findNext()` · `findPrevious()` | The next / previous match. After the last comes the first (only once the whole PDF is read). |
| `goToFindResult(index)` | That match (`0` = the first). A number that is not a match warns. |
| `getFindResults()` | Every match (copies). |
| `clearFind()` | No search: the marks go. The bar stays as it is. |
| `openFind()` · `closeFind()` | The find bar. Opening puts the cursor in it and searches the last words again; closing clears the search. |

**What matches:**

| Rule | Example |
| --- | --- |
| Upper and lower case alike, unless `matchCase` | `chapter` finds `Chapter`, `CHAPTER` |
| Spaces and line breaks: any run counts as one | `of the` finds `of` at the end of a line and `the` on the next |
| Every other character is itself (no patterns) | `10.30` finds `10.30`, not `10:30`; `(a+b)` works |
| `wholeWords`: not inside a longer word | `page` does not find `pages`; a hyphen ends a word: `pdf` finds `vue-pdf` |
| Joined letters (ligatures) are the separate letters | `office` finds `o`+`ﬃ`+`ce` |
| Accents are not ignored | `cafe` does not find `café` |

**`FindResult`:** `{ index, pageNumber, text, before, after, rects, rotation, position }`. `rects` and `rotation` are as for a highlight (so `addAnnotation({ type: 'highlight', pageNumber, geometry: { rects, rotation } })` marks a match); `before` / `after` are about 40 characters of text around it; `position` is its place in the whole PDF, as in [`getMarkPositions()`](#marks-on-the-scrollbar).

**The current match** is the first one on or after the page being read. A search, `findNext()` and the others bring it into view in the pages made last, and only when it is not already all on screen. In a paged layout the current page changes. `renderPage()` shows its own page: follow `find-change` (`result.pageNumber`) and call `update({ pageNumber })`.

**`state.find.searching`:** a long PDF is read a few pages at a time, so `total` counts up meanwhile (`find-change` tells each step). The text of each page is read once per document. Another PDF opened while words are searched: they are searched in it too. `hasText` is `false` when the whole PDF has no text at all (a scan).

**The find bar.** The full viewer has one (`find` prop, default `true`; your own with the `#find-bar` slot); for building blocks there is `<PdfFindBar>`. While a bar is on screen, the toolbar has a Find button and Ctrl+F (Cmd+F) in the viewer or the pages opens it; without one, Ctrl+F stays the browser's own Find. In the bar: Enter / Shift+Enter, Match case, Whole words, Esc to close.

**A click on a found word** with the Select tool offers the text menu (Highlight, Underline...) as if the word was selected; read-only, it only becomes the current match. A mark lying on the word is selected instead, as before.

---

## Thumbnails

Images of pages, for your own page picker, annotation list, report or email. Annotations are **not** drawn on them. They are for **small previews**, not for the page people read: text in an image can't be selected and large images get blurry. For that, use `<PdfPages>` or [`mountPages()`](#mountpages-the-pages-without-a-vue-template).

**Option A: managed URL (simplest, no leaks).** The library revokes the URL when the document is replaced or the instance is destroyed:

```js
const thumb = await annotator.createThumbnailUrl({ pageNumber: 1, maxWidth: 160 })
img.src = thumb.url
img.width = thumb.width       // CSS size; the bitmap is sharper (pixelRatio)
img.height = thumb.height

// Optional: the image left your UI earlier than that
thumb.revoke()
```

**Option B: raw Blob (you own the URL).** For uploading, caching in IndexedDB, or your own URL handling:

```js
const thumb = await annotator.renderThumbnail({ pageNumber: 1, maxWidth: 160 })
const url = URL.createObjectURL(thumb.blob)
// ...you must call URL.revokeObjectURL(url) when the image is removed,
// when the document is replaced (listen to 'document-loading') and on teardown.
```

| Option | Default | Meaning |
| --- | --- | --- |
| `pageNumber` | *(required)* | 1-based, like the rest of the API |
| `maxWidth` / `maxHeight` | `maxWidth: 132` when neither is given | The page is scaled to fit **inside** this box, keeping its proportions. Give both to fit mixed portrait / landscape pages into equal slots. |
| `pixelRatio` | screen ratio, at most `2` | Bitmap pixels per CSS pixel. The bitmap's longest side is capped at 2048 px. |
| `type` | `'image/png'` | `'image/png' \| 'image/jpeg' \| 'image/webp'`. The result's `type` is what the browser really produced. |
| `quality` | `0.85` | 0–1, for jpeg / webp only |
| `signal` | | An `AbortSignal`. Abort when the thumbnail scrolls out of view; a request still waiting never renders. |

**Result:** `{ pageNumber, blob, type, width, height, pixelWidth, pixelHeight }` (+ `url`, `revoke()` for `createThumbnailUrl`). `width`/`height` are the display size in CSS pixels.

**Built in:**
- **Cache.** The same page with the same options returns the stored image (same Blob) instantly. Up to 100 per document; the least recently used are dropped first.
- **Queue.** At most 2 pages render at once, so requesting every page at once is safe.
- **Cancelling.** Your `signal` rejects with its reason (a `DOMException` named `AbortError`, like `fetch()`). Replacing the document rejects pending requests with code `document-changed`, and `destroy()` rejects them with `destroyed`.

```js
// Lazy thumbnails in a long list
const controller = new AbortController()
annotator.createThumbnailUrl({ pageNumber: n, maxWidth: 120, maxHeight: 160, signal: controller.signal })
  .then((thumb) => (img.src = thumb.url))
  .catch((error) => { if (error.name !== 'AbortError') console.error(error) })
// scrolled away before it finished:
controller.abort()
```

---

## Errors

Every error has a stable **`code`**. Branch on the code, never on the message: messages may be reworded (or you may want your own text), codes will not change.

```js
annotator.on('error', ({ code, message, status }) => {
  switch (code) {
    case 'not-found':         return showUploadAgain()
    case 'access-denied':     return redirectToLogin()          // status 401 / 403
    case 'network-error':     return toast('Check your connection')
    case 'invalid-pdf':       return toast('That file is not a PDF')
    case 'password-required': return askForPassword()      // the load waits: see Password-protected PDFs
    default:                  return toast(message)
  }
})
```

**On the `error` event** (`{ code, message, error, ... }`; `error` is the original error, for logs):

| `code` | When | Extra fields |
| --- | --- | --- |
| `not-found` | The server answered 404 (or 410) | `status` |
| `access-denied` | The server answered 401 or 403 | `status` |
| `network-error` | No answer: offline, server down, unknown host, or blocked by CORS | |
| `invalid-pdf` | The data is not a PDF, or it is damaged | |
| `password-required` | The PDF is password protected. Not a failure: the load waits for `submitPassword()` | |
| `password-incorrect` | The password given was wrong. The load waits for another `submitPassword()` | |
| `worker-mismatch` | The PDF.js worker file has another version | |
| `file-unreadable` | The browser could not read a chosen `File` | |
| `load-failed` | Opening failed for another reason (another HTTP status, unknown error) | `status` when there is one |
| `invalid-options` | `src` / `load()` got something unusable: a PDF source (the PDF is closed), or an `annotations` list (`load()` was refused, nothing changed) | |
| `render-failed` | A page could not be drawn | `pageNumber` |
| `hook-failed` | A before-hook threw or rejected; the change was cancelled | `hook` |

When opening fails, `load()` resolves `false` and `state.errorMessage` holds the message as well. There are two exceptions: the password codes (nothing failed yet, `state.errorMessage` stays empty), and a refused `annotations` list (the current PDF is still fine, `state.errorMessage` does not change; the message is also logged in the console).

**On errors that methods throw or reject with** (`PdfAnnotatorError`, e.g. from `renderThumbnail()`):

| `code` | When |
| --- | --- |
| `no-document` | No PDF is open (still loading, failed, or none given) |
| `invalid-page` | Page number not an integer from 1 to the page count |
| `invalid-options` | An option has a wrong type or value |
| `document-changed` | The document was replaced or closed while the work was running |
| `destroyed` | The instance was destroyed |
| `render-failed` | PDF.js could not draw the page (see `error.cause`) |

```js
import { PdfAnnotatorError, ERROR_CODES } from 'vue-pdf-annotator'
// ERROR_CODES: every code with a one-line description
```

---

## Saved data and versions

Every annotation carries **`schemaVersion`** (today `2`, exported as `SCHEMA_VERSION`; version 2 added `replies` and `resolved`). Save annotations exactly as you get them, one by one or as a list, and give them back later: the library reads the version and handles the rest.

| Loaded data | What happens |
| --- | --- |
| Current version | Used as is |
| Older version, or no `schemaVersion` (saved before versions existed, including the first flat format `{ x, y, width, height, color }`) | **Upgraded automatically**, step by step. Exports then carry the current version. |
| A **newer** version (saved by a later release) | **Not loaded**, with one console warning asking to update the library, instead of being shown wrongly. `addAnnotation()` resolves `null`; lists skip it. |
| An invalid version (not a whole number ≥ 0) | Not loaded, with a warning |

The version is on **each** annotation, not around the list, because annotations are often stored one per row (for example from the `annotation-created` event). Updates and hooks cannot change it.

---

## Building blocks

The full viewer is made of these parts. Use them in your own layout, around your own instance:

```vue
<script setup>
import { createPdfAnnotator, provideAnnotator, PdfPages, PdfThumbnails, PdfToolbar } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const annotator = provideAnnotator(createPdfAnnotator({ src: '/file.pdf', user: { id: '7', name: 'Ana' } }))
</script>

<template>
  <PdfToolbar />
  <div style="display: flex; height: 600px">
    <PdfPages style="flex: 1" />
    <PdfThumbnails style="width: 160px" />   <!-- on the right -->
  </div>
</template>
```

| Component | What it is |
| --- | --- |
| `<PdfPages>` | The pages: rendering, drawing, selecting, moving, text editing, text highlighting, Delete / Esc, the [selection menu](#the-selection-menu), and the loading / error / empty states. Props `selection-menu` (default `true`), `colors`, `comment-after-draw` (`true`, `false` or `'required'`; default `false`), `comment-badges` (default `true`), `keep-tool` (default `true`) and [`scroll-marks`](#marks-on-the-scrollbar) (default `false`). Slots: `#loading`, `#password-prompt`, `#error="{ message, passwordCancelled, retryPassword }"`, `#empty`, `#selection-menu`, `#selection-popover`, `#text-selection-menu`, `#text-insert-menu`, `#scroll-mark`. Exposes `scrollToPage(n)`. |
| `<PdfThumbnails>` | Scrolling column of page previews (PDF only, no annotations). Click = go to page; the current page is highlighted and kept in view. Prop `width` (default 132). Event `select(pageNumber)`. With [`loadOnDemand`](#large-pdfs-load-on-demand), pages not opened yet show a placeholder (needs a `<PdfPages>` showing the same instance). |
| `<PdfOutline>` | The document's table of contents. Click = go to page. Event `select(pageNumber)`. |
| `<PdfToolbar>` | Page navigation, zoom, layout, undo / redo and tool buttons; a Find button while a find bar is on screen, and a Replay button while a replay bar is. |
| `<PdfFindBar>` | The find bar: the words, "2 of 9", the arrows, Match case and Whole words. Shown only while Find is open, where you put it. While it is on screen, the toolbar has a Find button and Ctrl+F in the pages opens it. See [Find in the PDF](#find-in-the-pdf). |
| `<PdfStyleBar>` | Colors, widths and fonts for the selected annotation, or for the next drawing. Prop `colors` (your palette). See [Styles](#styles-and-the-style-bar). |
| `<PdfAnnotationList>` | All annotations by page: click to select and jump, trash button to delete. Event `select(annotation)`. |
| `<PdfComments>` | The conversations: answer, change your own replies, resolve. Props `default-filter` (`'open'`, `'resolved'`, `'all'`), `page-comments` (default `false`), `comment-arrows`, `summary` and `person-filter` (default `true`, see [The review summary](#the-review-summary)). Event `select(annotation)`. Slot `#empty="{ filter, readOnly, person }"` (`person`: `{ id, name }` of who the People button shows, or `null`). |
| `<PdfReviewSummary>` | The review summary in a window: `v-model:open`, props `title` and `text-changes` (default `true`). See [The review summary](#the-review-summary). |
| `<PdfActivity>` | What happened, day by day (`getActivity()`): who made, answered or resolved what, on which page and when, with what was said (two lines at most). **You** for the current user. A click selects the annotation and scrolls to it; the steps of the selected annotation are marked. Event `select(annotation)`. The full viewer shows it with `'activity'` in `panel-tabs`. During a replay it is the story of the review: a click goes to that step. |
| `<PdfReplayBar>` | The bar of a replay, shown only while one is on, where you put it. While it is on screen, the toolbar has a Replay button. See [Replay a review](#replay-a-review). |

**Giving them the instance.** Either pass it to each block (`<PdfPages :annotator="annotator" />`), or call `provideAnnotator(annotator)` once in a parent's `setup()` and leave the prop out. The prop wins when both exist. A block without an instance throws a clear error. The instance is read once, when the block is created.

**Sizes.** `<PdfPages>`, `<PdfThumbnails>`, `<PdfOutline>` and `<PdfAnnotationList>` fill their box and scroll inside it, so give them (or their parent) a height.

**Themes.** On its own, each block takes `theme="light | dark | amber"`. Inside `<PdfAnnotatorViewer>` they use the viewer's theme. All colors are CSS variables (`--pdfpv-accent`, ...) you can override on `.pdfpv-root`.

**Everything goes through the instance.** The blocks have no special access: what they do, you can do with `annotator.state` and the methods. Their changes are reported with `source: 'user'`, and lock rules and before-hooks apply to them. So you can replace any block with your own (for example your own toolbar) and the rest keeps working.

`useAnnotator()` is exported too, for your own components: `const annotator = useAnnotator()` returns the provided instance.

---

## mountPages: the pages without a Vue template

The same pages as `<PdfPages>`, in any HTML element:

```js
import { createPdfAnnotator } from 'vue-pdf-annotator/core'
import { mountPages } from 'vue-pdf-annotator'          // not in /core: it draws an interface
import 'vue-pdf-annotator/style.css'

const annotator = createPdfAnnotator({ src: '/file.pdf', user: { id: '7', name: 'Ana' } })
const pages = mountPages(annotator, { container: document.querySelector('#pages') })

annotator.setZoom('fit-width')
annotator.setTool('rectangle')
pages.update({ theme: 'dark' })
pages.unmount()
```

| Option | Default | What it does |
| --- | --- | --- |
| `container` | | The element. Required. What is already in it stays. Missing or not an element: a `TypeError` that says what to do |
| `theme` | `'light'` | `'light'`, `'dark'`, `'amber'` |
| `colors` | our palette | The colors in the selection menu |
| `selectionMenu` | `true` | `false`: no menu next to the selected annotation |
| `commentAfterDraw` | `false` | `true`: right after a shape is drawn (or words are marked), the box for a comment on it opens. `'required'`: Esc or a click elsewhere takes the shape back |
| `keepTool` | `true` | `false`: after each drawing, back to Select with the drawing selected |
| `commentBadges` | `true` | `false`: no badge with the number of comments on the annotations |
| `scrollMarks` | `false` | `true`: a line next to the scrollbar for each annotation; `'comments'`: only those with a comment. See [Marks on the scrollbar](#marks-on-the-scrollbar) |
| `wheelZoom` | `true` | Ctrl + mouse wheel and a touchpad pinch zoom the pages, around the pointer (`zoom-change` with `source: 'user'`). `false`: left to the browser, which zooms the whole website |
| `parts` | | Your own menus and messages, see below |

| Handle | What it does |
| --- | --- |
| `update(options)` | Change `theme`, `colors`, `selectionMenu`, `commentAfterDraw`, `commentBadges`, `keepTool`, `scrollMarks`, `wheelZoom` or `parts`. What you leave out stays; parts are changed one by one |
| `unmount()` | Remove the pages. The annotator stays and can be mounted again. Safe to call twice |

- **Height.** The pages fill the element and scroll in it, so it needs a height. Without one it grows to the whole PDF, every page is drawn at once and `goToPage()` cannot scroll; the console warns. A hidden element is fine: it is measured when it appears.
- **Cleaning up.** `annotator.destroy()` also unmounts (a text being typed is saved first). Called inside a Vue component, the pages go away with that component.
- **Twice in one element:** the new pages replace the old ones. The old handle then does nothing.
- **`vue` must be installed**, also in an app that does not use it: a small Vue app runs in your element. Tested in plain JavaScript and React 19, not yet in other frameworks.

**`parts`** are the slots of `<PdfPages>`, with the same data: `loading`, `empty`, `error`, `passwordPrompt`, `selectionMenu`, `selectionPopover`, `textSelectionMenu`, `textInsertMenu`, `scrollMark`. Each is one of:

| You give | What happens |
| --- | --- |
| A text | Shown as text, never as HTML |
| A Vue component | Gets the data as props (only those it declares). `useAnnotator()` works; plugins of your own app do not |
| A function `(box, data)` | Puts elements in `box`. May return `{ update(data), cleanup() }` |
| `''` (an empty text) | Nothing: no message, no menu |
| `null` | Our own part |

```js
mountPages(annotator, {
  container,
  parts: {
    loading: 'One moment…',
    selectionMenu(box, { annotation, remove }) {
      const button = document.createElement('button')
      button.textContent = `Delete this ${annotation.type}`
      button.onclick = remove
      box.append(button)
    },
  },
})
```

When the data changes, the function runs again with a new, empty box (`cleanup()` of the old one first). Return `update(data)` to keep your elements, and use the functions from the new data. An error in a part is logged; the pages keep working.

---

## renderPage: one page in your own element

One page of the PDF, fitted into an element of yours. You make the buttons, the scrolling and the layout:

```js
import { renderPage } from 'vue-pdf-annotator'

const page = renderPage(annotator, { container: document.querySelector('#page'), pageNumber: 3 })

page.update({ pageNumber: 4 })
page.update({ fit: 'width' })
page.unmount()
```

| Option | Default | What it does |
| --- | --- | --- |
| `container` | | The element. Required, as in `mountPages()` |
| `pageNumber` | `1` | The page to show. Not a number: a `TypeError`. A page that doesn't exist: the nearest one, and a warning |
| `fit` | `'page'` | `'page'`: the whole page inside the element. `'width'`: as wide as the element, scrolling down. A number: that scale (`1` = 100 %). Anything else: a warning, and `'page'` |
| `theme`, `colors`, `selectionMenu`, `commentAfterDraw`, `keepTool`, `commentBadges`, `parts` | | As in `mountPages()`. Not `scrollMarks` or `parts.scrollMark`: one page has no long scrollbar (a warning). Not `wheelZoom`: the page keeps its own size (a warning) |

`update(options)` changes all of them except `container`; `unmount()` is the same as in `mountPages()`.

- **Its own page and size.** It never changes `state.currentPage` or `state.scale`, and `goToPage()`, `setZoom()` and the layout don't move it. A page change emits no `page-change`.
- **Everything works on that page:** drawing, text marks, the selection menu, comments, undo, keyboard shortcuts, passwords and errors.
- **Several on one screen.** Call it once per element, with the same annotator (two pages side by side) or next to `mountPages()`. A new mark shows in all of them. The menu of the selected annotation shows in one element: the one clicked last that shows its page.
- **`getAnnotationRect()` and `scrollToAnnotation()`** work with the scrolling pages only (`mountPages()`, `<PdfPages>`). With only `renderPage()`, they return `null` and `false`.
- **Height.** With a height, the page fits inside. Without one, the page is as wide as the element and the element grows to its height; there is no warning.
- **A comment being typed** is saved when the page changes.
- **Rotated pages** (`/Rotate` in the PDF) are fitted by their turned size.

---

## Viewer slots

Keep the full viewer and replace **one part** of it. Leave a slot out and the built-in part stays.

```vue
<PdfAnnotatorViewer src="/file.pdf" v-model:annotations="annotations" :panel-tabs="['annotations', 'comments']">
  <!-- your own toolbar -->
  <template #toolbar="{ annotator, state }">
    <button @click="annotator.setTool('arrow')">Arrow</button>
    Page {{ state.currentPage }} / {{ state.totalPages }}
  </template>

  <!-- your own row in the annotation list -->
  <template #annotation-item="{ annotation, label, snippet, selected, locked, select, remove }">
    <div :class="{ active: selected }" @click="select">
      {{ annotation.author?.name }} added a {{ label }} on page {{ annotation.pageNumber }}
      <small v-if="snippet">{{ snippet }}</small>
      <button :disabled="locked" @click.stop="remove">Remove</button>
    </div>
  </template>

  <!-- your own messages -->
  <template #loading>Opening your proof…</template>
  <template #error="{ message }">Couldn't open the file. {{ message }}</template>
  <template #empty-annotations>No comments yet.</template>
</PdfAnnotatorViewer>
```

| Slot | Replaces | Slot props |
| --- | --- | --- |
| `#header-actions` | (adds) buttons on the right of the header | |
| `#toolbar` | the whole toolbar | `{ annotator, state }` |
| `#style-bar` | the style bar (not shown while read-only) | `{ annotator, state }` |
| `#sidebar` | the whole left panel (thumbnails / outline) | `{ annotator, state }` |
| `#annotation-panel` | the whole right panel | `{ annotator, state }` |
| `#annotation-item` | one row of the annotation list (our `<li>` and its selected style stay around it); needs `'annotations'` in `panel-tabs` | `{ annotation, selected, locked, label, icon, snippet, comment, replyCount, select(), remove() }` (`comment`: its opening comment, the first reply, or `null` on a pin; `replyCount`: the answers after it) |
| `#empty-annotations` | the list's "No annotations yet"; needs `'annotations'` in `panel-tabs` | `{ readOnly }` |
| `#loading` | the "Loading PDF…" message | |
| `#password-prompt` | the box asking for a [protected PDF's password](#password-protected-pdfs) | `{ incorrect, submit(password), cancel() }` |
| `#error` | the error message (and the "Enter password" button after a cancelled password) | `{ message, passwordCancelled, retryPassword() }` |
| `#empty` | "No PDF selected." | |
| `#selection-menu` | the buttons of the menu next to the selected annotation (our box stays) | see [Selection menu](#the-selection-menu) |
| `#selection-popover` | the whole menu next to the selected annotation (we only place it) | see [Selection menu](#the-selection-menu) |
| `#text-selection-menu` | the buttons of the menu over selected text (Select text tool; our box stays) | `{ text, pages, highlight(), underline(), strikeout(), replace(text?), close() }` |
| `#text-insert-menu` | the button after a click between words (Select text tool; our box stays) | `{ pageNumber, before, after, insert(text?), close() }` |
| `#scroll-mark` | one line of the strip next to the scrollbar (a click still goes there) | `{ marks, color, resolved, selected }`, see [Marks on the scrollbar](#marks-on-the-scrollbar) |
| `#find-bar` | the find bar, shown while Find is open (needs the `find` prop, default `true`) | `{ annotator, state }`, see [Find in the PDF](#find-in-the-pdf) |
| `#replay-bar` | the replay bar, shown while a replay is on (needs the `replay` prop, default `true`) | `{ annotator, state }`, see [Replay a review](#replay-a-review) |

- `annotator` is the instance and `state` is `annotator.state`, so your content can show anything and call any method.
- A slot you give always replaces ours, even when it shows nothing (a `v-if` that is false): then nothing shows there. A menu slot that shows nothing shows no menu, and an `#annotation-item` that shows nothing leaves its row out. The same holds for the slots of the building blocks.
- `annotation` in `#annotation-item` is read-only. Use `select()` and `remove()`, or the instance's methods. `remove()` follows the same rules as the trash button (lock rules and before-hooks apply).
- The header buttons still show and hide a replaced `#sidebar` / `#annotation-panel`.
- To build your own panel quickly, put a building block in the slot: `<template #sidebar><PdfThumbnails :width="100" /></template>`. Blocks inside the viewer find its instance and theme by themselves.

---

## TypeScript

The library is written in JavaScript and ships hand-written types in `src/index.d.ts`. They give autocomplete and hover docs in `.ts`, `.js` and `.vue` files, and in TypeScript they catch mistakes before the code runs:

```ts
import { createPdfAnnotator, type Annotation, type PdfAnnotatorErrorEvent } from 'vue-pdf-annotator'

const annotator = createPdfAnnotator({ src: '/file.pdf', layoutMode: 'facing' })

annotator.on('annotation-created', (annotation, meta) => {
  if (annotation.type === 'text') annotation.content.text   // narrowed to a text annotation
})
annotator.on('*', (name, payload) => {
  if (name === 'zoom-change') payload.scale                 // narrowed by the event name
})

annotator.on('annotation-create', () => {})   // ✗ error: unknown event
annotator.setTool('laser')                    // ✗ error: unknown tool
annotator.state.currentPage = 3               // ✗ error: state is read-only
const a: Annotation = annotator.addAnnotation(input) // ✗ error: it returns a Promise
```

Components are typed too: props, `@event` handlers, slot props and template refs.

```vue
<script setup lang="ts">
const viewer = ref<InstanceType<typeof PdfAnnotatorViewer> | null>(null)
viewer.value?.instance.goToPage(2)
</script>

<template>
  <PdfAnnotatorViewer ref="viewer" src="/file.pdf" :panel-tabs="['annotations', 'comments']" @page-change="(page) => page + 1">
    <template #annotation-item="{ annotation, label, select }">...</template>
  </PdfAnnotatorViewer>
</template>
```

Useful type names:

| Type | What it is |
|---|---|
| `PdfAnnotator` | The instance |
| `PdfAnnotatorOptions` | What `createPdfAnnotator()` accepts |
| `PdfAnnotatorState` | `annotator.state` |
| `Annotation` | A stored annotation: a union of the 11 types, narrowed by `type` (`TextAnnotation`, `ArrowAnnotation`...) |
| `AnnotationInput` / `AnnotationPatch` | What `addAnnotation()` / `updateAnnotation()` accept |
| `PdfSource` | Anything `src` / `load()` accept |
| `PdfAnnotatorEventMap` / `EventName` / `EventMeta` | Every event with its payload |
| `HookMap` / `HookName` | The before-hooks with their arguments |
| `ErrorCode` / `PdfAnnotatorErrorEvent` | Error codes and the `error` payload |
| `ThumbnailOptions` / `Thumbnail` / `ThumbnailUrl` | Thumbnails |
| `MountPagesOptions` / `MountedPages` / `MountPagesParts` / `MountPart` | [`mountPages()`](#mountpages-the-pages-without-a-vue-template) |
| `PdfAnnotatorViewerProps` / `PdfAnnotatorViewerSlots` / `PdfAnnotatorViewerExposed` | The viewer |

**Keeping them correct.** `npm run typecheck` does two things:

1. Compiles `types-test/` (example code, with lines that **must** fail marked `@ts-expect-error`) against the types.
2. Runs `scripts/check-types.mjs`, which compares the types with the real code: event names, error codes, hooks, tools, layouts, themes, annotation types and appearances, the instance's methods, every component's props and exposed methods, and the exports. If someone adds an error code or a prop and forgets the types, it fails and says what is missing.

---

## Not done yet (next steps)

- More events (`page-rendered`, `annotation-hover`).
- A "pending" look for shapes waiting on an async hook (today they appear when the hook is done).
- Grouping several code changes into one undo step.
