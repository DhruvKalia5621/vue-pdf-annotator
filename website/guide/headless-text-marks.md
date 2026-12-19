---
pageClass: wide-page
aside: false
---

# Text marks

Highlight, underline or strike out words, replace them, or insert new ones.

::: warning In headless, you say where the words are
Your pages are images, so there is no text to select. The user drags over the words, or your own data knows their place. Do you want users to select real words? Use [`<PdfPages>`](/guide/building-blocks): there it works by itself.
:::

Choose a mark and drag over a line of text. For `insert`, click between two words:

<div class="live-demo vp-raw"><DemoHeadlessDrawing :tools="['select', 'highlight', 'underline', 'strikeout', 'replace', 'insert']" /></div>

::: details Show the code of this demo
<<< @/demos/HeadlessDrawing.vue
:::

## The five marks

| Type | Meaning | `geometry` | `content` |
| --- | --- | --- | --- |
| `highlight` | Look at this | `rects` | `quote` |
| `underline` | This is important | `rects` | `quote` |
| `strikeout` | Remove this | `rects` | `quote` |
| `replace` | Put this instead | `rects` | `quote`, `text` |
| `insert` | Add this here | `x`, `y`, `height` | `text`, `before`, `after` |

- **`rects`** is a list with one box for each line of text.
- **`quote`** holds the marked words. You may leave it out, but it is useful in a list.
- **`text`** holds the new words.

They don't change the PDF. They tell the person who edits the document what to do.

## Highlight, underline and strikeout

The three work in the same way. Only the `type` is different:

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

## Replace

```js
await annotator.addAnnotation({
  type: 'replace',
  pageNumber: 1,
  geometry: { rects: [{ x: 0.1, y: 0.2, width: 0.08, height: 0.02 }] },
  content: { quote: 'colour', text: 'color' },
})
```

## Insert

`x` is the place between the two words. `y` is the top of the line, and `height` is its height:

```js
await annotator.addAnnotation({
  type: 'insert',
  pageNumber: 1,
  geometry: { x: 0.35, y: 0.2, height: 0.02 },
  content: { text: 'very', before: 'this is', after: 'good' },
})
```

## Change the new words

```js
await annotator.updateAnnotation(id, { content: { text: 'colour' } })
```

## Show them

| Type | What to draw |
| --- | --- |
| `highlight` | Each box, filled with `fillColor` and `fillOpacity`. Use `mix-blend-mode: multiply`, so the words stay dark |
| `underline` | A thin line near the bottom of each box, in `strokeColor` |
| `strikeout` | A thin line through the middle of each box |
| `replace` | The same line, and the new words above it |
| `insert` | A small `‸` between the words, and the new words below it |

To put the line in the same place as our own viewer:

```js
function bar(rect, type) {
  const from = type === 'underline' ? 0.86 : 0.48 // how far down the box
  return { x: rect.x, width: rect.width, y: rect.y + rect.height * from, height: rect.height * 0.08 }
}
```

## Places from your own data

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

## A list of corrections

```js
const corrections = annotator.exportAnnotations().flatMap((a) => {
  if (a.type === 'replace') return [`Page ${a.pageNumber}: "${a.content.quote}" becomes "${a.content.text}"`]
  if (a.type === 'insert') return [`Page ${a.pageNumber}: add "${a.content.text}" after "${a.content.before}"`]
  if (a.type === 'strikeout') return [`Page ${a.pageNumber}: remove "${a.content.quote}"`]
  return []
})
```

## Good to know

- `setTool('highlight')` only remembers the tool. The selecting of words is part of `<PdfPages>`.
- `quote`, `before` and `after` stay empty when you don't give them, because the library can't read them from an image.
- The colours are in [Appearance](/guide/headless-appearance).
- Is the text turned on its side? Add `rotation: 90`, `180` or `270` to the geometry.
- Marks made here look the same in our full viewer, and the other way round.
