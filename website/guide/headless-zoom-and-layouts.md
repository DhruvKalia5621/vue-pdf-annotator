---
description: "Change the zoom of the pages and how they are arranged, from your own buttons: fit width, fit page, one page, two pages and more."
---

# Zoom and layouts

Change the size of the pages, and how they are arranged.

## A small example

```js
annotator.setZoom('fit-width') // as wide as your element
annotator.setZoom(1.5) // 150%
annotator.setLayoutMode('facing') // two pages next to each other
```

## Zoom

| Method | What it does | You get |
| --- | --- | --- |
| `zoomIn()`, `zoomOut()` | One step of 25% | `{ mode, scale }` |
| `setZoom(1.5)` | Sets 150%. Between 0.25 (25%) and 4 (400%) | `{ mode, scale }` |
| `setZoom('fit-width')` | As wide as your element | `{ mode, scale }` |
| `setZoom('fit-page')` | The whole page fits in your element | `{ mode, scale }` |
| `getZoom()` | | `{ mode, scale }` |

| State | Meaning |
| --- | --- |
| `scale` | The zoom: `1` is 100% |
| `canZoomIn`, `canZoomOut` | `false` at 400% or 25% |
| `zoomMode` | `'custom'`, `'fit-width'` or `'fit-page'` |

"Fit width" keeps fitting: when your element gets another size, the pages follow.

### Zoom buttons

```js
document.querySelector('#zoom-in').onclick = () => annotator.zoomIn()
document.querySelector('#zoom-out').onclick = () => annotator.zoomOut()

annotator.on('zoom-change', ({ scale }) => {
  document.querySelector('#zoom').textContent = `${Math.round(scale * 100)}%`
})
```

### Start with another zoom

```js
const annotator = createPdfAnnotator({ src: '/my-file.pdf', initialZoom: 1 })
```

The default is `'fit-width'`.

## Layouts

```js
annotator.setLayoutMode('facing') // false if the name is wrong
```

| Layout | What the user sees |
| --- | --- |
| `'continuous'` | All pages below each other. The default |
| `'single'` | One page at a time |
| `'facing'` | Two pages at a time, next to each other |
| `'continuous-facing'` | All pages, two next to each other |

`annotator.state.layoutMode` is the layout now. The event `layout-change` tells you when it changes.

## Good to know

- With two columns, next and previous move two pages.
- Annotations stay in their place at every zoom, because their positions are fractions of the page.
- In `mountPages()` and `<PdfPages>`, Ctrl + mouse wheel and a touchpad pinch zoom too, around the pointer, with `source: 'user'`. `wheelZoom: false` leaves them to the browser. See [With the mouse or the touchpad](/guide/themes-and-layouts#with-the-mouse-or-the-touchpad).
- "Fit width" needs an element [with a size](/guide/headless-show-pages#give-the-element-a-height). Without pages on the screen, the scale stays 100%.
