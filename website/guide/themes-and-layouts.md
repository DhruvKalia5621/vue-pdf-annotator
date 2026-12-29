---
description: "Choose a light, dark or amber theme, a page layout and the zoom, and give the viewer the right size and panels."
pageClass: wide-page
aside: false
---

# Themes and page layouts

Choose a theme and a layout here. The layout menu in the toolbar changes the same setting.

[Open full screen in a new tab](/demo/themes-and-layouts){.full-screen target="_blank"}

<div class="live-demo vp-raw"><DemoThemesAndLayouts /></div>

Try it with a PDF of your own: it stays in your browser and is not uploaded anywhere.

::: details Show the code of this demo
<<< @/demos/ThemesAndLayouts.vue
:::

## Themes

There are three: `light` (the default), `dark` and `amber`.

```vue
<PdfAnnotatorViewer src="/my-file.pdf" theme="dark" />
```

A theme changes the interface. The PDF pages keep their own colours. With `dark`, the browser draws its scrollbars dark too.

### Follow the user's dark mode

```vue
<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { PdfAnnotatorViewer } from 'vue-pdf-annotator'
import 'vue-pdf-annotator/style.css'

const darkMode = window.matchMedia('(prefers-color-scheme: dark)')
const theme = ref(darkMode.matches ? 'dark' : 'light')

const update = () => (theme.value = darkMode.matches ? 'dark' : 'light')
darkMode.addEventListener('change', update)
onBeforeUnmount(() => darkMode.removeEventListener('change', update))
</script>

<template>
  <div style="height: 700px">
    <PdfAnnotatorViewer src="/my-file.pdf" :theme="theme" />
  </div>
</template>
```

### Use your own colours

Every colour is a CSS variable. Put this in a CSS file that loads **after** `vue-pdf-annotator/style.css`:

```css
.pdfpv[data-theme='light'] {
  --pdfpv-accent: #9d174d;
  --pdfpv-accent-contrast: #ffffff;
  --pdfpv-accent-soft: #fce7f0;
}
```

Use `[data-theme='dark']` or `[data-theme='amber']` to change another theme.

| Variable | What it colours |
| --- | --- |
| `--pdfpv-bg` | The desk behind the pages and the page thumbnails |
| `--pdfpv-surface` | Header, toolbar, panels and menus |
| `--pdfpv-surface-2` | Buttons under the mouse, and the selected comment |
| `--pdfpv-border` | Borders |
| `--pdfpv-border-soft` | The faint lines between comments and between groups of buttons |
| `--pdfpv-text`, `--pdfpv-muted` | Normal and quieter text |
| `--pdfpv-accent` | What is on or chosen: the current tool, tab, page and menu choice |
| `--pdfpv-accent-contrast` | Text and icons on the main colour |
| `--pdfpv-accent-soft` | A light version of the main colour, behind the current tool |
| `--pdfpv-error` | Error messages, and Delete in the selection menu |
| `--pdfpv-success`, `--pdfpv-success-soft` | Resolved comments: the tick and the "Resolved by …" line |
| `--pdfpv-shadow` | The shadow under menus and the floating style bar (a CSS `box-shadow`) |
| `--pdfpv-page-shadow` | The shadow under each page (a CSS `box-shadow`) |
| `--pdfpv-font` | The font of the interface. The PDF pages keep their own fonts. |

The colours of the marks (red, yellow, blue…) are not theme colours: they are what people chose. A comment in the panel shows the colour of its mark in a bar on its left.

### Use your app's font

The viewer uses the system font. To use your app's font instead, or one you name:

```css
.pdfpv,
.pdfpv-root {
  --pdfpv-font: inherit; /* or: 'Inter', sans-serif */
}
```

### With building blocks

Give each part its `theme`:

```vue
<PdfToolbar theme="dark" />
<PdfPages theme="dark" style="height: 600px" />
```

To change the colours of building blocks, write `.pdfpv-root` in your CSS instead of `.pdfpv`.

## Page layouts

| Layout | Pages next to each other | How you move |
| --- | --- | --- |
| `single` | One | Page by page |
| `continuous` (the default) | One | Scroll through all pages |
| `facing` | Two | Two pages at a time |
| `continuous-facing` | Two | Scroll through all pages |

Choose the one to start with:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" layout-mode="single" />
```

To also know when the user changes it, use `v-model:layout-mode`, as in the demo above.

With an instance:

```js
annotator.setLayoutMode('facing') // false if the name is unknown
annotator.state.layoutMode // 'facing'
```

## Zoom

```vue
<PdfAnnotatorViewer src="/my-file.pdf" initial-zoom="fit-page" />
```

| Value | What it does |
| --- | --- |
| `'fit-width'` (the default) | The page is as wide as the viewer |
| `'fit-page'` | The whole page is visible |
| A number | `1` is 100%. From `0.25` to `4`. |

The two "fit" values follow the size of the viewer. Change the zoom later with an instance:

```js
annotator.setZoom(1.5)
annotator.setZoom('fit-width')
annotator.zoomIn()
annotator.zoomOut()
```

### With the mouse or the touchpad

Ctrl + mouse wheel and a pinch on the touchpad zoom the pages, not the whole website.

| What you do | What happens |
| --- | --- |
| Ctrl + one notch of the mouse wheel | 10% more or less |
| Pinch on the touchpad | The zoom follows your fingers |
| The mouse wheel, or two fingers on the touchpad | The pages scroll, as always |

The spot under the pointer stays where it is. While you zoom, the pages stretch; a moment after you stop, they are sharp again. It goes from 25% to 400%, like the zoom menu.

To leave Ctrl + wheel to the browser, which then zooms the whole website:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :wheel-zoom="false" />
```

Good to know:

- `<PdfPages>` has the same `wheel-zoom` prop, and `mountPages()` has the `wheelZoom` option.
- `renderPage()` keeps its own size, so there the browser zooms the website.
- The `zoom-change` event says `source: 'user'`.
- Two fingers on a touch screen still zoom the whole website. Touch screens are not tested yet.

## Size and panels

The viewer fills the element around it. The pages, the thumbnails and the comments scroll inside it. Give that element a height, or set it on the viewer:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :layout-style="{ height: '80vh' }" />
```

| What you give | How high the viewer is |
| --- | --- |
| A height on the element around it: `700px`, `85vh` or a flex layout | That height |
| `layout-style` with a height | That height, whatever is around it |
| Nothing | The rest of the window, from where the viewer starts, less the padding and margins under it. When less than half of the window is left there, the window's height. A footer after it comes below it, and the page scrolls to it. The console says so once. |

To fill the window under a header of your own, give the page a flex layout:

```vue
<template>
  <div style="display: flex; flex-direction: column; height: 100vh">
    <header>My app</header>
    <main style="flex: 1; min-height: 0">
      <PdfAnnotatorViewer src="/my-file.pdf" />
    </main>
  </div>
</template>
```

`min-height: 0` lets `main` be smaller than all the pages together. Without it, the viewer grows again. Give `body` a `margin` of `0`, or the browser page scrolls by its margin.

The viewer looks for a height once, when it is first shown. Give the element around it its height from the start.

Start with the side panels closed:

```vue
<PdfAnnotatorViewer
  src="/my-file.pdf"
  :default-show-sidebar="false"
  :default-show-annotations-sidebar="false"
/>
```

When the viewer is 760 pixels wide or less, open panels float over the pages.
