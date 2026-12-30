---
description: "Change the buttons of the menu next to a selected annotation, add a slider or Comment and Reply buttons, or put your own box there."
---

# Menus for annotations

A small menu appears next to the selected annotation. Change its buttons, or put your own box there.

| Slot | What it replaces |
| --- | --- |
| `#selection-menu` | The buttons. Our box stays around them |
| `#selection-popover` | The whole menu. We only place it |

Both get the same things.

## Your own buttons

```vue
<PdfAnnotatorViewer src="/my-file.pdf">
  <template #selection-menu="{ locked, update, remove }">
    <button :disabled="locked" @click="update({ appearance: { strokeColor: '#16a34a' } })">Green</button>
    <button :disabled="locked" @click="remove()">Delete</button>
  </template>
</PdfAnnotatorViewer>
```

## What you get

| Name | Meaning |
| --- | --- |
| `annotation` | The selected annotation. Read it, don't change it |
| `locked` | The user may not change it |
| `readOnly` | The whole viewer is read-only |
| `placement` | `'below'` or `'above'` the annotation, if you want to draw a small arrow |
| `update(patch)` | Changes it and saves: one undo step |
| `preview(appearance)` | Shows a look **without** saving it |
| `remove()` | Deletes it |
| `close()` | Closes the menu and selects nothing |
| `editNote()` | Opens our box to change the words of a comment, replacement or insertion |
| `canReply` | The user may comment or answer (not read-only, not locked) |
| `comment()` | Opens our box next to it. What is typed becomes a reply |
| `reply()` | Opens its conversation in the comments panel, with the cursor in the reply field. Without a comments panel, the same as `comment()` |

## Other buttons for each type

```vue
<template #selection-menu="{ annotation, locked, update, remove, editNote }">
  <button v-if="['comment', 'replace', 'insert'].includes(annotation.type)" :disabled="locked" @click="editNote()">
    Edit
  </button>
  <button v-if="annotation.type === 'arrow'" :disabled="locked" @click="update({ appearance: { startStyle: 'arrow' } })">
    Two heads
  </button>
  <button :disabled="locked" @click="remove()">Delete</button>
</template>
```

## A slider

`preview()` shows the change while the user drags. `update()` saves it when they let go:

```vue
<template #selection-menu="{ annotation, preview, update }">
  <input
    type="range"
    min="0.1"
    max="1"
    step="0.05"
    aria-label="Opacity"
    :value="annotation.appearance.opacity"
    @input="preview({ opacity: Number($event.target.value) })"
    @change="update({ appearance: { opacity: Number($event.target.value) } })"
  />
</template>
```

Without `preview()`, every small movement would be an undo step.

## Your own box

With `#selection-popover` nothing of our menu is left. This one shows who made the annotation:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :user="{ id: '7', name: 'Ana' }">
  <template #selection-popover="{ annotation, locked, remove, close }">
    <div style="padding: 12px; color: #111; background: #fff; border: 1px solid #ccc; border-radius: 8px">
      <p>Made by {{ annotation.author?.name ?? 'someone' }}</p>
      <p v-if="annotation.type === 'comment'">{{ annotation.content.text }}</p>
      <button :disabled="locked" @click="remove()">Delete</button>
      <button @click="close()">Close</button>
    </div>
  </template>
</PdfAnnotatorViewer>
```

## Comment and Reply buttons

```vue
<template #selection-menu="{ annotation, locked, canReply, comment, reply, remove }">
  <template v-if="canReply">
    <button v-if="annotation.replies.length" @click="reply()">Reply ({{ annotation.replies.length }})</button>
    <button v-else @click="comment()">Comment</button>
  </template>
  <button :disabled="locked" @click="remove()">Delete</button>
</template>
```

`canReply` is `false` in a read-only viewer and for a locked annotation. See [Comments and replies](/guide/comments).

## No menu

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :show-selection-menu="false" />
```

## Good to know

- `update()` and `remove()` act like the user: locks are respected, [hooks](/guide/events-and-hooks) run, and events say `source: 'user'`.
- Your slot is also shown when the viewer is read-only, so that you can show information. Use `locked` to turn buttons off.
- If you give both slots, only `#selection-popover` is used.
- A slot that shows nothing shows no menu, not ours either. With `v-if="annotation.type === 'rectangle'"` only rectangles get a menu.
- Our menu changes the colours and style of the selected annotation, so our style bar over the pages is for what is drawn next, and for a selected annotation only until it has a comment. With either slot, or with no menu, the style bar always changes the selected annotation too.
- The menu hides while the user drags, draws or types.
- Typing in your own box is safe: the Delete key does not delete the annotation.
