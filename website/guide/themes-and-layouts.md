---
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

A theme changes the interface. The PDF pages keep their own colours.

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
  --pdfpv-accent: #0f766e;
  --pdfpv-accent-contrast: #ffffff;
  --pdfpv-accent-soft: #d9f2ee;
}
```

Use `[data-theme='dark']` or `[data-theme='amber']` to change another theme.

| Variable | What it colours |
| --- | --- |
| `--pdfpv-bg` | The area behind the pages |
| `--pdfpv-surface` | Header, toolbar and panels |
| `--pdfpv-surface-2` | Inputs, and buttons under the mouse |
| `--pdfpv-border` | Borders |
| `--pdfpv-text`, `--pdfpv-muted` | Normal and lighter text |
| `--pdfpv-accent` | The main colour: active buttons and links |
| `--pdfpv-accent-contrast` | Text and icons on the main colour |
| `--pdfpv-accent-soft` | A light version of the main colour |
| `--pdfpv-error` | Error messages |
| `--pdfpv-success`, `--pdfpv-success-soft` | Resolved comments: the text and its light background |
| `--pdfpv-page-shadow` | The shadow under each page (a CSS `box-shadow`) |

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

## Size and panels

The viewer fills the element around it. Give that element a height, or set it on the viewer:

```vue
<PdfAnnotatorViewer src="/my-file.pdf" :layout-style="{ height: '80vh' }" />
```

Start with the side panels closed:

```vue
<PdfAnnotatorViewer
  src="/my-file.pdf"
  :default-show-sidebar="false"
  :default-show-annotations-sidebar="false"
/>
```

When the viewer is 760 pixels wide or less, open panels float over the pages.
