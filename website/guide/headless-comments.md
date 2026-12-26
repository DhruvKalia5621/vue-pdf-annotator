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

## Go through the open comments

An open comment is any annotation with a conversation that is not resolved. Your own buttons can go through them:

```js
next.onclick = () => annotator.nextOpenComment()
back.onclick = () => annotator.previousOpenComment()
annotator.on('state-change', () => (left.textContent = `${annotator.state.openComments} open`))
```

| | What it does |
| --- | --- |
| `nextOpenComment()` | Selects the next open comment in page order and scrolls the pages to it. After the last one, the first. Promise of a copy of it, or `null` when none is open. |
| `previousOpenComment()` | The same, backwards |
| `nextOpenComment({ author: '8' })` | Only the comments the person with id `'8'` started. A number works too. `null` or left out: everyone's. |
| `state.openComments` | How many are open |

It starts from the selected annotation, or from the top of the page being read when nothing is selected. The **N** key does this only while a `<PdfComments>` is on the screen.

`author` is the `id` of who started the comment: a pin's or page comment's author, or on any other mark, who wrote its first comment.

## The review summary

Every comment and text change, by page, with the counts:

```js
const { title, pageCount, counts, rows } = annotator.getReviewSummary()
console.log(counts) // { comments: 6, open: 4, resolved: 2, textChanges: 3 }

const csv = annotator.getReviewSummary({ format: 'csv' })    // for Excel
const text = annotator.getReviewSummary({ format: 'text' })  // for an email or a chat
const html = annotator.getReviewSummary({ format: 'html' })  // a whole page, to print
```

| A row has | Meaning |
| --- | --- |
| `id`, `type`, `pageNumber` | Which annotation |
| `mark` | What it is, with its words: `'Replacement “recieve” → “receive”'`, `'Comment'` |
| `author`, `createdAt` | Who wrote the comment, and when |
| `comment` | The comment. `''` when there is none yet, `null` for a text change without a conversation. |
| `answers` | `[{ author, text, createdAt }]`, after the comment |
| `state` | `'open'`, `'resolved'`, or `null` for a text change without a conversation |
| `resolvedBy`, `resolvedAt` | Who resolved it, and when (`null` while open) |

| Option | Default | What it does |
| --- | --- | --- |
| `format` | none: the data | `'csv'`, `'text'` or `'html'`: a string instead |
| `title` | the viewer's `title`, or the file name | What the summary is about |
| `textChanges` | `true` | `false`: only the comments |

Each row is a copy: change it as you like.

## Good to know

- The box saves nothing when the note is empty. From your code an empty note is allowed, so check it yourself.
- Double-click a pin to change its note.
- Show the note as normal text, and never with `innerHTML` or `v-html`. Someone else may have written it.
- Every change of a note, a reply or `resolved` is one undo step.
- Your code may answer and resolve even when the annotation is locked. The interface may not.
- Code that reads `geometry` must skip page comments: theirs is `null`.
- The CSV starts with a BOM and uses Windows line ends, so Excel opens it with the right letters. A cell that starts with `=`, `+`, `-` or `@` gets a `'` in front, so it is never run as a formula.
- Dates in the CSV and the text are in the reader's own time zone: "2026-12-22 10:04".
