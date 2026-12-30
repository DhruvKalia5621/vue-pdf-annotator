---
description: "Keep the full viewer and replace single parts with your own through slots: every slot, what it replaces and what it gives you."
pageClass: wide-page
aside: false
---

# Viewer + slots

Keep the full viewer and replace single parts with your own. A part you don't replace stays as it is.

In this demo the Save button, the toolbar, the rows of the list and the empty message are custom:

[Open full screen in a new tab](/demo/slots){.full-screen target="_blank"}

<div class="live-demo vp-raw"><DemoSlots /></div>

Try it with a PDF of your own: it stays in your browser and is not uploaded anywhere.

::: details Show the code of this demo
<<< @/demos/Slots.vue
:::

## How a slot works

Write a `<template>` with the name of the part. Most slots give you data and functions to work with:

```vue
<PdfAnnotatorViewer src="/my-file.pdf">
  <template #toolbar="{ annotator, state }">
    <button @click="annotator.setTool('arrow')">Arrow</button>
    Page {{ state.currentPage }} of {{ state.totalPages }}
  </template>
</PdfAnnotatorViewer>
```

- **`annotator`** has the methods: `setTool()`, `goToPage()`, `zoomIn()`, `undo()` and more.
- **`state`** has the current values: `currentPage`, `activeTool`, `annotations` and more.

Your slot always replaces our part, even when it shows nothing, for example while its `v-if` is false. Then nothing shows there: ours does not come back. A menu slot that shows nothing shows no menu at all.

## Everything in detail

| Page | Slots |
| --- | --- |
| [Header and toolbar](/guide/slots-toolbar) | `#header-actions`, `#toolbar` |
| [Style bar](/guide/slots-style-bar) | `#style-bar` |
| [Left panel](/guide/slots-sidebar) | `#sidebar` |
| [Annotation list](/guide/slots-annotation-list) | `#annotation-panel`, `#annotation-item`, `#empty-annotations` |
| [Menus for annotations](/guide/slots-annotation-menus) | `#selection-menu`, `#selection-popover` |
| [Menus for text](/guide/slots-text-menus) | `#text-selection-menu`, `#text-insert-menu` |
| [Loading, errors and passwords](/guide/slots-messages) | `#loading`, `#empty`, `#error`, `#password-prompt` |

## Slots around the pages

| Slot | What it replaces | What you get |
| --- | --- | --- |
| `#header-actions` | Nothing: it adds buttons to the header | |
| `#toolbar` | The toolbar | `annotator`, `state` |
| `#style-bar` | The style bar | `annotator`, `state` |
| `#find-bar` | The find bar, while Find is open. See [Find in the PDF](/guide/full-viewer#find-in-the-pdf) | `annotator`, `state` |
| `#replay-bar` | The replay bar, while a replay is on. See [Replay a review](/guide/comments#replay-a-review) | `annotator`, `state` |
| `#sidebar` | The left panel | `annotator`, `state` |
| `#annotation-panel` | The whole right panel | `annotator`, `state` |
| `#annotation-item` | One row of the annotation list (needs its tab, see below) | `annotation`, `label`, `icon`, `snippet`, `comment`, `replyCount`, `selected`, `locked`, `select()`, `remove()` |
| `#empty-annotations` | The message of an empty list (the same) | `readOnly` |

The annotation list is not in the right panel by default. `#annotation-item` and `#empty-annotations` need it: add `:panel-tabs="['annotations', 'comments']"`.

## Slots on the pages

| Slot | What it replaces | What you get |
| --- | --- | --- |
| `#loading` | The loading message | |
| `#empty` | The message when there is no PDF | |
| `#error` | The error message | `message`, `passwordCancelled`, `retryPassword()` |
| `#password-prompt` | The password box | `incorrect`, `submit(password)`, `cancel()` |
| `#selection-menu` | The buttons next to a selected annotation | `annotation`, `locked`, `readOnly`, `placement`, `update()`, `preview()`, `remove()`, `close()`, `editNote()`, `canReply`, `comment()`, `reply()` |
| `#selection-popover` | That whole menu | The same |
| `#text-selection-menu` | The buttons over selected text | `text`, `pages`, `highlight()`, `underline()`, `strikeout()`, `replace()`, `close()` |
| `#text-insert-menu` | The button after a click between two words | `pageNumber`, `before`, `after`, `insert()`, `close()` |
| `#scroll-mark` | One line next to the scrollbar. See [Marks on the scrollbar](/guide/full-viewer#marks-on-the-scrollbar) | `marks`, `color`, `resolved`, `selected` |

## Examples

**Your own buttons next to a selected annotation:**

```vue
<template #selection-menu="{ locked, update, remove }">
  <button :disabled="locked" @click="update({ appearance: { opacity: 0.5 } })">Fade</button>
  <button :disabled="locked" @click="remove()">Delete</button>
</template>
```

**Your own menu over selected text.** Here `translate` is a function of your own:

```vue
<template #text-selection-menu="{ text, highlight, close }">
  <button @click="highlight()">Highlight</button>
  <button @click="translate(text); close()">Translate</button>
</template>
```

**Your own error message:**

```vue
<template #error="{ message }">
  <p>We could not open this file. {{ message }}</p>
</template>
```

Do you want to move the parts around, too? Go on to [Building blocks](/guide/building-blocks).
