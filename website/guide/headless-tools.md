---
pageClass: wide-page
aside: false
---

# Tools and drawing

The library remembers which tool is active. **You** turn the movements of the mouse into an annotation.

This demo is plain HTML and SVG. Choose a tool and draw on the page:

<div class="live-demo vp-raw"><DemoHeadlessDrawing /></div>

::: details Show the code of this demo
<<< @/demos/HeadlessDrawing.vue
:::

## The idea

1. The user presses the mouse: remember where, as a fraction of the page.
2. The user lets go: make the geometry for the active tool.
3. Call `addAnnotation()`.

```js
/** Where the mouse is on the page: 0 to 1. */
function position(event) {
  const box = event.currentTarget.getBoundingClientRect()
  return {
    x: (event.clientX - box.left) / box.width,
    y: (event.clientY - box.top) / box.height,
  }
}

let start = null

function down(event) {
  start = position(event)
}

function up(event) {
  const end = position(event)
  annotator.addAnnotation({
    type: 'rectangle',
    pageNumber: annotator.state.currentPage,
    geometry: {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x),
      height: Math.abs(start.y - end.y),
    },
    appearance: annotator.getToolStyle('rectangle'),
    author: { id: '7', name: 'Ana' },
  })
}
```

Put `down` and `up` on the box around your page image: `@pointerdown="down" @pointerup="up"`.

## What each tool needs

| Tool | What the user does | The `geometry` you make |
| --- | --- | --- |
| `select` | Clicks an annotation | Nothing: call `selectAnnotation(id)` |
| `rectangle`, `ellipse` | Drags a box | `{ x, y, width, height }` |
| `arrow` | Drags from tail to tip | `{ points: [start, end] }` |
| `freehand` | Draws a line | `{ points: [all points] }` |
| `text` | Drags a box | `{ x, y, width, height }`, and `content: { text }` |
| `comment` | Clicks | `{ x, y }`, and `content: { text }` |
| `highlight`, `underline`, `strikeout`, `replace`, `insert` | Marks words | See [Text marks](/guide/headless-text-marks) |

The tool `text-select` is made for our own pages, where text can be selected. Leave it out in headless.

## Methods and state

| Name | What it does | You get |
| --- | --- | --- |
| `setTool('arrow')` | Makes a tool active | `true`, or `false` when it is refused |
| `setTools(['select', 'arrow'])` | Chooses the tools you offer. `null` is all | The list |
| `state.activeTool` | The active tool | |
| `state.tools` | The tools you offer, for your buttons | |

```vue
<button
  v-for="tool in annotator.state.tools"
  :key="tool"
  :aria-pressed="annotator.state.activeTool === tool"
  @click="annotator.setTool(tool)"
>
  {{ tool }}
</button>
```

`setTool()` is refused when the name is wrong, when you don't offer the tool, or when the instance is read-only and the tool draws.

## Good to know

- **Give `author` yourself.** Only our own pages fill in the user for you.
- **Give `appearance` yourself,** with `getToolStyle(type)`. Without it, the annotation gets our default look, not the one you set with `setToolStyle()`.
- **A click without a drag** makes a box of zero size. It is refused and you get `null`.
- The active tool stays active after drawing. Call `setTool('select')` if you want to go back.
- Moving and resizing with the mouse is also yours to build: call [`updateAnnotation()`](/guide/headless-annotations#change) when the user lets go.
