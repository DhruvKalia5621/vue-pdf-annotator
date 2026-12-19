# Events and hooks

**Events** tell you that something has happened. **Hooks** ask you before it happens.

## Listen

```js
const stop = annotator.on('page-change', (page) => console.log(page))
stop() // stop listening

annotator.once('document-loaded', () => console.log('Only the first time'))
annotator.on('*', (name, value, { source }) => console.log(name, value, source)) // everything
```

In a Vue template you often don't need events, because `annotator.state` changes by itself.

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

## Who did it?

The second value has a `source`. In headless, almost everything is `'api'`, because your code makes the changes:

| `source` | Who |
| --- | --- |
| `'api'` | Your code called a method |
| `'system'` | The library itself |
| `'user'`, `'sync'` | Only with our own components |

With undo and redo there is also a `cause`: `'undo'` or `'redo'`.

Do you need to know whether the user or your own code did something? Write it down yourself, for example in `custom`.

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
| `beforeUpdate` | The annotation **after** the change | `{ source, user, previous, patch }` |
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
