---
description: "Change the colours, lines, opacity and fonts of one annotation or of everything drawn next, and see what each setting does."
---

# Appearance

Change colours, lines, opacity and fonts, for one annotation or for everything that is drawn next.

## Change one annotation

```js
await annotator.updateAnnotation(id, {
  appearance: { strokeColor: '#2563eb', strokeWidth: 4 },
})
```

Values you don't mention stay the same.

## Change the next ones

Like choosing a pen before you draw:

```js
annotator.setToolStyle('rectangle', { strokeColor: '#2563eb' })
annotator.setToolStyle('rectangle', null) // back to our look
```

What the user draws gets this look by itself. From your code, give it yourself:

```js
await annotator.addAnnotation({
  type: 'rectangle',
  pageNumber: 1,
  geometry: { x: 0.1, y: 0.2, width: 0.3, height: 0.1 },
  appearance: annotator.getToolStyle('rectangle'),
})
```

| Name | What it does |
| --- | --- |
| `setToolStyle(type, style)` | Changes the look of the next ones of this type |
| `getToolStyle(type)` | Gives you that look |
| `state.toolStyles.rectangle` | The same, for your template |
| `toolStyles` option | The look to start with |
| `tool-style-change` event | `{ type, appearance }`, for example to remember the user's choice |

## What you can set for each type

| Type | Settings, with our defaults |
| --- | --- |
| `rectangle`, `ellipse` | `strokeColor` `#e11d48`, `strokeWidth` 2, `fillColor` `#e11d48`, `fillOpacity` 0.08, `opacity` 1 |
| `arrow` | `strokeColor` `#e11d48`, `strokeWidth` 2, `startStyle` `'none'`, `endStyle` `'arrow'`, `opacity` 1 |
| `freehand` | `strokeColor` `#e11d48`, `strokeWidth` 3, `opacity` 1 |
| `highlight` | `fillColor` `#facc15`, `fillOpacity` 0.45, `opacity` 1 |
| `underline`, `insert` | `strokeColor` `#2563eb`, `opacity` 1 |
| `strikeout`, `replace` | `strokeColor` `#e11d48`, `opacity` 1 |
| `text` | See below |
| `comment` | `fillColor` `#f59e0b`, `opacity` 1 |

## What each setting means

| Setting | Values |
| --- | --- |
| `strokeColor` | The line. Any CSS colour |
| `strokeWidth` | The thickness of the line, up to 100 |
| `fillColor` | The inside. `null` is no fill |
| `fillOpacity` | From 0 (invisible) to 1 (solid), only for the fill |
| `opacity` | From 0 to 1, for the whole annotation |
| `startStyle`, `endStyle` | `'none'` or `'arrow'` |

## Text boxes

| Setting | Default | Values |
| --- | --- | --- |
| `textColor` | `#000000` | Any CSS colour |
| `fontSize` | 14 | Up to 1000, in PDF points |
| `fontFamily` | `'sans'` | `'sans'`, `'serif'` or `'mono'` |
| `bold`, `italic` | `false` | `true` or `false` |
| `textAlign` | `'left'` | `'left'`, `'center'` or `'right'` |
| `fillColor` | `null` | The background |
| `strokeColor` | `null` | The border. `null` is no border |
| `strokeWidth` | 1 | The thickness of the border |
| `opacity` | 1 | From 0 to 1 |

## Colour buttons

This changes the selected annotation, or the next ones when nothing is selected:

```js
const colorKey = { highlight: 'fillColor', comment: 'fillColor', text: 'textColor' }

function setColor(color) {
  const { selectedAnnotation, activeTool } = annotator.state
  const type = selectedAnnotation?.type ?? activeTool
  if (type === 'select' || type === 'text-select') return // nothing to colour
  const style = { [colorKey[type] ?? 'strokeColor']: color }

  if (selectedAnnotation) annotator.updateAnnotation(selectedAnnotation.id, { appearance: style })
  else annotator.setToolStyle(type, style)
}
```

## Good to know

- A wrong value is replaced by the default, and an unknown name is dropped. You get no error.
- Every call of `updateAnnotation()` is one undo step. With a slider, save when the user lets go. In a [part](/guide/headless-parts), `preview()` shows the look meanwhile.
- `setToolStyle()` is a preference, so it is not an undo step.
