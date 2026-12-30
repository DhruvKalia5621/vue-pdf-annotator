---
description: "Conversations on any annotation or page: replies, resolving, going through the open comments, a review summary, the activity list and replays."
---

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
| `['comments', 'activity']` | The comments, and [what happened, and when](#what-happened-and-when) |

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

| Topic | A page comment |
| --- | --- |
| In the panel | The name of who wrote it, "Page 3" and the comment, with a grey bar (it has no mark). A click goes to that page. |
| On the page | Nothing: no pin, no badge |
| Replies | Answer, resolve and reopen it like any comment |
| Its author | Can change it or delete it in the panel. Deleting it removes the page comment. |
| The annotation list | "Page comment" |

| Prop | Default | What it does |
| --- | --- | --- |
| `page-comments` | `true` in the full viewer, `false` in `<PdfComments>` | The box for a comment on the page being read |

## Go through the open comments

Two arrows at the end of the Open / Resolved / All row go to the next or the previous open comment:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" />                          <!-- the arrows are there -->
<PdfAnnotatorViewer src="/my-file.pdf" :comment-arrows="false" />  <!-- none: N is a plain key -->
```

| Topic | What happens |
| --- | --- |
| The down arrow, or **N** | The next open comment, in page order: it is selected, its card comes into view and the pages scroll to it. After the last one, the first. |
| The up arrow, or **Shift + N** | The one before. Before the first one, the last. |
| Where it starts | From the selected annotation. With nothing selected: from the top of the page being read. |
| After **Resolve** | The comment stays on screen and selected, so the next arrow goes on from there. The Open tab counts one less. |
| On the Resolved tab | The panel goes back to the Open tab |
| The panel is closed | It opens |
| Everything is resolved | The arrows are greyed out |
| A read-only viewer | The arrows work: they only go to a comment |

**N** works on the pages and in the Comments panel, but not while typing in a box. Screen readers hear where it went: "Open comment 2 of 4, page 3."

## Show one person's comments

The **People** button at the top of the Comments panel shows only the comments one person started:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :user="{ id: '7', name: 'Ana' }" />  <!-- the button is there -->
<PdfAnnotatorViewer src="/my-file.pdf" :person-filter="false" />            <!-- no People button -->
```

| In its menu | Shows |
| --- | --- |
| **Everyone** | Every comment. This is where it starts. |
| **You (Ana)** | The comments you started, first in the list |
| Ben, Sam… | Everyone else, by name, each with how many comments they started |

| While Ben is chosen | What happens |
| --- | --- |
| The list | Only the comments Ben started. A comment Ben only answered is not in it. |
| Open / Resolved / All | They count only Ben's comments |
| A line under the tabs | "Only Ben’s comments", with **Show everyone** |
| The arrows and **N** | Only Ben's open comments. Screen readers hear "Open comment 1 of 3 by Ben, page 1." |
| The strip next to the scrollbar | The lines of everyone else's marks fade |
| Someone else's mark is selected | Its card shows anyway |
| The summary | Still the whole review |
| The panel is closed | Ben stays chosen |
| Another PDF | Everyone again |

The button shows when 2 or more people have started comments. It works in a read-only viewer too.

Who started a comment: the author of a comment pin or a page comment. On any other mark, who wrote its first comment, not who drew it.

## The review summary

The **Summary** button at the top of the Comments panel shows every comment in a list you can copy, print or save:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" title="Q1 plan" />            <!-- the summary is named "Q1 plan" -->
<PdfAnnotatorViewer src="/my-file.pdf" :summary="false" />           <!-- no Summary button -->
```

| Column | Shows |
| --- | --- |
| Page | The page number |
| Who | Who wrote the comment, and the day |
| Mark | What it is on, with its words: Highlight “Thursday at 10:30”, Replacement “recieve” → “receive” |
| Comment | The comment and its answers |
| State | Open or Resolved |

The list is in page order, and it has the text changes too (replacements, insertions and strikeouts), even those without a comment. A text change without a comment has no state: "–".

| Button | What it does |
| --- | --- |
| **Copy** | A table for an email, Word or Google Docs, and plain lines for a chat. It says "Copied". |
| **Print** | Prints only the summary, not the viewer |
| **Save as CSV** | A file for Excel or Google Sheets: "Q1 plan review.csv" |
| A row | Closes the summary and goes to that mark |
| Esc or × | Closes it |

The title comes from the viewer's `title`. Without one, the summary is named after the PDF's file name.

## What happened, and when

The **Activity** tab lists every step of the review, day by day, with its time:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :user="{ id: '7', name: 'Ana' }" :panel-tabs="['comments', 'activity']" />
```

| A step | How it reads |
| --- | --- |
| A mark was made | **Sam** drew an ellipse on page 4, with “Could the four ways be a picture?” under it |
| An answer | **You** answered on page 2, with the answer under it |
| A resolve | **Ben** resolved a comment on page 2 |

| Topic | What happens |
| --- | --- |
| The order | Oldest first, under the name of each day. Steps at the same time keep page order. |
| A mark and its first comment | One step, when whoever made the mark wrote the comment within 10 minutes (the comment box after drawing) |
| Names | **You** for the `user`. **Anonymous** when there is no author, as in the Comments panel. |
| Days and times | In the browser's language and time zone. Point at a time to see the full date. |
| What was said | Two lines at most. The Comments panel has all of it. |
| A click on a step | Selects the mark and scrolls the pages to it. Every step of the selected mark gets a line on the left. |
| Something new | It shows at the end as it happens |
| Nothing yet | "Nothing has happened yet" |

The tab is only there when `panel-tabs` has `'activity'`. It has no count.

## Replay a review

The **Replay** button in the toolbar, right before Find, plays the review back step by step: the pages show the marks as they were after each step.

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :user="{ id: '7', name: 'Ana' }" />
```

A bar opens at the bottom of the pages, at step 1, paused.

| On the bar | What it does |
| --- | --- |
| The top line | Who did what, what was said, and when: **Sam** drew an ellipse on page 4 “Could the four ways be a picture?” |
| Play or Pause (Space) | About one step a second. It stops at the last step. |
| ‹ and › (← and →) | The step before, the next step |
| The slider | A tick for each step, and the names of the days under it. Drag it, or use its arrow keys. |
| "6 of 19" | The step shown |
| 1× | The speed: 1×, 2× or 4× |
| × (Esc) | Back to now |

| While it is on | What happens |
| --- | --- |
| The pages | Only the marks made by then, and only the replies written by then. A teal ring shows the newest mark. The strip next to the scrollbar shows the same marks. |
| Following | The pages go to each new mark. Scrolling yourself pauses it. |
| The right panel | The story of the review: the step shown in teal, later steps pale. A click on a step goes there. A closed panel opens for the replay, and closes again after. |
| Looking only | Nothing can be drawn, selected, answered or undone. After the replay, the tool you had comes back. |
| Your annotations | Nothing changes: no events about annotations, no undo steps, nothing new to save |
| Nothing to replay | The button is greyed out: "Nothing to replay yet" |

`:replay="false"` takes the button away. Your own bar, shown while a replay is on:

```vue
<PdfAnnotatorViewer src="/my-file.pdf">
  <template #replay-bar="{ annotator, state }">
    <button @click="annotator.playReplay()">Play</button>
    {{ state.replay.step }} of {{ state.replay.total }}
    <button @click="annotator.stopReplay()">Close</button>
  </template>
</PdfAnnotatorViewer>
```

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

| Case | Answer | Change or delete a reply | Resolve or reopen |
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

Go through the open comments, or get the summary, from your code:

```js
annotator.state.openComments                        // 4
await annotator.nextOpenComment()                   // selects it and scrolls to it; null when none is open
await annotator.previousOpenComment()
await annotator.nextOpenComment({ author: '8' })    // only the comments Ben (id '8') started
const summary = annotator.getReviewSummary()        // { title, pageCount, counts, rows }
const csv = annotator.getReviewSummary({ format: 'csv' })  // or 'text', or 'html'
const steps = annotator.getActivity()               // what happened, oldest first
```

See [Headless: comments](/guide/headless-comments#the-review-summary) for the rows, and [the steps](/guide/headless-comments#what-happened-and-when).

Replay the review from your code:

```js
await annotator.startReplay()             // step 1, paused
await annotator.replayTo(6)               // step 6
await annotator.playReplay({ speed: 2 })  // 1, 2 or 4
annotator.pauseReplay()
annotator.stopReplay()                    // back to now
annotator.state.replay                    // { on, step, total, playing, speed }
```

See [Headless: comments](/guide/headless-comments#replay-a-review) for the rest.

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
| `comment-arrows` | The arrows and **N** / **Shift + N**, in the panel and on the pages. Default `true` |
| `summary` | The **Summary** button. Default `true` |
| `person-filter` | The **People** button. The arrows, **N** and the strip of `<PdfPages>` follow it. Default `true` |
| `@select` | A conversation was clicked |
| `#empty="{ filter, readOnly, person }"` | Your own message when nothing matches. `person` is `{ id, name }` of who is chosen, or `null` |

The summary is a building block too, for your own button:

```vue
<button @click="showSummary = true">Review summary</button>
<PdfReviewSummary v-model:open="showSummary" title="Q1 plan" />
```

The Activity list is a building block too. It takes `@select`, after a step was clicked:

```vue
<PdfActivity style="height: 600px" />
```

So is the replay bar. While it is on the screen, `<PdfToolbar>` has a **Replay** button. It shows only while a replay is on, and `<PdfActivity>` becomes the story of the review:

```vue
<PdfToolbar />
<PdfPages style="height: 600px" />
<PdfReplayBar />
```

Without a `<PdfComments>` on the screen, **Reply** opens the box next to the annotation instead, and **N** is a plain key. `<PdfPages>` also takes `comment-after-draw` (`true`, `false` or `'required'`) and `comment-badges`.

## Good to know

- Replies are stored in the annotation. The library sends nothing anywhere: saving them, and showing other people's new replies, is up to your app.
- Two people answering at the same time on two computers is not handled for you. Load the newest list from your server, for example with `setAnnotations()`.
- There are no @mentions, emails or reactions.
- Avatars show a person's initials, in a quiet colour that stays the same for each person (it comes from their `id`). There are no pictures: an author is only `{ id, name }`.
- The text is shown as plain text, never as HTML.
- A tab with nothing to count has no number: **Resolved**, not **Resolved 0**. The same goes for **Open**, **All**, and the **Comments** and **Annotations** tabs.
- The summary lists what is in the annotations now. A comment that was deleted is not in it.
- The People button tells people apart by `author.id`. Comments whose author has no `id` count together, as **Anonymous**.
- The People button shows the name from the person's newest comment, so a new name shows there too.
- `nextOpenComment({ author })` does not follow the People button: without `author`, it goes through everyone's comments.
- **Copy** puts a table on the clipboard on `https://` pages and on `localhost`. On other pages it copies only the plain lines. If the browser says no, the button says "Couldn't copy", and **Save as CSV** still works.
- In the CSV file, a cell that starts with `=`, `+`, `-` or `@` gets a `'` in front, so Excel shows it as text and does not run it as a formula.
- Badges sit in the page's right margin. Two marks at the same height get their badges side by side. A PDF with text right up to the edge of the page can still have words under a badge.
- A page comment has no place on its page: its `geometry` is `null`. Code that reads `annotation.geometry.x` must skip it (`annotation.type === 'page-comment'`).
- The Activity list comes from the times the annotations keep: when a mark was made, when each reply was written, and when it was resolved. Moving a mark, changing its colour, editing words, reopening and deleting keep no time, so they are not in it. A reopened comment loses its resolve step.
- Annotations saved without `createdAt` get the time they were loaded, so the Activity list shows them as made then.
- A replay has the same steps as the Activity list. Each mark shows as it is now: a mark moved, recoloured or edited later shows like that from its first step. Deleted marks are not in it.
- On a narrow viewer, where the side panels float over the pages, a replay does not open the right panel. A panel that is open ends above the bar, so the bar is never covered.
- When your code changes the annotations during a replay, the steps are counted again. The step shown stays, if it is still there. `load()` ends the replay.
