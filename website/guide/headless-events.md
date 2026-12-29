---
title: Headless events and hooks
description: "Every event of the annotator instance, who caused each change, hooks that decide before a change happens, and how to notice a stopped change."
---

# Events and hooks

**Events** tell you that something has happened. **Hooks** ask you before it happens.

## Listen

```js
const stop = annotator.on('page-change', (page) => console.log(page))
stop() // stop listening

annotator.once('document-loaded', () => console.log('Only the first time'))
annotator.on('*', (name, value, { source }) => console.log(name, value, source)) // everything
```

In a Vue template you often don't need events, because `annotator.state` is reactive.

## All events

| Event | When | What you get |
| --- | --- | --- |
| `document-loading` | A PDF starts to open | `{ src }` |
| `document-loaded` | It is open | `{ totalPages }` |
| `error` | Something went wrong | `{ code, message, error }` |
| `page-change` | Another page is the current one | The page number |
| `zoom-change` | The zoom changed | `{ mode, scale }` |
| `layout-change` | The layout changed | Its name |
| `tool-change` | Another tool is active | Its name |
| `tool-style-change` | The look of new annotations changed | `{ type, appearance }` |
| `annotation-created` | One was added | The annotation |
| `annotation-updated` | One was changed | The annotation |
| `annotation-deleted` | One was deleted | Its id |
| `annotation-selected` | Another one is selected | The annotation, or `null` |
| `annotations-change` | The list changed in any way | The whole list |
| `history-change` | The undo steps changed | `{ canUndo, canRedo, undoCount, redoCount }` |
| `reply-added` | Someone answered | `{ annotation, reply }` |
| `reply-updated` | A reply was changed | `{ annotation, reply }` |
| `reply-deleted` | A reply was deleted | `{ annotation, replyId }` |
| `annotation-resolved` | A conversation was marked done | `{ annotation, resolved }` |
| `annotation-reopened` | It was opened again | `{ annotation }` |
| `find-change` | A search started, counted more or ended; another match is current; the find bar opened or closed | `{ open, query, total, current, searching, result }`. See [Find in the PDF](/guide/headless-find). |

## Who did it?

The second value has a `source`:

| `source` | Who |
| --- | --- |
| `'user'` | The user, on the pages |
| `'api'` | Your code called a method |
| `'system'` | The library itself |
| `'sync'` | `v-model` of the full viewer |

With undo and redo there is also a `cause`: `'undo'` or `'redo'`.

A click on **your own** button is `'api'` too, because your code calls the method.

## Decide with hooks

```js
const annotator = createPdfAnnotator({
  src: '/my-file.pdf',
  user: { id: '7', name: 'Ana' },
  hooks: {
    beforeDelete(annotation, { user }) {
      if (annotation.author?.id !== user?.id) return false // not yours
    },
  },
})
```

| Hook | First value | Second value |
| --- | --- | --- |
| `beforeCreate` | The new annotation | `{ source, user }` |
| `beforeUpdate` | The annotation **after** the change | `{ source, user, previous, patch, reply }`. `reply` is set for replies and resolving, see [Comments and replies](/guide/comments#save-each-reply-on-your-server). |
| `beforeDelete` | The annotation | `{ source, user }` |

| You return | What happens |
| --- | --- |
| `false` | The change is stopped |
| Nothing | It goes on. Changes you made to the annotation are kept |
| An annotation | This one is used instead |
| A Promise | The change waits for the answer |

Add or remove one later. Here the name has a dash:

```js
const remove = annotator.addHook('before-create', (annotation) => {
  annotation.custom.createdIn = 'my app'
})
remove()
```

## Notice that a change was stopped

```js
const removed = await annotator.deleteAnnotation(id)
if (!removed) showMessage('You can only delete your own annotations.')
```

Adding and changing give you `null` when they were stopped.

## Good to know

- Hooks don't run for `setAnnotations()`, `load()`, undo and redo.
- A hook that throws an error stops the change. You get an `error` event with the code `hook-failed`.
- `annotations-change` does not fire when `load()` brings a new list. Use `document-loaded`.
- Hooks run in the browser. They are not security: your server must check too.
