---
description: "Build your own toolbar: what each tool does, how the pages turn mouse movements into annotations, and how to know what was drawn."
---

# Tools and drawing

You make the toolbar. The pages turn the movements of the mouse into annotations.

## A small example

```html
<div id="tools"></div>
```

```js
const names = { select: 'Select', rectangle: 'Box', arrow: 'Arrow', comment: 'Comment' }

for (const [tool, name] of Object.entries(names)) {
  const button = document.createElement('button')
  button.textContent = name
  button.onclick = () => annotator.setTool(tool)
  annotator.on('tool-change', (active) => button.setAttribute('aria-pressed', active === tool))
  document.querySelector('#tools').append(button)
}
```

Try it in the [live demo](/guide/headless).

## What each tool does

| Tool | What the user does |
| --- | --- |
| `select` | Clicks an annotation to select, move, resize or delete it |
| `rectangle`, `ellipse` | Drags a box |
| `arrow` | Drags from the tail to the tip |
| `freehand` | Draws a line by hand |
| `text` | Clicks or drags, then types |
| `comment` | Clicks to place a pin, then types a note |
| `text-select` | Selects words, then chooses what to do with them |
| `highlight`, `underline`, `strikeout`, `replace`, `insert` | Marks words at once. See [Text marks](/guide/headless-text-marks) |

## Methods and state

| Name | What it does | You get |
| --- | --- | --- |
| `setTool('arrow')` | Makes a tool active | `true`, or `false` when it is refused |
| `setTool('arrow', { keep: true })` | The same, and marks the tool as kept: the pages don't go back to Select after a drawing | `true` or `false` |
| `setTools(['select', 'arrow'])` | Chooses the tools you offer. `null` is all | The list |
| `state.activeTool` | The active tool | |
| `state.toolKept` | `true` while the tool is kept. Choosing another tool ends it | |
| `state.tools` | The tools you offer, for your buttons | |

`setTool()` is refused when the name is wrong, when you don't offer the tool, or when the instance is read-only and the tool draws.

## Know what was drawn

```js
annotator.on('annotation-created', (annotation, { source }) => {
  if (source === 'user') console.log(`${annotation.author?.name} made a ${annotation.type}`)
})
```

The author is the `user` you gave to `createPdfAnnotator()`.

## Back to "select" after drawing

A tool stays active, so the user can draw several in a row. With our pages, `keepTool: false` [goes back after each one](/guide/headless-show-pages#options). With your own pages:

```js
annotator.on('annotation-created', (annotation, { source }) => {
  if (source === 'user') annotator.setTool('select')
})
```

## Your own menu for a drawing

The menu next to a selected annotation is ours, until you [give your own](/guide/headless-parts). Turn it off with `selectionMenu: false`.

## Good to know

- How new drawings look is in [Appearance](/guide/headless-appearance#change-the-next-ones).
- Delete, Escape, Ctrl+Z and Ctrl+Y work after a click on the pages. Escape with nothing selected goes back to Select.
- Read-only mode stops the drawing: `annotator.setReadOnly(true)`.
