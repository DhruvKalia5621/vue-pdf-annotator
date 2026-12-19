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
| `author` | No | `{ id, name }`. Not filled in for you |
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

You show which one is selected, for example with a thicker line.

## Lock

```js
await annotator.updateAnnotation(id, { readOnly: true }) // lock one
annotator.setReadOnly(true) // lock all
annotator.isAnnotationLocked(id) // ask before you change something
```

::: warning A lock does not stop your own code
`deleteAnnotation()` also works on a locked annotation, because your code is always allowed. In headless all buttons are yours, so check `isAnnotationLocked()` yourself:

```vue
<button :disabled="annotator.isAnnotationLocked(a.id)" @click="annotator.deleteAnnotation(a.id)">
  Delete
</button>
```

It is also not security. Your server must check who may change what.
:::

## Good to know

- What you get is a **copy**. Changing it changes nothing. Use `updateAnnotation()`.
- `getAnnotationRect()`, `trackAnnotationRect()` and `scrollToAnnotation()` need our `<PdfPages>` on the screen. In headless, use `goToPage()` and place menus with the position yourself.
- The order of the list is the order of drawing: the last one is on top.
