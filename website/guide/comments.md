# Comments and replies

Any annotation can have a conversation: people answer, change their own replies, and mark it as resolved.

## A small example

The full viewer has it already, in its right panel:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :user="{ id: '7', name: 'Ana' }" v-model:annotations="annotations" />
```

Give a `user`: it is saved as the author of every reply. The replies are part of the annotations, so `v-model:annotations` saves them too.

## The list of all annotations too

The right panel shows only the comments. Add the list of all annotations as a second tab:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :panel-tabs="['annotations', 'comments']" />
```

| `panel-tabs` | The right panel shows |
| --- | --- |
| `['comments']` | Only the comments and their replies (the default) |
| `['annotations', 'comments']` | Both, as two tabs; the Annotations tab opens first |
| `['comments', 'annotations']` | Both, and the Comments tab opens first |
| `['annotations']` | Only the list of annotations |

## A comment on a shape

Select a rectangle, an arrow or a highlight, and press **Comment** in its menu. A small box opens next to it. What you type starts its conversation in the comments panel.

| Where | Shows |
| --- | --- |
| In the panel | The avatar and name of who commented (not who drew it), then the comment, then the answers. A bar on the left in the shape's colour shows which mark it belongs to. |
| Its menu | **Reply**, with the number of answers once there are some: "Reply 2" |
| Its badge on the page | In the page's right margin, level with the shape, so it covers no words. In the shape's colour: how many comments it has: the first one and the answers, up to "99+" (the tooltip shows the real number). A click shows them. |
| The annotation list | "1 comment", or "1 comment, 2 replies" |

In the saved data, the comment is the annotation's **first reply** (`replies[0]`); the answers follow it. Its author can change or delete it like any reply; when it is deleted, the next reply starts the conversation.

The full viewer asks for a comment right after each drawing. Make the comment required, or turn the question off:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" comment-after-draw="required" />
<PdfAnnotatorViewer src="/my-file.pdf" :comment-after-draw="false" />
```

| Prop | Default | What it does |
| --- | --- | --- |
| `comment-after-draw` | `true` in the full viewer, `false` in `<PdfPages>` and `mountPages()` | After a rectangle, ellipse, arrow or text mark is made, the comment box opens. Esc or a click elsewhere skips it. `'required'`: skipping it takes the drawing back. `false`: no box. |
| `comment-badges` | `true` | The badge with the number of comments on each annotation that has some |

The freehand pen doesn't ask, because one drawing is often several strokes. A text box and a comment pin don't ask either: they already hold words.

## A comment on a page

Some comments are about a whole page, not one spot on it. The box at the bottom of the Comments panel says "Comment on page 3…" and follows the page being read:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" />                         <!-- the box is there -->
<PdfAnnotatorViewer src="/my-file.pdf" :page-comments="false" />  <!-- no box -->
```

| | A page comment |
| --- | --- |
| In the panel | The name of who wrote it, "Page 3" and the comment, with a grey bar (it has no mark). A click goes to that page. |
| On the page | Nothing: no pin, no badge |
| Replies | Answer, resolve and reopen it like any comment |
| Its author | Can change it or delete it in the panel. Deleting it removes the page comment. |
| The annotation list | "Page comment" |

| Prop | Default | What it does |
| --- | --- | --- |
| `page-comments` | `true` in the full viewer, `false` in `<PdfComments>` | The box for a comment on the page being read |

## What people can do

| Where | What |
| --- | --- |
| The comments panel | Read every conversation, answer, resolve, reopen. Filter: Open, Resolved or All. **Resolve** and **Reopen** appear on a conversation when you point at it or select it. |
| A conversation | A click selects the annotation and scrolls the pages to it |
| The page | Select an annotation, then press **Comment** (nobody commented yet: a box next to it) or **Reply** (the comments panel) |
| A badge | A click shows the conversation |
| Their own reply or comment | Change it or delete it (the pencil and the bin next to it) |
| Ctrl + Z | Undo a reply, a change or a resolve, like any other change |

