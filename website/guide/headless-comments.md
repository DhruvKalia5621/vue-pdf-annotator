---
description: "Comment pins, page comments and replies from your own code: list them, resolve them, go through the open ones and replay a review."
---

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

| Code | What it does |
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

## What happened, and when

Every step of the review, oldest first: each mark made, each reply, each resolve:

```js
for (const step of annotator.getActivity()) {
  console.log(step.number, step.kind, step.author?.name, step.pageNumber, step.text)
}
// 1 'made' 'Ben' 1 'Can the title say what a mark is?'
// 2 'reply' 'Ana' 1 "Good idea. I'll add a line under it."
// 3 'resolve' 'Ben' 1 null
```

| A step has | Meaning |
| --- | --- |
| `number` | `1` for the first thing that happened |
| `kind` | `'made'`, `'reply'` or `'resolve'` |
| `at` | When: the mark's `createdAt`, the reply's `createdAt` or `resolved.at` |
| `author` | Who made it, wrote it or resolved it. `null`: nobody known. |
| `annotationId`, `type`, `pageNumber` | Which annotation |
| `replyId` | The reply of a `'reply'` step, or the first comment that came with a mark. Otherwise `null`. |
| `text` | What was said: the words of a comment pin or page comment, the reply, or that first comment. Otherwise `null`. |

| Rule | What happens |
| --- | --- |
| A mark and its first comment | One `'made'` step, when whoever made the mark wrote the comment within 10 minutes |
| At the same time | On one mark: made, its replies, then the resolve. On different marks: page order. |
| A reply dated before its mark | It comes right after the mark, with its own `at` |

Each step is a copy. `<PdfActivity>` shows the same list, day by day.

## Replay a review

The pages show the annotations as they were after a step of `getActivity()`:

```js
await annotator.startReplay()   // step 1, paused
annotator.state.replay          // { on: true, step: 1, total: 15, playing: false, speed: 1 }
await annotator.playReplay()    // one step about every second, to the last
```

| Method | What it does |
| --- | --- |
| `startReplay()` | Starts at step 1, paused, and the pages go to its mark. `false` when there is nothing to replay. |
| `replayTo(n)` | Shows step `n`, rounded and kept between 1 and the last. Starts the replay when it is off. |
| `playReplay({ speed })` | Plays from the step shown, and stops at the last step. From step 1 when it is off or at the end. |
| `pauseReplay()` | Pauses. `true` when it was playing. |
| `setReplaySpeed(speed)` | `1`, `2` or `4`. It does not start playing. The speed stays for the next replay. |
| `stopReplay()` | Back to now. `true` when it was on. |

| `state.replay` | Meaning |
| --- | --- |
| `on` | A replay is on |
| `step` | The step shown: `1` is the first step of `getActivity()`. `0` while off. |
| `total` | How many steps there are, also while off |
| `playing` | It is playing |
| `speed` | `1`, `2` or `4`. Default `1`. |

The `replay-change` event sends the same object, once per change.

| While a replay is on | What happens |
| --- | --- |
| The pages and the strip | Only the marks made by then, with the replies written by then. `resolved` is `null` until its step. |
| The user | Can only look: no drawing, selecting, answering or undo. `selectAnnotation(id)` gives `false`. |
| Your code | May still change the annotations. The steps are counted again, and the step shown stays if it is still there. |
| The data | Nothing changes: no `annotations-change` or `history-change`, and `canUndo` stays as it was |

The interface for it is `<PdfReplayBar>`, a [building block](/guide/building-blocks): it shows only while a replay is on.

## Good to know

- The box saves nothing when the note is empty. From your code an empty note is allowed, so check it yourself.
- Double-click a pin to change its note.
- Show the note as normal text, and never with `innerHTML` or `v-html`. Someone else may have written it.
- Every change of a note, a reply or `resolved` is one undo step.
- Your code may answer and resolve even when the annotation is locked. The interface may not.
- Code that reads `geometry` must skip page comments: theirs is `null`.
- The CSV starts with a BOM and uses Windows line ends, so Excel opens it with the right letters. A cell that starts with `=`, `+`, `-` or `@` gets a `'` in front, so it is never run as a formula.
- Dates in the CSV and the text are in the reader's own time zone: "2026-12-22 10:04".
- `getActivity()` comes from the times the annotations keep. Moving a mark, changing its colour, editing words, reopening and deleting keep no time, so they are no steps. A reopened comment loses its resolve step.
- A replay shows each mark as it is now, from its first step: in its new place, colour and words.
- A wrong speed or step does nothing but warn in the console: `setReplaySpeed(): speed must be 1, 2 or 4, but got 3. It stays 1.`
- `load()` and `destroy()` end a replay. When your code removes every annotation, it ends too.
