---
description: "Listen to what happens in the viewer with events, see who made each change, and use hooks to allow or stop a change before it happens."
---

# Events and hooks

**Events** tell you that something happened. **Hooks** let you decide before it happens.

## Listen to events

In the viewer, every event is a Vue event:

```vue
<PdfAnnotatorViewer
  src="/my-file.pdf"
  @document-loaded="({ totalPages }) => console.log(totalPages)"
  @page-change="(page) => console.log(page)"
/>
```

With an instance:

```js
const stop = annotator.on('page-change', (page) => console.log(page))
stop() // stop listening
```

| Event | What you get |
| --- | --- |
| `document-loading` | `{ src }` |
| `document-loaded` | `{ totalPages }` |
| `error` | `{ code, message, error }` |
| `page-change` | The page number |
| `zoom-change` | `{ mode, scale }` |
| `layout-change` | The layout id |
| `tool-change` | The tool id |
| `tool-style-change` | `{ type, appearance }` |
| `annotation-created` | The annotation |
| `annotation-updated` | The annotation |
| `annotation-deleted` | Its id |
| `annotation-selected` | The annotation, or `null` |
| `annotations-change` | The whole list |
| `history-change` | `{ canUndo, canRedo, undoCount, redoCount }` |
| `reply-added`, `reply-updated` | `{ annotation, reply }` |
| `reply-deleted` | `{ annotation, replyId }` |
| `annotation-resolved` | `{ annotation, resolved }` |
| `annotation-reopened` | `{ annotation }` |
| `find-change` | `{ open, query, total, current, searching, result }`. See [Find in the PDF](/guide/headless-find). |
| `replay-change` | `{ on, step, total, playing, speed }`, when a replay starts, ends, shows another step, plays, pauses or changes speed. See [Replay a review](/guide/comments#replay-a-review). |

`annotations-change` does **not** fire when [`load(src, { annotations })`](/guide/opening-pdfs#open-another-pdf) replaces the list. If your app has its own list or counter, refresh it on `document-loaded`.

## Who made the change?

The second value tells you:

```js
annotator.on('annotation-created', (annotation, { source }) => {
  if (source === 'user') console.log('Drawn by the user')
})
```

| `source` | Who |
| --- | --- |
| `user` | The person using the interface |
| `api` | Your code called a method |
| `sync` | A prop of the viewer changed |
| `system` | The library itself |

## Decide with hooks

There are three hooks: `beforeCreate`, `beforeUpdate` and `beforeDelete`. Return `false` to stop the change.

**People may only delete their own annotations:**

```vue
<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const hooks = {
  beforeDelete(annotation, { source, user }) {
    if (source === 'user' && annotation.author?.id !== user?.id) return false
  },
}
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf" :user="{ id: '7', name: 'Ana' }" :hooks="hooks" />
  </div>
</template>
```

**Save on your server first.** The new annotation appears when the server has answered:

```js
const hooks = {
  async beforeCreate(annotation) {
    const response = await fetch('/api/annotations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(annotation),
    })
    if (!response.ok) return false // not saved: don't show it
    annotation.custom.serverId = (await response.json()).id
  },
}
```

With an instance, you can also add and remove a hook later:

```js
const remove = annotator.addHook('before-delete', () => false) // nothing can be deleted
remove()
```

## Good to know

- Hooks also run for changes made by your own code. Check `source` to treat them differently.
- They do not run when the whole list is replaced, or for undo and redo.
- If a hook throws an error, the change is stopped and you get an `error` event with the code `hook-failed`.
- Hooks run in the browser. Your server must still check its own rules.