A conversation starts with a comment pin and its note, or with the first comment on any other annotation.

| | Answer | Change or delete a reply | Resolve or reopen |
| --- | --- | --- | --- |
| Normally | Yes | Only your own | Yes |
| A read-only viewer | No | No | No |
| A locked annotation (`readOnly: true`) | No | No | No |

These rules are for the interface. Your code may do everything.

## What is saved

```json
{
  "type": "comment",
  "content": { "text": "Is this the final title?" },
  "replies": [
    {
      "id": "ann_0b7e5f2a-3c41-4d8e-9a6b-1f2e3d4c5b6a",
      "author": { "id": "8", "name": "Ben" },
      "text": "Yes, it is final.",
      "createdAt": "2026-12-22T10:04:00.000Z",
      "updatedAt": "2026-12-22T10:04:00.000Z"
    }
  ],
  "resolved": { "by": { "id": "7", "name": "Ana" }, "at": "2026-12-22T10:30:00.000Z" }
}
```

| Field | Meaning |
| --- | --- |
| `replies` | The answers, oldest first. `[]` when there are none. |
| `resolved` | Who marked it done, and when. `null` while it is open. |

Annotations saved before replies existed load with `replies: []` and `resolved: null`.

## From your code

```js
const reply = await annotator.addReply(id, 'Looks good')   // as the current user
await annotator.updateReply(id, reply.id, 'Looks good to me')
await annotator.deleteReply(id, reply.id)
await annotator.resolve(id)
await annotator.reopen(id)
```

| Event | Payload |
| --- | --- |
| `reply-added` | `{ annotation, reply }` |
| `reply-updated` | `{ annotation, reply }` |
| `reply-deleted` | `{ annotation, replyId }` |
| `annotation-resolved` | `{ annotation, resolved }` |
| `annotation-reopened` | `{ annotation }` |

Each of these also fires `annotation-updated` first, so an app that saves on `annotation-updated` saves replies too.

## Save each reply on your server

The `before-update` hook runs for replies too. `context.reply` tells you what is happening:

```js
annotator.addHook('before-update', async (annotation, { reply }) => {
  if (reply?.action !== 'add') return
  const saved = await api.saveReply(annotation.id, annotation.replies.at(-1)) // your own code
  if (!saved.ok) return false // the reply is not added
})
```

`reply.action` is `'add'`, `'update'`, `'delete'`, `'resolve'` or `'reopen'`. For the first three, `reply.replyId` is the id of the reply.

## In your own layout

`<PdfComments>` is the comments panel as a [building block](/guide/building-blocks):

```vue
<PdfPages style="height: 600px" />
<PdfComments style="height: 600px" />
```

| Prop or event | What it does |
| --- | --- |
| `default-filter` | `'open'` (default), `'resolved'` or `'all'` |
| `page-comments` | `true`: the box for a [comment on the page](#a-comment-on-a-page) being read. Default `false` |
| `@select` | A conversation was clicked |
| `#empty="{ filter, readOnly }"` | Your own message when nothing matches |

Without a `<PdfComments>` on the screen, **Reply** opens the box next to the annotation instead. `<PdfPages>` also takes `comment-after-draw` (`true`, `false` or `'required'`) and `comment-badges`.

## Good to know

- Replies are stored in the annotation. The library sends nothing anywhere: saving them, and showing other people's new replies, is up to your app.
- Two people answering at the same time on two computers is not handled for you. Load the newest list from your server, for example with `setAnnotations()`.
- There are no @mentions, emails or reactions.
- Avatars show a person's initials, in a quiet colour that stays the same for each person (it comes from their `id`). There are no pictures: an author is only `{ id, name }`.
- The text is shown as plain text, never as HTML.
- Badges sit in the page's right margin. Two marks at the same height get their badges side by side. A PDF with text right up to the edge of the page can still have words under a badge.
- A page comment has no place on its page: its `geometry` is `null`. Code that reads `annotation.geometry.x` must skip it (`annotation.type === 'page-comment'`).
