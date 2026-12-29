---
description: "Find words in a PDF from your own code: the methods, what each match tells you and how to build your own search box."
---

# Find in the PDF

Find words in the PDF: every match is marked on the pages, and you go from one to the next.

```js
const found = await annotator.find('chapter')

found.length            // how many matches
found[0].pageNumber     // the page of the first one
annotator.findNext()    // the next one, brought into view
annotator.clearFind()   // no search any more: the marks go
```

The pages mark every match, the current one with a ring. This works in `mountPages()`, `renderPage()` and `<PdfPages>`, and on the strip next to the scrollbar (`scrollMarks`).

## The methods

| Method | What it does |
| --- | --- |
| `find(words, options?)` | Find the words in the whole PDF. Resolves with every match. |
| `findNext()` | The next match. After the last comes the first. |
| `findPrevious()` | The match before |
| `goToFindResult(index)` | Match number `index` (`0` is the first) |
| `getFindResults()` | Every match of the last search |
| `clearFind()` | No search any more |
| `openFind()` · `closeFind()` | Open or close the find bar of the [full viewer](/guide/full-viewer#find-in-the-pdf) or of `<PdfFindBar>` |

The options are `{ matchCase, wholeWords }`. They stay for the next search until you change them:

```js
await annotator.find('page', { wholeWords: true }) // "page", not "pages"
```

## What a match tells you

For example:

```js
{
  index: 0,
  pageNumber: 2,
  text: 'Chapter',
  before: '',
  after: ' 1: Basics…',
  rects: [{ x: 0.08, y: 0.07, width: 0.15, height: 0.03 }],
  rotation: 0,
  position: 0.21,
}
```

| Field | What it is |
| --- | --- |
| `index` | Its number: `0` is the first match in the PDF |
| `text` | The words found, as they are in the PDF |
| `before`, `after` | About 40 characters of text around it, for a list of results |
| `rects`, `rotation` | Where it is on the page, as for a highlight |
| `position` | Its place in the whole PDF: `0` is the top of page 1, `1` the end of the last page |

Each match is a copy: change it as you like. Mark one with a highlight:

```js
const [first] = annotator.getFindResults()
await annotator.addAnnotation({ type: 'highlight', pageNumber: first.pageNumber, geometry: { rects: first.rects, rotation: first.rotation }, content: { quote: first.text } })
```

## Your own search box

`state.find` is reactive:

```vue
<template>
  <input :value="annotator.state.find.query" @input="annotator.find($event.target.value)" />
  <span v-if="annotator.state.find.total">{{ annotator.state.find.current + 1 }} of {{ annotator.state.find.total }}</span>
  <button @click="annotator.findNext()">Next</button>
</template>
```

| `state.find` | What it is |
| --- | --- |
| `query` | The words searched (`''`: no search) |
| `total` | How many matches |
| `current` | The number of the current match, or `-1` |
| `searching` | Still reading the pages |
| `matchCase`, `wholeWords` | The options |
| `hasText` | `false` when the PDF has no text at all, such as a scan |
| `open` | The find bar is open |

Outside Vue, the `find-change` event tells the same:

```js
annotator.on('find-change', ({ total, current }) => {
  label.textContent = current >= 0 ? `${current + 1} of ${total}` : ''
})
```

## What is found

| You type | It finds |
| --- | --- |
| `chapter` | `Chapter`, `CHAPTER` too. With `matchCase`, only `chapter` |
| `of the` | Also `of` at the end of a line and `the` at the start of the next |
| `10.30` | Only `10.30`: every character is itself |
| `pdf`, with `wholeWords` | `pdf` and `vue-pdf`, not `PDFs` |
| `cafe` | Not `café`: accents count |

## Good to know

- The first match is the first one on or after the page being read. The pages scroll to it only when it is not on screen yet.
- A long PDF is read a few pages at a time. `total` counts up while `searching` is `true`.
- Each page is read once. The next search is quicker.
- A new search stops the one still running: its promise gives `[]`.
- When another PDF opens, the same words are searched in it.
- `renderPage()` shows its own page. To follow the current match, call `update({ pageNumber: result.pageNumber })` on `find-change`.
- Ctrl+F opens a find bar only where there is one. Otherwise the browser's own Find stays.
- A scan is a picture of the pages: there is no text to find.
