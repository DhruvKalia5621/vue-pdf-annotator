---
description: "Add, change, delete, find, select and lock annotations from your own code, with a list of every annotation type."
---

# Annotations

Add, change, delete, select and lock annotations from your code.

## A small example

```js
const box = await annotator.addAnnotation({
  type: 'rectangle',
  pageNumber: 1,
  geometry: { x: 0.1, y: 0.2, width: 0.3, height: 0.1 },
})

await annotator.updateAnnotation(box.id, { geometry: { x: 0.5 } })
await annotator.deleteAnnotation(box.id)
```

Positions are **fractions of the page**. `x: 0.5` is the middle, at every zoom.

## All types

| Type | `geometry` | `content` |
| --- | --- | --- |
| `rectangle`, `ellipse` | `x`, `y`, `width`, `height` | |
| `arrow` | `points: [start, end]` | |
| `freehand` | `points: [all points]` | |
| `text` | `x`, `y`, `width`, `height` | `text`, `autoSize` |
| `comment` | `x`, `y` | `text` |
| `highlight`, `underline`, `strikeout` | `rects` | `quote` |
| `replace` | `rects` | `quote`, `text` |
| `insert` | `x`, `y`, `height` | `text`, `before`, `after` |

A point is `{ x, y }`. The last three rows are explained in [Text marks](/guide/headless-text-marks).

## Add

| Field | Needed? | Meaning |
| --- | --- | --- |
| `type` | Yes | One of the types above |
| `pageNumber` | Yes | Starting at 1 |
| `geometry` | Yes | Where it is |
| `content` | For types with words | What it says |
| `appearance` | No | [Colours and lines](/guide/headless-appearance) |
| `author` | No | `{ id, name }`. Filled in for what the user draws, but not here |
| `readOnly` | No | `true` locks it |
| `custom` | No | Your own data. The library saves it and never changes it |
| `id` | No | Your own id. Otherwise you get one |

You get a copy of the annotation. You get `null` when something is wrong, when the id exists already, or when a [hook](/guide/headless-events#decide-with-hooks) stopped it.

## Change

Give only what changes:

```js
await annotator.updateAnnotation(id, { geometry: { x: 0.4, y: 0.4 } }) // move
await annotator.updateAnnotation(id, { geometry: { width: 0.5 } }) // resize
await annotator.updateAnnotation(id, { content: { text: 'New words' } })
await annotator.updateAnnotation(id, { custom: { ticket: 'A-12' } })
```

- `geometry`, `appearance` and `content` are added to what is there.
- `author`, `readOnly` and `custom` are **replaced as a whole**.
- `id`, `type`, `pageNumber` and `createdAt` can't be changed. To move something to another page, delete it and add it again.
- For an arrow, a freehand line or a text mark, changing `x`, `y`, `width` or `height` moves or stretches all its points.

## Delete

```js
await annotator.deleteAnnotation(id) // true when it is gone
await annotator.clearAnnotations() // how many were removed
```

## Find and list

| What | How |
| --- | --- |
| All, for your template | `annotator.state.annotations` |
| One, as a copy | `annotator.getAnnotation(id)`, or `null` |
| All, as copies to save | `annotator.exportAnnotations()` |

```js
import { computed } from 'vue'

const comments = computed(() => annotator.state.annotations.filter((a) => a.type === 'comment'))
```

## Select

```js
annotator.selectAnnotation(id) // false when the id is unknown
annotator.selectAnnotation(null) // select nothing
annotator.state.selectedId // the id, or null
annotator.state.selectedAnnotation // the annotation, or null
```

The pages show which one is selected, with a menu next to it. To select it and bring it into view, use `await annotator.scrollToAnnotation(id)`.

### Place your own box next to it

```js
const stop = annotator.trackAnnotationRect(
  () => annotator.state.selectedId,
  (rect) => {
    myBox.hidden = !rect?.visible
    if (rect?.visible) myBox.style.cssText = `position: fixed; left: ${rect.left}px; top: ${rect.bottom + 8}px`
  },
)
```

It follows the annotation while the user scrolls. Often a [part](/guide/headless-parts) is easier.

### Where they are in the whole PDF

For your own strip next to a scrollbar, or a list sorted from top to bottom:

```js
for (const mark of annotator.getMarkPositions()) {
  const line = document.createElement('button')
  line.style.cssText = `position: absolute; top: ${mark.position * 100}%; width: 8px; height: 3px; background: ${mark.color}`
  line.onclick = () => annotator.scrollToAnnotation(mark.id)
  myStrip.append(line)
}
```

| Each mark has | What it is |
| --- | --- |
| `position` | From `0` (the top of page 1) to `1` (the end of the last page) |
| `id`, `annotation`, `pageNumber` | Which annotation it is |
| `color` | Its main colour |
| `resolved`, `hasComment` | Whether its comments are resolved, and whether it has any |

With the scrolling pages on the screen (in a layout that scrolls), the places are measured from them, so they match the scrollbar. Without them, each page counts as an equal part. `getMarkPositions({ only: 'comments' })` gives only annotations with a comment. With `mountPages()` you can also just turn on [`scrollMarks`](/guide/headless-show-pages#options).

## Lock

```js
await annotator.updateAnnotation(id, { readOnly: true }) // lock one
annotator.setReadOnly(true) // lock all
annotator.isAnnotationLocked(id) // ask before you change something
```

::: warning A lock does not stop your own code
`deleteAnnotation()` also works on a locked annotation, because your code is always allowed. The pages stop the user, but your own buttons must check `isAnnotationLocked()`:

```vue
<button :disabled="annotator.isAnnotationLocked(a.id)" @click="annotator.deleteAnnotation(a.id)">
  Delete
</button>
```

It is also not security. Your server must check who may change what.
:::

## Good to know

- What you get is a **copy**. Changing it changes nothing. Use `updateAnnotation()`.
- `getAnnotationRect()`, `trackAnnotationRect()` and `scrollToAnnotation()` need the pages on the screen.
- The order of the list is the order of drawing: the last one is on top.
