# Comments

A comment is a pin on the page with a short note. The pages show the pin and a small box to type in.

## A small example

Let the user place one:

```js
annotator.setTool('comment')
```

Or add, change and delete one from your code:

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

## A list of comments

A click on a note shows its pin:

```js
function showComments() {
  const rows = annotator.state.annotations
    .filter((a) => a.type === 'comment')
    .map((comment) => {
      const row = document.createElement('button')
      row.textContent = `${comment.author?.name ?? ''}: ${comment.content.text}`
      row.onclick = () => annotator.scrollToAnnotation(comment.id)
      return row
    })
  document.querySelector('#comments').replaceChildren(...rows)
}
annotator.on('annotations-change', showComments)
annotator.on('document-loaded', showComments)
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

## A comment on a page

A comment about a whole page has the type `page-comment`. It has no place on the page, so nothing is drawn:

```js
await annotator.addAnnotation({ type: 'page-comment', pageNumber: 3, content: { text: 'Check the dates on this page' } })
```

| Field | Meaning |
| --- | --- |
| `pageNumber` | The page it is about |
| `content.text` | The comment |
| `geometry` | Always `null` |
| `appearance` | Always `{}` |

`getAnnotationRect()` gives `null` for it, and `scrollToAnnotation()` goes to the top of its page. In your own list, show it without a place: "Page 3".

## Replies and resolving

Every annotation can have a conversation. It is saved in the annotation, as `replies` and `resolved`:

```js
const reply = await annotator.addReply(comment.id, 'The date is right.') // as the current user
await annotator.updateReply(comment.id, reply.id, 'The date is right, thanks.')
await annotator.deleteReply(comment.id, reply.id)

await annotator.resolve(comment.id) // resolved: { by: the user, at: now }
await annotator.reopen(comment.id) // resolved: null

const open = annotator.state.annotations.filter((a) => a.type === 'comment' && !a.resolved)
```

Show them in your own list:

```js
for (const reply of comment.replies) {
  console.log(reply.author?.name, reply.createdAt, reply.text)
}
```

| Event | When |
| --- | --- |
| `reply-added`, `reply-updated`, `reply-deleted` | A reply changed. You get `{ annotation, reply }` (or `replyId`) |
| `annotation-resolved`, `annotation-reopened` | It was marked done, or opened again |

More in [Comments and replies](/guide/comments): what is saved, who may do what, and a hook that saves each reply on your server.

## Good to know

- The box saves nothing when the note is empty. From your code an empty note is allowed, so check it yourself.
- Double-click a pin to change its note.
- Show the note as normal text, and never with `innerHTML` or `v-html`. Someone else may have written it.
- Every change of a note, a reply or `resolved` is one undo step.
- Your code may answer and resolve even when the annotation is locked. The interface may not.
- Code that reads `geometry` must skip page comments: theirs is `null`.
