---
description: "Choose which drawing tools to offer, switch them from code, change how annotations look, hide parts of the interface or make it read-only."
---

# Tools and styles

## All tools

These have a button in the toolbar:

| Tool id | What the user does |
| --- | --- |
| `select` | Clicks an annotation to select, move, resize or delete it |
| `rectangle` | Drags a box |
| `ellipse` | Drags an ellipse |
| `arrow` | Drags from the tail to the tip |
| `freehand` | Draws a line by hand |
| `text-select` | Selects words, then chooses highlight, underline, strikeout or replace. A click between two words offers to insert text. |
| `text` | Clicks or drags, then types |
| `comment` | Clicks to place a pin, then types a note |

Five more have no button unless you ask for one, because `text-select` already offers what they do:

| Tool id | What the user does |
| --- | --- |
| `highlight`, `underline`, `strikeout` | Drags across words to mark them at once |
| `replace` | Drags across words, then types the new ones |
| `insert` | Clicks between two words, then types |

The text tools work on real text only. A scanned page without text can't be highlighted.

## Choose which tools to offer

```vue
<PdfAnnotatorViewer
  src="/my-file.pdf"
  :tools="['select', 'rectangle', 'highlight', 'comment']"
/>
```

- The toolbar shows them in this order.
- Tools you leave out can't be used, not even with `setTool()`.
- `select` is always there, even if you leave it out.
- Annotations of other types still show.

With an instance:

```js
const annotator = createPdfAnnotator({
  src: '/my-file.pdf',
  tools: ['select', 'rectangle', 'comment'],
})
annotator.setTools(['select', 'arrow']) // change it later
annotator.setTools(null) // all tools again
```

## Switch tools from your code

```js
annotator.setTool('arrow') // true if the tool is now active
annotator.state.activeTool // 'arrow'
annotator.setTool('arrow', { keep: true }) // stays on after each drawing, until Esc or another tool
```

In the full viewer, `annotator` is the viewer's `instance`. See [Control it from your code](/guide/full-viewer#control-it-from-your-code).

## Change how new annotations look

Choose the starting look for each type:

```vue
<PdfAnnotatorViewer
  src="/my-file.pdf"
  :tool-styles="{
    rectangle: { strokeColor: '#2563eb', fillColor: null },
    text: { fontSize: 18 },
  }"
/>
```

Change it later with an instance:

```js
annotator.setToolStyle('rectangle', { strokeWidth: 4 })
annotator.setToolStyle('rectangle', null) // back to the default look
```

| Type | What you can set |
| --- | --- |
| `rectangle`, `ellipse` | `strokeColor`, `strokeWidth`, `fillColor`, `fillOpacity`, `opacity` |
| `arrow` | `strokeColor`, `strokeWidth`, `startStyle`, `endStyle`, `opacity` |
| `freehand` | `strokeColor`, `strokeWidth`, `opacity` |
| `highlight` | `fillColor`, `fillOpacity`, `opacity` |
| `underline`, `strikeout`, `replace`, `insert` | `strokeColor`, `opacity` |
| `text` | `textColor`, `fontSize`, `fontFamily`, `bold`, `italic`, `textAlign`, `fillColor`, `strokeColor`, `strokeWidth`, `opacity` |
| `comment` | `fillColor`, `opacity` |

## Change one annotation

```js
annotator.updateAnnotation(id, { appearance: { strokeColor: '#16a34a' } })
```

## Your own colours

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :colors="['#e11d48', '#2563eb', '#111827']" />
```

The style bar and the selection menu offer these colours. The user can still pick a custom colour.

## Hide parts of the interface

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :show-style-bar="false" :show-selection-menu="false" />
```

## Read-only

```vue
<PdfAnnotatorViewer src="/my-file.pdf" read-only />
```

The user can look at annotations and select them, but not draw, change or delete.

To lock only one annotation, give it `readOnly: true`:

```js
annotator.updateAnnotation(id, { readOnly: true })
```

::: warning Read-only is not security
Read-only only stops the user in the interface. Someone with technical knowledge can still send changes to your server. **Your server must check permissions** on every request: who may see, save, change or delete these annotations?
:::
