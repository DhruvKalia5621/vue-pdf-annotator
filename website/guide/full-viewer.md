---
description: "One component with everything: toolbar, page previews, outline, pages and comments. All its props, its keys, and how to control it from code."
pageClass: wide-page
aside: false
---

# Full viewer

One component gives you everything: header, toolbar, style bar, page thumbnails, outline, pages and the comments. The list of all annotations can be added as a second tab.

[Open full screen in a new tab](/demo/full-viewer){.full-screen target="_blank"}

<div class="live-demo vp-raw"><DemoFullViewer /></div>

Try it with a PDF of your own: it stays in your browser and is not uploaded anywhere.

::: details Show the code of this demo
<<< @/demos/FullViewer.vue
:::

## The smallest version

```vue
<script setup>
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf" />
  </div>
</template>
```

## Props

**The PDF**

| Prop | Default | What it does |
| --- | --- | --- |
| `src` | `''` | The PDF: a URL, a `File`, bytes, or a URL with headers. See [Opening PDFs](/guide/opening-pdfs). |
| `password` | `''` | The password of a protected PDF, if you know it |
| `load-on-demand` | `false` | Download only the parts of a [large PDF](/guide/large-pdfs) that are needed |
| `worker-src` | `''` | Your own copy of the [PDF.js worker](/guide/pdf-worker) file. Most apps don't need it. |

**The annotations**

| Prop | Default | What it does |
| --- | --- | --- |
| `v-model:annotations` | `[]` | The list of annotations. See [Saving annotations](/guide/annotations). |
| `user` | `null` | `{ id, name }` of the person drawing. Saved as the author. |
| `read-only` | `false` | The user can look, but not draw, change or delete |
| `hooks` | `null` | Functions that decide about a change before it happens. See [Events and hooks](/guide/events-and-hooks). |

**The tools and colours**

