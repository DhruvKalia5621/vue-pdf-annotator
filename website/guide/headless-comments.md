# Comments

A comment is a pin on the page with a short note. You show the pin, the note and the box to type in.

## A small example

```js
const comment = await annotator.addAnnotation({
  type: 'comment',
  pageNumber: 1,
  geometry: { x: 0.5, y: 0.2 }, // the tip of the pin
  content: { text: 'Please check this date.' },
  author: { id: '7', name: 'Ana' },
})

await annotator.updateAnnotation(comment.id, { content: { text: 'The date is right.' } })
await annotator.deleteAnnotation(comment.id)
```

## Show the pins

```vue
<div style="position: relative">
  <img :src="image.url" :width="image.width" :height="image.height" alt="" />
  <button
    v-for="c in comments"
    :key="c.id"
    :title="c.content.text"
    :style="{
      position: 'absolute',
      left: `${c.geometry.x * 100}%`,
      top: `${c.geometry.y * 100}%`,
      background: c.appearance.fillColor,
    }"
    @click="annotator.selectAnnotation(c.id)"
  >
    💬
  </button>
</div>
```

```js
import { computed } from 'vue'

const comments = computed(() =>
  annotator.state.annotations.filter(
    (a) => a.type === 'comment' && a.pageNumber === annotator.state.currentPage,
  ),
)
```

## What a comment has

| Field | Meaning |
| --- | --- |
| `content.text` | The note |
| `geometry.x`, `geometry.y` | Where the tip of the pin is |
| `appearance.fillColor` | The colour of the pin |
| `author` | Who wrote it |
| `createdAt`, `updatedAt` | When |
| `custom` | Your own data |

## Solved or open

This is not built in. Keep it in `custom`:

```js
await annotator.updateAnnotation(id, { custom: { solved: true } })

const open = annotator.state.annotations.filter((a) => a.type === 'comment' && !a.custom.solved)
```

::: warning `custom` is replaced as a whole
Include everything you want to keep:

```js
const { custom } = annotator.getAnnotation(id)
await annotator.updateAnnotation(id, { custom: { ...custom, solved: true } })
```
:::

## Replies

Replies belong to your users and your server, so they are not built in either. There are two ways:

| Way | Good for |
| --- | --- |
| Keep the replies in your own database, and only their id in `custom`: `{ threadId: 't-9' }` | Several people who write at the same time |
| Keep the replies in `custom`: `{ replies: [{ author, text }] }` | A small app |

This makes a conversation on your server first, and then the pin:

```js
annotator.addHook('before-create', async (annotation) => {
  if (annotation.type !== 'comment') return
  const thread = await api.createThread(annotation.content.text) // your own code
  annotation.custom.threadId = thread.id
})
```

## Good to know

- An empty note is allowed. Check it yourself before you call `addAnnotation()`.
- Show the note as normal text, and never with `v-html`. Someone else may have written it.
- Every change of a note or of `custom` is one undo step.
