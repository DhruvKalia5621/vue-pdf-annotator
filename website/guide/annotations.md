---
description: "Keep annotations apart from the PDF: load them, save them where you like, follow each change with events and add your own from code."
---

# Saving annotations

The library does not change the PDF file. Annotations are stored separately, and you decide where.

## What an annotation is

Each annotation is plain JSON, so you can store it in any database:

```json
{
  "schemaVersion": 2,
  "id": "ann_1",
  "type": "rectangle",
  "pageNumber": 1,
  "geometry": { "x": 0.1, "y": 0.2, "width": 0.3, "height": 0.1 },
  "appearance": {
    "strokeColor": "#e11d48",
    "strokeWidth": 2,
    "fillColor": "#e11d48",
    "fillOpacity": 0.08,
    "opacity": 1
  },
  "author": { "id": "7", "name": "Ana" },
  "createdAt": "2026-12-19T10:00:00.000Z",
  "updatedAt": "2026-12-19T10:00:00.000Z",
  "readOnly": false,
  "custom": {},
  "replies": [],
  "resolved": null
}
```

- **`geometry`** is in fractions of the page: `x: 0.5` is the middle. It stays right at every zoom. A [page comment](/guide/comments#a-comment-on-a-page) has none: `geometry: null`.
- **`content`** holds the words of text boxes, comments, page comments and text marks. Shapes don't have it.
- **`custom`** is for your own data. The library saves it and never changes it.
- **`replies`** and **`resolved`** are the conversation about it. See [Comments and replies](/guide/comments).

## Complete example: load, draw, save

This component loads the annotations from your server, lets the user draw, and saves the result:

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const url = '/api/files/42/annotations'
const user = { id: '7', name: 'Ana' }

const annotations = ref([])
const loaded = ref(false)
const message = ref('Loading…')

// 1. Load
async function load() {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`The server answered ${response.status}`)
    annotations.value = await response.json()
    loaded.value = true
    message.value = ''
  } catch (error) {
    message.value = `Could not load the annotations. ${error.message}`
  }
}
load()

// 2. Draw: v-model keeps `annotations` up to date
function onChange(list, { source }) {
  if (source !== 'sync') message.value = 'Not saved yet' // 'sync' is our own loading
}

// 3. Save
async function save() {
  try {
    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(annotations.value),
    })
    if (!response.ok) throw new Error(`The server answered ${response.status}`)
    message.value = 'Saved'
  } catch (error) {
    message.value = `Could not save. ${error.message}`
  }
}
</script>

<template>
  <button :disabled="!loaded" @click="save">Save</button>
  {{ message }}

  <div style="height: 700px">
    <PdfAnnotatorViewer
      v-model:annotations="annotations"
      src="/my-file.pdf"
      :user="user"
      :read-only="!loaded"
      @annotations-change="onChange"
    />
  </div>
</template>
```

Your server needs two addresses:

| Request | What the server does |
| --- | --- |
| `GET /api/files/42/annotations` | Answers with the saved list, or `[]` if there is none |
| `PUT /api/files/42/annotations` | Saves the list it receives |

::: warning Don't save before loading is done
Until the saved list has arrived, `annotations` is empty. Saving then would replace someone's work with nothing. That is why this example keeps the button off and the viewer read-only until `loaded` is true.
:::

Does your app open more than one file? Then see [If your app saves by itself](/guide/opening-pdfs#if-your-app-saves-by-itself), so that each list goes to its own file.

Your server must also check who may load and save. See [Read-only is not security](/guide/tools#read-only).

## One change at a time, with events

This is better when several people work on the same file. Here `api` is your own code:

```vue
<PdfAnnotatorViewer
  src="/my-file.pdf"
  @annotation-created="(annotation) => api.create(annotation)"
  @annotation-updated="(annotation) => api.update(annotation.id, annotation)"
  @annotation-deleted="(id) => api.remove(id)"
/>
```

## With an instance

```js
const annotator = createPdfAnnotator({ src: '/my-file.pdf', annotations: savedList })

annotator.exportAnnotations() // a copy of the list, ready to save
annotator.setAnnotations(list) // replace the list, for the same PDF
annotator.clearAnnotations() // remove all of them, as one undo step
```

## Add annotations from your code

```js
await annotator.addAnnotation({
  type: 'comment',
  pageNumber: 1,
  geometry: { x: 0.5, y: 0.2 },
  content: { text: 'Please check this date.' },
  author: { id: '7', name: 'Ana' },
  custom: { ticket: 'A-12' },
})
```

| Type | `geometry` | `content` |
| --- | --- | --- |
| `rectangle`, `ellipse` | `x`, `y`, `width`, `height` | |
| `arrow` | `points`: start and end | |
| `freehand` | `points`: all points of the line | |
| `highlight`, `underline`, `strikeout` | `rects`: one box per line of text | `quote` |
| `replace` | `rects` | `quote`, `text` |
| `insert` | `x`, `y`, `height` | `text`, `before`, `after` |
| `text` | `x`, `y`, `width`, `height` | `text`, `autoSize` |
| `comment` | `x`, `y` | `text` |

## Who is the author?

`user` is the author of what the **person draws** in the viewer, `<PdfPages>` or `mountPages()`. It is filled in for you.

An annotation added by **your code** has no author unless you give one, because your code may be loading marks made by someone else:

```js
const ana = { id: '7', name: 'Ana' }
const annotator = createPdfAnnotator({ src: '/my-file.pdf', user: ana })

const box = {
  type: 'rectangle',
  pageNumber: 1,
  geometry: { x: 0.1, y: 0.2, width: 0.3, height: 0.1 },
}

await annotator.addAnnotation(box) // author: null
await annotator.addAnnotation({ ...box, author: ana }) // author: Ana
```

## Go to an annotation

```js
annotator.scrollToAnnotation(id) // shows its page, centers it and selects it
```

This needs the pages on the screen: the viewer, `<PdfPages>` or `mountPages()`.

## Undo and redo

```js
annotator.undo()
annotator.redo()
annotator.state.canUndo // for your own button
```

The library keeps 100 steps. Replacing the whole list, with `setAnnotations()` or a new `v-model` list, clears them. Opening another PDF does too.

## Comments and replies

Replies are saved in the annotation, in `replies`, and Open / Resolved in `resolved`. So the same save code keeps them. See [Comments and replies](/guide/comments).

## Newer versions of the library

Each annotation has a `schemaVersion`. If the format changes in a later release, old annotations are upgraded when you load them.
