# Comments and replies

Any annotation can have a conversation: people answer, change their own replies, and mark it as resolved.

## A small example

The full viewer has it already, in the **Comments** tab on the right:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :user="{ id: '7', name: 'Ana' }" v-model:annotations="annotations" />
```

Give a `user`: it is saved as the author of every reply. The replies are part of the annotations, so `v-model:annotations` saves them too.

## Only comments, no annotation list

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :panel-tabs="['comments']" />
```

| `panel-tabs` | The right panel shows |
| --- | --- |
| `['annotations', 'comments']` | Both, as two tabs (the default) |
| `['comments', 'annotations']` | Both, and the Comments tab opens first |
| `['comments']` | Only the comments and their replies |
| `['annotations']` | Only the list of annotations |

## What people can do

| Where | What |
| --- | --- |
| The Comments tab | Read every conversation, answer, resolve, reopen. Filter: Open, Resolved or All. |
| A card | A click selects the annotation and scrolls the pages to it |
| The page | Select an annotation, then press **Reply** in its menu |
| Their own reply | Change it or delete it (the pencil and the bin next to it) |
| Ctrl + Z | Undo a reply, a change or a resolve, like any other change |

A conversation starts with a comment pin and its note, or with the first reply to any other annotation.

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

`<PdfComments>` is the Comments tab as a [building block](/guide/building-blocks):

```vue
<PdfPages style="height: 600px" />
<PdfComments style="height: 600px" />
```

| Prop or event | What it does |
| --- | --- |
| `default-filter` | `'open'` (default), `'resolved'` or `'all'` |
| `@select` | A card was clicked |
| `#empty="{ filter, readOnly }"` | Your own message when nothing matches |

The **Reply** button appears in the menu on the pages while a `<PdfComments>` is on the screen.

## Good to know

- Replies are stored in the annotation. The library sends nothing anywhere: saving them, and showing other people's new replies, is up to your app.
- Two people answering at the same time on two computers is not handled for you. Load the newest list from your server, for example with `setAnnotations()`.
- There are no @mentions, emails or reactions.
- The text is shown as plain text, never as HTML.
