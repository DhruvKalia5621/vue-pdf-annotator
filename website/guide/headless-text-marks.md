---
description: "Highlight, underline or strike out words, replace them or insert new ones, keep a list of corrections and add text marks from code."
pageClass: wide-page
aside: false
---

# Text marks

Highlight, underline or strike out words, replace them, or insert new ones.

Choose a mark and drag over the words. For `insert`, click between two words:

<div class="live-demo vp-raw"><DemoMountPages :tools="['select', 'text-select', 'highlight', 'underline', 'strikeout', 'replace', 'insert']" /></div>

::: details Show the code of this demo
<<< @/demos/mount-pages.js
:::

## Two ways to offer them

**1. Select first, then choose.** The user selects words, and a small menu appears:

```js
annotator.setTool('text-select')
```

**2. A button for each mark.** The user drags over words, and the mark is made at once:

```js
annotator.setTool('highlight') // or 'underline', 'strikeout', 'replace', 'insert'
```

For `replace` and `insert`, a small box asks for the new words. To change the menu of the first way, see [Your own menus and messages](/guide/headless-parts).

## The five marks

| Type | Meaning | `geometry` | `content` |
| --- | --- | --- | --- |
| `highlight` | Look at this | `rects` | `quote` |
| `underline` | This is important | `rects` | `quote` |
| `strikeout` | Remove this | `rects` | `quote` |
| `replace` | Put this instead | `rects` | `quote`, `text` |
| `insert` | Add this here | `x`, `y`, `height` | `text`, `before`, `after` |

- **`rects`** is a list with one box for each line of text.
- **`quote`** holds the marked words.
- **`text`** holds the new words.

When the user makes the mark, all of this is filled in. The marks don't change the PDF. They tell the person who edits the document what to do.

## A list of corrections

```js
const corrections = annotator.exportAnnotations().flatMap((a) => {
  if (a.type === 'replace') return [`Page ${a.pageNumber}: "${a.content.quote}" becomes "${a.content.text}"`]
  if (a.type === 'insert') return [`Page ${a.pageNumber}: add "${a.content.text}" after "${a.content.before}"`]
  if (a.type === 'strikeout') return [`Page ${a.pageNumber}: remove "${a.content.quote}"`]
  return []
})
```

## Change the new words

```js
await annotator.updateAnnotation(id, { content: { text: 'colour' } })
```

## Add marks from your code

Here you say where the words are. Highlight, underline and strikeout work in the same way. Only the `type` is different:

```js
await annotator.addAnnotation({
  type: 'highlight', // or 'underline' or 'strikeout'
  pageNumber: 1,
  geometry: {
    rects: [
      { x: 0.1, y: 0.2, width: 0.6, height: 0.02 }, // the first line
      { x: 0.1, y: 0.225, width: 0.25, height: 0.02 }, // the second line
    ],
  },
  content: { quote: 'the words that are marked' },
})
```

Replace:

```js
await annotator.addAnnotation({
  type: 'replace',
  pageNumber: 1,
  geometry: { rects: [{ x: 0.1, y: 0.2, width: 0.08, height: 0.02 }] },
  content: { quote: 'colour', text: 'color' },
})
```

Insert. `x` is the place between the two words. `y` is the top of the line, and `height` is its height:

```js
await annotator.addAnnotation({
  type: 'insert',
  pageNumber: 1,
  geometry: { x: 0.35, y: 0.2, height: 0.02 },
  content: { text: 'very', before: 'this is', after: 'good' },
})
```

### Places from your own data

Does your server or a text recognition service know where the words are? Divide by the size of the page:

```js
const toRect = (word, page) => ({
  x: word.left / page.width,
  y: word.top / page.height,
  width: word.width / page.width,
  height: word.height / page.height,
})
```

This works when `top` is counted from the **top** of the page. Some PDF tools count from the bottom. Then use `(page.height - word.bottom - word.height) / page.height` for `y`.

## Good to know

- Selecting works on real text only. A scanned page is a picture, so nothing can be selected.
- A selection over two pages makes two marks.
- From your code, `quote`, `before` and `after` stay empty when you don't give them.
- The colours are in [Appearance](/guide/headless-appearance).
- Is the text turned on its side? Add `rotation: 90`, `180` or `270` to the geometry.
