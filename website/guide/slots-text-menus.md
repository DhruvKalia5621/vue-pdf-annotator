---
description: "Your own buttons over selected words and after a click between two words, and what to do with the marks they make."
---

# Menus for text

With the tool **Select text**, the user selects words in the PDF. Then a menu offers what to do with them.

| Slot | When it is shown | What it replaces |
| --- | --- | --- |
| `#text-selection-menu` | After selecting words | Highlight, Underline, Strikeout, Replace |
| `#text-insert-menu` | After a click between two words | Insert text |

In both, our dark box stays around your buttons.

## After selecting words

```vue
<PdfAnnotatorViewer src="/my-file.pdf">
  <template #text-selection-menu="{ text, highlight, underline, strikeout, replace, close }">
    <button @click="highlight()">Highlight</button>
    <button @click="underline()">Underline</button>
    <button @click="strikeout()">Strike out</button>
    <button @click="replace()">Replace…</button>
    <button @click="copy(text); close()">Copy</button>
  </template>
</PdfAnnotatorViewer>
```

`copy` is your own function:

```js
const copy = (text) => navigator.clipboard.writeText(text)
```

| You get | Meaning |
| --- | --- |
| `text` | The selected words |
| `pages` | What was selected on each page: `[{ pageNumber, quote, rects, rotation }]` |
| `highlight()`, `underline()`, `strikeout()` | Makes that mark and closes the menu |
| `replace()` | Opens our box to type the new words |
| `replace('new words')` | Replaces at once, without our box |
| `close()` | Closes the menu. Nothing is made |

## After a click between words

```vue
<template #text-insert-menu="{ before, after, insert, close }">
  <small>Between "{{ before }}" and "{{ after }}"</small>
  <button @click="insert(',')">Add a comma</button>
  <button @click="insert()">Type something…</button>
  <button @click="close()">Cancel</button>
</template>
```

| You get | Meaning |
| --- | --- |
| `before`, `after` | Up to three words on each side |
| `pageNumber` | The page |
| `insert()` | Opens our box to type the words |
| `insert('words')` | Inserts at once, without our box |
| `close()` | Closes the menu. Nothing is made |

## Do something with the new marks

The functions give you a Promise with the new annotations, one for each page:

```js
async function highlightAndNote(highlight) {
  const marks = await highlight()
  console.log(marks.length, 'made')
}
```

```vue
<template #text-selection-menu="{ highlight }">
  <button @click="highlightAndNote(highlight)">Highlight</button>
</template>
```

A mark that was stopped by a [hook](/guide/events-and-hooks#decide-with-hooks) is `null` in the list. `replace()` gives you an empty list when the user cancels.

## Without a menu

A button in your own toolbar can mark the words at once:

| Button | Use |
| --- | --- |
| Highlighter | `annotator.setTool('highlight')` |
| Underline, strike out | `annotator.setTool('underline')`, `annotator.setTool('strikeout')` |
| Replace | `annotator.setTool('replace')` |
| Insert | `annotator.setTool('insert')` |

## The colours of the marks

```js
annotator.setToolStyle('highlight', { fillColor: '#86efac' })
annotator.setToolStyle('underline', { strokeColor: '#16a34a' })
```

`highlight` uses `fillColor`. The other four use `strokeColor`.

## Good to know

- **If you replace only `#text-selection-menu`, a click between words offers nothing.** Add `#text-insert-menu` too when users should insert text.
- A slot that shows nothing, for example while its `v-if` is false, shows no menu, not ours either.
- It works on real text only. A scanned page is a picture, so nothing can be selected.
- A selection over two pages makes two marks, and each is one undo step.
- Replace and insert don't change the PDF. They show what should be changed.
- The menus are not shown when the viewer is read-only.
- On our buttons, a dot shows the colour each mark will have. The style bar sets these colours while Select text is on.