| Prop | Default | What it does |
| --- | --- | --- |
| `tools` | all | Which tools to offer, and in which order. See [Tools and styles](/guide/tools). |
| `tool-styles` | `null` | The starting look of new annotations, per type |
| `colors` | built-in palette | The colours the user can choose from |
| `show-style-bar` | `true` | The bar with colours, widths and fonts. See [The style bar](#the-style-bar). |
| `show-selection-menu` | `true` | The small menu next to a selected annotation. See [The menu next to an annotation](#the-menu-next-to-an-annotation). |
| `comment-after-draw` | `true` | Ask for a comment right after each shape. `'required'`: no shape without a comment. See [Comments and replies](/guide/comments#a-comment-on-a-shape). |
| `keep-tool` | `false` | `true`: a tool stays on after drawing, so the user can draw several in a row. See [One drawing at a time](#one-drawing-at-a-time). |
| `comment-badges` | `true` | A badge with the number of comments on annotations that have some |
| `page-comments` | `true` | A box under the comments for a comment on the page being read. See [Comments and replies](/guide/comments#a-comment-on-a-page). |
| `scroll-marks` | `true` | A line next to the scrollbar for each annotation. `'comments'`: only annotations with a comment. See [Marks on the scrollbar](#marks-on-the-scrollbar). |
| `find` | `true` | A Find button and Ctrl+F, to find words in the PDF. See [Find in the PDF](#find-in-the-pdf). |
| `comment-arrows` | `true` | Two arrows in the Comments panel, and N / Shift + N, to go to the next or previous open comment. See [Go through the open comments](/guide/comments#go-through-the-open-comments). |
| `summary` | `true` | A Summary button in the Comments panel: every comment, to copy, print or save as CSV. See [The review summary](/guide/comments#the-review-summary). |
| `person-filter` | `true` | A People button in the Comments panel: only the comments one person started. See [Show one person's comments](/guide/comments#show-one-persons-comments). |
| `replay` | `true` | A Replay button in the toolbar: the review played back step by step. See [Replay a review](/guide/comments#replay-a-review). |

**The look**

| Prop | Default | What it does |
| --- | --- | --- |
| `title` | `''` | Text in the header |
| `theme` | `'light'` | `'light'`, `'dark'` or `'amber'` |
| `initial-page` | `1` | The page to open first |
| `initial-zoom` | `'fit-width'` | A number (`1` is 100%), `'fit-width'` or `'fit-page'` |
| `wheel-zoom` | `true` | Ctrl + mouse wheel and a touchpad pinch zoom the pages. `false`: the browser zooms the whole website. See [Zoom](/guide/themes-and-layouts#with-the-mouse-or-the-touchpad). |
| `v-model:layout-mode` | `'continuous'` | `'single'`, `'continuous'`, `'facing'` or `'continuous-facing'` |
| `default-show-sidebar` | `true` | The left panel starts open |
| `default-show-annotations-sidebar` | `true` | The right panel starts open |
| `panel-tabs` | `['comments']` | The tabs of the right panel. `['annotations', 'comments']` adds the list of all annotations; `['comments', 'activity']` adds [what happened, and when](/guide/comments#what-happened-and-when). See [Comments and replies](/guide/comments). |
| `layout-style` | `{}` | Extra styles for the outer box, such as `{ height: '600px' }` |

`hooks`, `tool-styles`, `load-on-demand`, `initial-page` and `initial-zoom` are read once, when the viewer is created.

## Control it from your code

A template ref gives you the viewer's `instance`. It has every method, the state and the events:

```vue
<script setup>
import { ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const viewer = ref(null)
</script>

<template>
  <button @click="viewer.instance.goToPage(3)">Go to page 3</button>
  <button @click="viewer.instance.setZoom(1.5)">Zoom to 150%</button>
  <button @click="viewer.instance.setTool('arrow')">Draw an arrow</button>

  <div style="height: 700px">
    <PdfAnnotatorViewer ref="viewer" src="/my-file.pdf" />
  </div>
</template>
```

All methods are in the [API](/api#methods).

## Change the colours of the interface

Choose a theme, or set your own colours with CSS. See [Themes and page layouts](/guide/themes-and-layouts).

## The toolbar and the style bar

| Part | Where | What it has |
| --- | --- | --- |
| Toolbar, left | Page and zoom | Previous / next page, the page number, − and +, and a zoom menu |
| Toolbar, middle | The tools | One button per tool |
| Toolbar, right | Find, layout and history | The Find button, a menu with the four page layouts, then undo and redo |
| Style bar | Over the top of the pages | Colours, widths and fonts of the next drawing, or of one not yet commented |

### The style bar

The style bar floats over the top of the pages. It is for what the user draws next:

| The user… | The style bar |
| --- | --- |
| Picks a drawing tool | Shows, for the next drawing of that tool |
| Picks Select text | Shows the colours of the next highlight, underline, strikeout, replacement and insertion |
| Selects an annotation with no comment yet, such as one just drawn | Shows, for that annotation. The menu next to it can change it too |
| Selects an annotation with a comment, or a locked one | Is not there: the menu next to the annotation changes it |
| Has nothing selected, with Select | Is not there |

The pages never move when it comes or goes, and the menus on the pages open where the bar does not cover them. It is not shown while the viewer is read-only.

### The menu next to an annotation

A selected annotation gets a small menu: **Color**, **Comment** or **Reply**, and **Delete**. **Color** opens *Color and style*, with everything for that kind of annotation:

| Annotation | Color and style |
| --- | --- |
| Rectangle, ellipse | The line or fill colour (the fill can be None), stroke, fill strength, opacity |
| Arrow | Colour, stroke, arrowheads, opacity |
| Pen | Colour, stroke, opacity |
| Text box | The text, background or border colour, font, size, bold and italic, alignment, border width, opacity |
| Highlight | Colour, strength |
| Underline, strikeout, replacement, insertion | Colour, opacity |
| Comment pin | Colour |

With `:show-selection-menu="false"`, or your own menu in [a slot](/guide/slots-annotation-menus), the style bar changes the selected annotation instead.

The two menus work with the keyboard too: Enter, Space or the arrow keys open them, the arrows choose, and Esc closes them.

## Marks on the scrollbar

A thin strip next to the scrollbar has a line for each annotation, at its place in the whole PDF and in its colour.

| What the user does | What happens |
| --- | --- |
| Points at a line | A small box shows the page, who made it and the first words of its comment |
| Clicks a line | The pages go there, the annotation is selected and its menu opens |

| You see | It means |
| --- | --- |
| A thicker line | Several annotations close together. A click goes to the first |
| A grey line | Its comments are resolved |
| A line with a ring | The selected annotation |
| A line at the top of a page | A comment on the whole page |
| No strip | The whole PDF fits without scrolling |

`scroll-marks="comments"` shows only the annotations with a comment, and `:scroll-marks="false"` none. Your own look for each line:

```vue
<PdfAnnotatorViewer src="/my-file.pdf">
  <template #scroll-mark="{ marks, color, resolved }">
    <span class="my-mark" :style="{ background: resolved ? 'grey' : color }">{{ marks.length }}</span>
  </template>
</PdfAnnotatorViewer>
```

A click on it still goes there. `marks` holds the annotations of that line (each with `annotation`, `pageNumber` and `position`), and `selected` is `true` when one of them is selected.

The strip is for the mouse. Keyboard and screen reader users find the same annotations in the comments panel and the annotation list.

## Find in the PDF

The Find button, or Ctrl+F in the viewer, opens a bar at the top right of the pages. The user types, and every match is marked.

| What the user does | What happens |
| --- | --- |
| Types words | Every match is marked. The first one from the page being read gets a ring, and the pages go there. The bar counts: "2 of 9" |
| Presses Enter, or the down arrow | The next match. After the last, the first again |
| Presses Shift+Enter, or the up arrow | The match before |
| Ticks Match case | "chapter" no longer finds "Chapter" |
| Ticks Whole words | "page" no longer finds "pages" |
| Clicks a found word | The text menu opens, as if the word was selected: Highlight, Underline… In a read-only viewer, it becomes the current match |
| Clicks a line on the strip | While words are found, the strip has a line for each match. The pages go there |
| Presses Esc, or × | The bar closes and the marks go. Ctrl+F brings back the same words |

`:find="false"` takes the button away, and Ctrl+F stays the browser's own. Your own bar, shown while Find is open:

```vue
<PdfAnnotatorViewer src="/my-file.pdf">
  <template #find-bar="{ annotator, state }">
    <input :value="state.find.query" @input="annotator.find($event.target.value)" />
    <button @click="annotator.findNext()">Next of {{ state.find.total }}</button>
  </template>
</PdfAnnotatorViewer>
```

All the find methods are in [Find in the PDF](/guide/headless-find).

Good to know:

- A line break counts as a space: "of the" also finds "of" at the end of a line and "the" at the start of the next.
- Accents count: "cafe" does not find "café".
- A long PDF is read a few pages at a time. The count goes up meanwhile.
- A scanned PDF is a picture of the pages. The bar says it has no text to search.

## One drawing at a time

After one drawing, the viewer goes back to Select, with the new annotation selected and the comment box open.

| What the user does | What happens |
| --- | --- |
| Click a tool, draw | One annotation, then back to Select |
| Double-click a tool | The tool stays on (a dot on its button) until Esc or another tool |
| Draw with the pen | The pen stays on for several strokes |
| Add a text box or a comment pin | Back to Select, without the comment box |

`keep-tool` brings back the old way: every tool stays on.

## Keyboard

| Key | What it does |
| --- | --- |
| Delete or Backspace | Deletes the selected annotation |
| Esc | Cancels a drag, or deselects. With nothing selected: back to Select |
| Ctrl + Z (Cmd + Z on a Mac) | Undo |
| Ctrl + Y or Ctrl + Shift + Z | Redo |
| N | The next open comment (not while typing) |
| Shift + N | The previous open comment |
| Space | During a replay: play or pause |
| ← and → | During a replay: the step before, the next step |
| Esc | During a replay: back to now |

Ctrl + mouse wheel, or a pinch on the touchpad, zooms the pages around the pointer. See [Zoom](/guide/themes-and-layouts#with-the-mouse-or-the-touchpad).

Want to replace only one part? Go on to [Viewer + slots](/guide/slots).
