---
description: "Undo and redo every change to the annotations: the methods, the keyboard shortcuts, what one step is and how many steps are kept."
---

# Undo and redo

Every change to the annotations is a step. The library keeps the last 100.

## A small example

```js
const undoButton = document.querySelector('#undo')
const redoButton = document.querySelector('#redo')
undoButton.onclick = () => annotator.undo()
redoButton.onclick = () => annotator.redo()

annotator.on('history-change', ({ canUndo, canRedo }) => {
  undoButton.disabled = !canUndo
  redoButton.disabled = !canRedo
})
```

In a Vue template, use `:disabled="!annotator.state.canUndo"`.

## Methods and state

| Name | What it does | You get |
| --- | --- | --- |
| `undo()` | One step back | `true` when something changed |
| `redo()` | One step forward again | `true` when something changed |
| `clearHistory()` | Forgets all steps | |
| `state.canUndo`, `state.canRedo` | Is there a step? | |

The event `history-change` gives you `{ canUndo, canRedo, undoCount, redoCount }`.

## Keyboard shortcuts

Ctrl+Z and Ctrl+Y work after a click on the pages. To make them work everywhere on your page:

```js
window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented) return // the pages did it already
  if (event.target.closest('input, textarea')) return // the field has its own undo
  if (!event.ctrlKey && !event.metaKey) return
  const key = event.key.toLowerCase()
  if (key === 'z') {
    event.preventDefault()
    if (event.shiftKey) annotator.redo()
    else annotator.undo()
  }
  if (key === 'y') {
    event.preventDefault()
    annotator.redo()
  }
})
```

## What is a step?

| Action | A step? |
| --- | --- |
| Add, change or delete an annotation | Yes, one step for each call |
| `clearAnnotations()` | Yes: one step, for all of them together |
| A change that changes nothing | No |
| `setToolStyle()`, selecting, zoom, pages | No |
| `setAnnotations()` | No, and it **clears** all steps |
| `load()` | No, and it **clears** all steps |

## Choose how many

```js
createPdfAnnotator({ src: '/my-file.pdf', history: { limit: 50 } })
createPdfAnnotator({ src: '/my-file.pdf', history: false }) // no undo
```

## If you save every change

Undo and redo fire the normal events. Undoing a delete fires `annotation-created`, with the same id as before. Use `cause` to notice it:

```js
annotator.on('annotation-created', (annotation, { cause }) => {
  if (cause) console.log(`This came back with ${cause}`) // 'undo' or 'redo'
})
```

## Good to know

- Undo puts back exactly what was there: the same id, dates and order.
- [Hooks](/guide/headless-events#decide-with-hooks) do not run for undo and redo.
- `undo()` also works when the instance is read-only. Turn your button off yourself.
- Several changes made by your code are several steps. They can't be joined yet.
