---
description: "Get the annotations as plain JSON, store them where you like, save automatically or one change at a time, and show what is not saved yet."
---

# Save and load

The library does not change the PDF. You get the annotations as plain JSON and store them where you like.

## A small example

```js
// Save
await fetch('/api/files/42/annotations', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(annotator.exportAnnotations()),
})
```

```js
// Load
const response = await fetch('/api/files/42/annotations')
const annotator = createPdfAnnotator({
  src: '/my-file.pdf',
  annotations: await response.json(),
})
```

## Methods

| Method | What it does |
| --- | --- |
| `exportAnnotations()` | Gives you a copy of all annotations |
| `setAnnotations(list)` | Replaces the list, for the same PDF. Clears the undo steps |
| `load(src, { annotations })` | Opens another PDF with its own list |

## Save by itself

Wait a moment after the last change, and then save everything:

```js
let timer

annotator.on('annotations-change', (list, { source }) => {
  if (source === 'sync') return
  clearTimeout(timer)
  timer = setTimeout(() => save(annotator.exportAnnotations()), 1000)
})
```

Here `save` is your own function.

::: warning More than one PDF?
Save what is waiting **before** you open the next PDF, so that a list never goes to the wrong file. `load()` with a list does not fire `annotations-change`. See [If your app saves by itself](/guide/opening-pdfs#if-your-app-saves-by-itself).
:::

## Save one change at a time

Better when several people work on the same file. Here `api` is your own code:

```js
annotator.on('annotation-created', (annotation) => api.create(annotation))
annotator.on('annotation-updated', (annotation) => api.update(annotation.id, annotation))
annotator.on('annotation-deleted', (id) => api.remove(id))
```

## Show "not saved yet"

```js
import { ref } from 'vue'

const saved = ref(true)
annotator.on('annotations-change', () => (saved.value = false))
```

Set `saved.value = true` when your server has answered.

## Good to know

- Save the annotations as you get them, with all fields. `schemaVersion` lets a later version of the library read old data.
- An annotation that can't be read is skipped when you load it. The rest still loads.
- Saving the annotations **into** the PDF file is not possible yet.
- What an annotation looks like as JSON is in [Saving annotations](/guide/annotations#what-an-annotation-is).
- Your server must check who may load and save.
